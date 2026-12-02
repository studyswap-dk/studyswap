import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { AuthorLine } from "@/components/posts/author-line";
import { PostTypeBadge } from "@/components/posts/post-type-badge";
import { ReviewRating } from "@/components/reviews/review-rating";
import { formatDate } from "@/lib/dates";
import { pageWindow } from "@/lib/pagination";
import type { PostSearch } from "@/lib/post-search";
import type { getPosts } from "@/lib/posts";

type PostsListProps = {
  posts: Awaited<ReturnType<typeof getPosts>>;
  search: PostSearch;
};

export function PostsList({ posts, search }: PostsListProps) {
  const { query, type, tagIds, mine } = search;
  const { items, total, pages, page, firstItem, lastItem, unavailable } = posts;

  if (unavailable) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Posts are unavailable</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          The posts could not be loaded right now. Please try again in a moment.
        </CardContent>
      </Card>
    );
  }

  if (items.length === 0) {
    const hasFilters = Boolean(query || type || tagIds.length > 0);
    // F6.3: My posts has its own texts, so an empty list does not read as if there were no
    // posts at all.
    const title = hasFilters
      ? "No matching posts"
      : mine
        ? "You have no posts yet"
        : "No posts yet";
    const description = hasFilters
      ? mine
        ? "Try changing your search or filters."
        : "Try changing your search or filters, or clear them to see all open posts."
      : mine
        ? "The posts you create appear here, also after you close them."
        : "Be the first to share a skill or ask another student for help.";
    return (
      <Empty>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </Empty>
    );
  }

  return (
    <section aria-label={mine ? "Your posts" : "StudySwap posts"} className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <p>
          Showing {firstItem}–{lastItem} of {total}
        </p>
        <p>
          {pages} {pages === 1 ? "page" : "pages"}
        </p>
      </div>

      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.map((post) => (
          <li key={post.id}>
            {/* The title is the link, and it covers the whole card, so the card can be
                clicked anywhere. On the student's own posts the badge for pending
                proposals is a second link, lifted above the title's cover. */}
            <Card className="relative h-full gap-5 transition-shadow focus-within:ring-3 focus-within:ring-ring/40 hover:shadow-md">
              <CardHeader className="gap-3">
                {/* F9: on the student's own posts, the proposals that wait for their
                    answer stand beside the type, in the top line with the card's status,
                    so the bottom line and the height of the card stay the same. It fits on
                    a 360 px phone. On a 320 px phone the date wraps to a line of its own
                    on the right instead of running off the card. */}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <div className="flex items-center gap-2">
                    <PostTypeBadge type={post.type} />
                    {/* F6.3: only under My posts, the one place a closed post is listed. */}
                    {post.status === "closed" ? <Badge variant="outline">Closed</Badge> : null}
                    {post.pendingProposalCount ? (
                      <Link
                        href="/proposals"
                        className={cn(
                          badgeVariants(),
                          "relative z-10 outline-none hover:bg-primary/90 focus-visible:ring-[3px] focus-visible:ring-ring/50",
                        )}
                      >
                        {/* Short, so the type, this and the date fit on one line on a
                            phone. A screen reader hears the rest. */}
                        {post.pendingProposalCount} <span className="sr-only">proposals </span>
                        waiting
                        <span className="sr-only"> for your answer</span>
                      </Link>
                    ) : null}
                  </div>
                  <time
                    dateTime={post.createdAt.toISOString()}
                    className="ml-auto shrink-0 text-xs text-muted-foreground"
                  >
                    {formatDate(post.createdAt)}
                  </time>
                </div>
                <CardTitle className="text-xl leading-snug">
                  {/* No prefetch: the app has no loading.js, so a prefetch holds no page
                      data and a click is not noticeably slower without it, and
                      LiveUpdates would otherwise fetch it again for every card every 5
                      seconds. See docs/live-updates.md. */}
                  <Link
                    href={`/posts/${post.id}`}
                    prefetch={false}
                    className="outline-none after:absolute after:inset-0 after:content-['']"
                  >
                    {post.title}
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-5">
                <p className="line-clamp-3 text-sm leading-6 text-muted-foreground">
                  {trimDescription(post.description)}
                </p>
                {post.tags.length > 0 ? (
                  <ul aria-label="Post tags" className="flex flex-wrap gap-2">
                    {post.tags.map((tag) => (
                      <li key={tag}>
                        <Badge variant="outline">{tag}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-auto flex items-end justify-between gap-3 border-t pt-4">
                  <AuthorLine name={post.authorName} programme={post.authorProgramme} />
                  {/* F10 on the student's own posts, F18 on everyone else's. Never both, so
                      the bottom of every card is one line high. */}
                  {post.conversationCount !== null ? (
                    <Badge variant="secondary" className="shrink-0">
                      {post.conversationCount === 1
                        ? "1 conversation"
                        : `${post.conversationCount} conversations`}
                    </Badge>
                  ) : post.authorRating ? (
                    <ReviewRating
                      summary={post.authorRating}
                      variant="compact"
                      className="shrink-0"
                    />
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      {pages > 1 && <Pagination search={search} page={page} pages={pages} />}
    </section>
  );
}

// The page links are not prefetched, for the same reason as the title links.
function Pagination({ search, page, pages }: { search: PostSearch; page: number; pages: number }) {
  const pageRange = pageWindow(page, pages);

  return (
    <nav aria-label="Posts pages" className="flex items-center justify-center gap-2 pt-3">
      {page > 1 ? (
        <Link
          href={pageHref(page - 1, search)}
          prefetch={false}
          aria-label="Previous page"
          className={buttonVariants({ variant: "outline", size: "icon" })}
        >
          <ArrowLeft />
        </Link>
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            buttonVariants({ variant: "outline", size: "icon" }),
            "pointer-events-none opacity-50",
          )}
        >
          <ArrowLeft />
        </span>
      )}
      {pageRange.map((value) => (
        <Link
          key={value}
          href={pageHref(value, search)}
          prefetch={false}
          aria-current={value === page ? "page" : undefined}
          className={buttonVariants({
            variant: value === page ? "default" : "outline",
            size: "icon",
          })}
        >
          {value}
        </Link>
      ))}
      {page < pages ? (
        <Link
          href={pageHref(page + 1, search)}
          prefetch={false}
          aria-label="Next page"
          className={buttonVariants({ variant: "outline", size: "icon" })}
        >
          <ArrowRight />
        </Link>
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            buttonVariants({ variant: "outline", size: "icon" }),
            "pointer-events-none opacity-50",
          )}
        >
          <ArrowRight />
        </span>
      )}
    </nav>
  );
}

// The address of a page with the same search, filters, sort order and My posts, so
// changing page keeps them. parsePostSearch reads them back.
function pageHref(page: number, { query, type, tagIds, sort, mine }: PostSearch) {
  const searchParams = new URLSearchParams();
  if (query) searchParams.set("q", query);
  if (type) searchParams.set("type", type);
  for (const tagId of tagIds) searchParams.append("tag", tagId);
  if (sort !== "newest") searchParams.set("sort", sort);
  if (mine) searchParams.set("mine", "1");
  if (page > 1) searchParams.set("page", String(page));
  const search = searchParams.toString();
  return search ? `/posts?${search}` : "/posts";
}

function trimDescription(description: string) {
  const normalized = description.trim().replace(/\s+/g, " ");
  if (normalized.length <= 185) return normalized;
  return `${normalized.slice(0, 182).trimEnd()}…`;
}
