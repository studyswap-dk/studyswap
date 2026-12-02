import { and, asc, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";

import { cache } from "react";

import { db } from "@/db";
import {
  conversation,
  post,
  postStatus,
  postTag,
  profile,
  proposal,
  tag,
  userInNeonAuth,
} from "@/db/schema";
import { canSeeConversationsOnPost } from "@/domain/conversation";
import {
  type ClosePostRefusal,
  decideClosePost,
  isPostShown,
  LISTED_POST_STATUSES,
  type NewPost,
  type PostStatus,
  SHOWN_POST_STATUSES,
} from "@/domain/post";
import { requireStudent } from "@/lib/current-user";
import { slicePage } from "@/lib/pagination";
import type { PostSearch, PostSort } from "@/lib/post-search";
import { getReviewSummaries, type ReviewSummary } from "@/lib/reviews";

export const POSTS_PER_PAGE = 8;

export type PostTagOption = { id: string; name: string };

export type Post = {
  id: string;
  type: "seeking" | "offering";
  // Always open, except under My posts (F6.3), where the student's closed posts are shown
  // too.
  status: PostStatus;
  title: string;
  description: string;
  tags: string[];
  createdAt: Date;
  authorName: string;
  // The key of the author's programme, or null if the author has not set up a profile
  // yet. Show it with programmeLabel().
  authorProgramme: string | null;
  // F10: how many students have written to the author about the post. Only set on the
  // signed-in student's own posts.
  conversationCount: number | null;
  // F9: how many proposals on the post wait for the author's answer. Only set on the
  // signed-in student's own posts, like conversationCount.
  pendingProposalCount: number | null;
  // F18: the author's average rating, so a student can see who they would make an
  // agreement with before opening the post. Only set on other students' posts, the
  // opposite of conversationCount, so a card shows one of them.
  authorRating: ReviewSummary | null;
};

export type PostDetail = Omit<
  Post,
  "conversationCount" | "pendingProposalCount" | "authorRating" | "tags"
> & {
  authorId: string;
  status: (typeof postStatus.enumValues)[number];
};

// F3 to F6: one page of the posts on /posts, with the search, the filters and the sort order
// that parsePostSearch in lib/post-search.ts has read from the address. Under My posts
// (F6.3), the student's own posts instead, closed ones too. The caller passes a userId
// from requireStudent() in this request.
export async function getPosts(
  userId: string,
  {
    query,
    type: postType,
    tagIds: selectedTagIds,
    sort: postSort,
    mine,
    page,
  }: PostSearch & {
    page: number;
  },
) {
  const searchCondition = query
    ? or(
        ilike(post.title, `%${escapeLike(query)}%`),
        ilike(post.description, `%${escapeLike(query)}%`),
      )
    : undefined;

  let tagOptions: PostTagOption[] = [];
  // F8, F10: only the posts that can get new proposals are listed, as isPostListed in
  // domain/post.ts says. F6.3: under My posts, the student's own posts that are shown, as
  // isPostShown says, so a closed post can be found again, but never one a moderator has
  // removed (F22). The rules are used as lists of statuses here, so the count, the pages
  // and the tags only include what the list can show.
  const scope = mine
    ? and(eq(post.authorId, userId), inArray(post.status, [...SHOWN_POST_STATUSES]))
    : inArray(post.status, [...LISTED_POST_STATUSES]);
  try {
    const conditions = [scope];
    if (searchCondition) conditions.push(searchCondition);
    if (postType) conditions.push(eq(post.type, postType));
    if (selectedTagIds.length > 0) {
      conditions.push(sql`exists (
        select 1 from ${postTag}
        where ${postTag.postId} = ${post.id}
          and ${inArray(postTag.tagId, selectedTagIds)}
      )`);
    }
    const where = and(...conditions);
    const [availableTags, countRows] = await Promise.all([
      db
        .selectDistinct({ id: tag.id, name: tag.name })
        .from(tag)
        .innerJoin(postTag, eq(postTag.tagId, tag.id))
        .innerJoin(post, eq(postTag.postId, post.id))
        // The tags on the posts the list can show, and the selected ones even when none of
        // those posts has them any more, so a selected tag can still be seen and deselected.
        .where(selectedTagIds.length > 0 ? or(scope, inArray(tag.id, selectedTagIds)) : scope)
        .orderBy(asc(tag.name)),
      db.select({ total: count() }).from(post).where(where),
    ]);
    tagOptions = availableTags;
    const [{ total }] = countRows;
    const slice = slicePage(total, page, POSTS_PER_PAGE);
    const rows = await db
      .select({
        id: post.id,
        type: post.type,
        status: post.status,
        title: post.title,
        description: post.description,
        createdAt: post.createdAt,
        authorName: userInNeonAuth.name,
        authorProgramme: profile.programme,
        authorId: post.authorId,
        conversationCount: sql<number>`(select count(*) from ${conversation} where ${conversation.postId} = ${post.id})::int`,
        pendingProposalCount: sql<number>`(select count(*) from ${proposal} where ${proposal.postId} = ${post.id} and ${proposal.status} = 'pending')::int`,
      })
      .from(post)
      .innerJoin(userInNeonAuth, eq(post.authorId, userInNeonAuth.id))
      // A left join, so a post is still shown when its author has no profile, for
      // example a post from before profiles existed, or one made by calling the
      // Server Action directly.
      .leftJoin(profile, eq(profile.userId, post.authorId))
      .where(where)
      // F6.3: under My posts the open ones come first, because they are the ones that can
      // still get proposals. Then the chosen order.
      .orderBy(...(mine ? [desc(sql`${post.status} = 'open'`)] : []), ...sortOrder(postSort))
      .limit(POSTS_PER_PAGE)
      .offset(slice.offset);

    const tagsByPost = new Map<string, string[]>();
    if (rows.length > 0) {
      const linkedTags = await db
        .select({ postId: postTag.postId, name: tag.name })
        .from(postTag)
        .innerJoin(tag, eq(postTag.tagId, tag.id))
        .where(
          inArray(
            postTag.postId,
            rows.map(({ id }) => id),
          ),
        )
        .orderBy(asc(tag.name));
      for (const { postId, name } of linkedTags) {
        const names = tagsByPost.get(postId) ?? [];
        names.push(name);
        tagsByPost.set(postId, names);
      }
    }

    // One query for all the other authors on the page, not one per card.
    const isOwn = (authorId: string) => canSeeConversationsOnPost({ authorId }, userId);
    const ratings = await getReviewSummaries(
      rows.filter(({ authorId }) => !isOwn(authorId)).map(({ authorId }) => authorId),
    );

    return {
      items: rows.map(({ authorId, conversationCount, pendingProposalCount, ...item }) => ({
        ...item,
        tags: tagsByPost.get(item.id) ?? [],
        conversationCount: isOwn(authorId) ? conversationCount : null,
        pendingProposalCount: isOwn(authorId) ? pendingProposalCount : null,
        authorRating: isOwn(authorId) ? null : (ratings.get(authorId) ?? { average: 0, count: 0 }),
      })) as Post[],
      tagOptions,
      total,
      ...slice,
      unavailable: false,
    };
  } catch (error) {
    console.error("Could not read the posts:", error);
    return {
      items: [] as Post[],
      tagOptions,
      total: 0,
      ...slicePage(0, 1, POSTS_PER_PAGE),
      unavailable: true,
    };
  }
}

// F3, F4, F5: save the post and its tags atomically. The caller validates the input
// and takes authorId from requireStudent(), never from the request.
export async function savePost(
  authorId: string,
  newPost: NewPost,
  tagNames: string[],
): Promise<string> {
  return db.transaction(async (tx) => {
    const [createdPost] = await tx
      .insert(post)
      .values({ authorId, ...newPost })
      .returning({ id: post.id });
    if (!createdPost) throw new Error("Post insert returned no ID.");

    if (tagNames.length === 0) return createdPost.id;

    await tx
      .insert(tag)
      .values(tagNames.map((name) => ({ name })))
      .onConflictDoNothing({
        target: tag.name,
      });
    const tagRows = await tx.select({ id: tag.id }).from(tag).where(inArray(tag.name, tagNames));
    await tx
      .insert(postTag)
      .values(tagRows.map(({ id: tagId }) => ({ postId: createdPost.id, tagId })));

    return createdPost.id;
  });
}

export type ClosePostResult = { ok: true } | { ok: false; code: ClosePostRefusal };

// F7: the author closes their own post. In one transaction (NF2): the post becomes
// closed, so it is no longer listed and gets no new proposals or conversations, and its
// pending proposals are declined. Running agreements and the conversations on the post
// go on, so the author can finish them without getting new ones (kravspecifikation.tex).
// No points are moved: a pending proposal reserves none. The caller passes an authorId
// from requireStudent() in this request.
export async function closePost(
  postId: string,
  authorId: string,
  now: Date,
): Promise<ClosePostResult> {
  return db.transaction(async (tx): Promise<ClosePostResult> => {
    // Lock the post first, as acceptProposal does. An accept or a send at the same time
    // locks it too, so one of them waits and sees the post as the other left it: an
    // accepted proposal finishes before the post closes, and a proposal sent after it
    // is refused because the post is no longer open.
    const [lockedPost] = await tx
      .select({ authorId: post.authorId, status: post.status })
      .from(post)
      .where(eq(post.id, postId))
      .for("update");
    if (!lockedPost) return { ok: false, code: "postNotFound" };

    const decision = decideClosePost(lockedPost, authorId);
    if (!decision.ok) return decision;

    await tx.update(post).set({ status: "closed" }).where(eq(post.id, postId));
    await tx
      .update(proposal)
      .set({ status: "declined", decidedAt: now })
      .where(and(eq(proposal.postId, postId), eq(proposal.status, "pending")));

    return { ok: true };
  });
}

// F10: one post, for its own page. Removed posts are not shown. Returns null when the
// post does not exist, so the page can show "not found". Cached for the request, because
// the layout and the page below it both need it.
export const getPost = cache(async (postId: string): Promise<PostDetail | null> => {
  await requireStudent();
  const [row] = await db
    .select({
      id: post.id,
      type: post.type,
      title: post.title,
      description: post.description,
      status: post.status,
      createdAt: post.createdAt,
      authorId: post.authorId,
      authorName: userInNeonAuth.name,
      authorProgramme: profile.programme,
    })
    .from(post)
    .innerJoin(userInNeonAuth, eq(post.authorId, userInNeonAuth.id))
    .leftJoin(profile, eq(profile.userId, post.authorId))
    .where(eq(post.id, postId))
    .limit(1);
  if (!row || !isPostShown(row.status)) return null;
  return row as PostDetail;
});

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function sortOrder(sort: PostSort) {
  switch (sort) {
    case "oldest":
      return [asc(post.createdAt), asc(post.id)];
    case "title-asc":
      return [asc(sql`lower(${post.title})`), desc(post.createdAt), asc(post.id)];
    case "title-desc":
      return [desc(sql`lower(${post.title})`), desc(post.createdAt), asc(post.id)];
    default:
      return [desc(post.createdAt), asc(post.id)];
  }
}

// F9, NF5.1: whether the student has a post of their own that can get proposals, so /posts
// follows along only for them. Without one, nothing on /posts can change because of
// another student's proposal, so the page does not ask the server every few seconds. The
// caller passes a userId from requireStudent() in this request.
export async function hasListedPost(userId: string): Promise<boolean> {
  const [found] = await db
    .select({ id: post.id })
    .from(post)
    .where(and(eq(post.authorId, userId), inArray(post.status, [...LISTED_POST_STATUSES])))
    .limit(1);
  return found !== undefined;
}
