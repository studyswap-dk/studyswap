// F3, F4, F5: the rules for a valid post.
// The form and the server both use these functions, so the rules exist in one place.

export const POST_TYPES = ["seeking", "offering"] as const;
export type PostType = (typeof POST_TYPES)[number];

export const TITLE_MIN_LENGTH = 5;
export const TITLE_MAX_LENGTH = 100;
export const DESCRIPTION_MIN_LENGTH = 20;
export const DESCRIPTION_MAX_LENGTH = 2000;

export type NewPost = {
  type: PostType;
  title: string;
  description: string;
};

export const MAX_TAGS_PER_POST = 5;
export const MAX_TAG_NAME_LENGTH = 32;
export type PostTagError = "invalid" | "tooLong" | "tooMany";

export type PostTagsValidation = { ok: true; tags: string[] } | { ok: false; code: PostTagError };

export type PostField = keyof NewPost;

// NF1: why a field of a post is refused. The user interface turns the code into a text,
// with the limits from the constants above.
export type PostFieldError = "required" | "tooShort" | "tooLong";

export type PostValidation =
  | { ok: true; post: NewPost }
  | { ok: false; field: PostField; code: PostFieldError };

// Leading and trailing whitespace is removed before the length is counted,
// and the trimmed text is what is saved.
function trimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

// Each function returns a code, or null when the value is valid.

export function validateType(value: unknown): PostFieldError | null {
  return POST_TYPES.includes(value as PostType) ? null : "required";
}

export function validateTitle(value: unknown): PostFieldError | null {
  const title = trimmed(value);
  if (title.length === 0) return "required";
  if (title.length < TITLE_MIN_LENGTH) return "tooShort";
  if (title.length > TITLE_MAX_LENGTH) return "tooLong";
  return null;
}

export function validateDescription(value: unknown): PostFieldError | null {
  const description = trimmed(value);
  if (description.length === 0) return "required";
  if (description.length < DESCRIPTION_MIN_LENGTH) return "tooShort";
  if (description.length > DESCRIPTION_MAX_LENGTH) return "tooLong";
  return null;
}

// The input is unknown on purpose: a Server Action can be called with anything,
// not only with what the form sends.
export function validatePost(value: unknown): PostValidation {
  const input: Partial<Record<PostField, unknown>> =
    typeof value === "object" && value !== null ? value : {};

  const checks: [PostField, PostFieldError | null][] = [
    ["type", validateType(input.type)],
    ["title", validateTitle(input.title)],
    ["description", validateDescription(input.description)],
  ];

  for (const [field, code] of checks) {
    if (code !== null) return { ok: false, field, code };
  }

  return {
    ok: true,
    post: {
      type: input.type as PostType,
      title: trimmed(input.title),
      description: trimmed(input.description),
    },
  };
}

// F5, F6: tags are optional, but a submitted tag list is normalized and bounded
// before it is written to the shared tag table.
export function validatePostTags(value: unknown): PostTagsValidation {
  if (value === undefined || value === null || value === "") {
    return { ok: true, tags: [] };
  }
  if (typeof value !== "string") return { ok: false, code: "invalid" };

  const tags = value
    .split(",")
    .map((name) => name.trim().replace(/\s+/g, " ").toLowerCase())
    .filter(Boolean);

  if (tags.some((name) => name.length > MAX_TAG_NAME_LENGTH)) {
    return { ok: false, code: "tooLong" };
  }

  const uniqueTags = [...new Set(tags)];
  if (uniqueTags.length > MAX_TAGS_PER_POST) {
    return { ok: false, code: "tooMany" };
  }

  return { ok: true, tags: uniqueTags };
}

// The values of postStatus in db/schema.ts, written out because domain/ does not import
// the database. A new status in the schema makes typecheck fail where lib/ passes a
// post's status to the rules below, so the two cannot drift apart unnoticed.
export const POST_STATUSES = ["open", "closed", "removed"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

// F22: a post a moderator has removed is no longer shown to anyone, and nor are the
// conversations on it. Open and closed posts are shown. The statuses are a list, so
// lib/ can filter on the same rule in SQL, where a limit must only count what is shown.
export const SHOWN_POST_STATUSES = ["open", "closed"] as const satisfies readonly PostStatus[];

export function isPostShown(status: PostStatus): boolean {
  return (SHOWN_POST_STATUSES as readonly PostStatus[]).includes(status);
}

// F8, F10: only open posts are listed in /posts, because only they can get new
// proposals and new conversations. A closed post is still shown on its own page, in the
// conversations about it and to its author under My posts (F6.3), see isPostShown.
export const LISTED_POST_STATUSES = ["open"] as const satisfies readonly PostStatus[];

export function isPostListed(status: PostStatus): boolean {
  return (LISTED_POST_STATUSES as readonly PostStatus[]).includes(status);
}

// F7: the post as closing it needs to know it.
export type ClosablePost = {
  authorId: string;
  status: PostStatus;
};

// NF1: why closing a post is refused. The user interface turns the code into a text.
export type ClosePostRefusal = "postNotFound" | "notAuthor" | "alreadyClosed";

// F7: may this student close the post? Only the author, and only an open post. A post a
// moderator has removed is not shown, so it answers as if it did not exist, also to its
// author. Closing does not touch the agreements or conversations on the post, see
// closePost in lib/posts.ts. A closed post cannot be opened again: the rule in
// kravspecifikation.tex that the author may reopen a post when its agreement falls away
// is not built.
export function decideClosePost(
  post: ClosablePost,
  userId: string,
): { ok: true } | { ok: false; code: ClosePostRefusal } {
  if (!isPostShown(post.status)) return { ok: false, code: "postNotFound" };
  if (post.authorId !== userId) return { ok: false, code: "notAuthor" };
  if (post.status !== "open") return { ok: false, code: "alreadyClosed" };
  return { ok: true };
}
