import Link from "next/link";

import { LiveUpdates } from "@/components/live-updates/live-updates";
import { PageHeader } from "@/components/page-header";
import { PostSearch } from "@/components/posts/post-search";
import { PostsList } from "@/components/posts/posts-list";
import { buttonVariants } from "@/components/ui/button";
import { parsePage } from "@/lib/pagination";
import { parsePostSearch } from "@/lib/post-search";
import { requireStudent } from "@/lib/current-user";
import { getPosts, hasListedPost } from "@/lib/posts";
import { cn } from "@/lib/utils";

type PostsPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    page?: string | string[];
    type?: string | string[];
    tag?: string | string[];
    sort?: string | string[];
    mine?: string | string[];
  }>;
};

export default async function PostsPage({ searchParams }: PostsPageProps) {
  const params = await searchParams;
  const search = parsePostSearch(params);
  const page = parsePage(params.page);
  const user = await requireStudent();
  const [posts, hasOwnPost] = await Promise.all([
    getPosts(user.id, { ...search, page }),
    // Without the check the page only stops following along, so an error must not take
    // the posts with it. getPosts handles its own errors and shows that it is unavailable.
    hasListedPost(user.id).catch((error: unknown) => {
      console.error("Could not check whether the student has an open post:", error);
      return false;
    }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader
          eyebrow="Learn together"
          title="Browse posts"
          description="Find a student to learn with, or share what you know with the community."
        />
        <Link href="/posts/new" className={cn(buttonVariants(), "w-fit")}>
          Create post
        </Link>
      </section>

      {/* The key gives the form a fresh state when the address changes. */}
      <PostSearch key={JSON.stringify(search)} search={search} tagOptions={posts.tagOptions} />
      <PostsList posts={posts} search={search} />
      {/* F9, NF5.1: only for a student with an open post of their own, where a proposal
          can arrive, so the number in the navigation and the badge on the post follow.
          See docs/live-updates.md. */}
      {hasOwnPost ? <LiveUpdates /> : null}
    </div>
  );
}
