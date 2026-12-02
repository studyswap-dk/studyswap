"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { Search, UserRound } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { POST_TYPES } from "@/domain/post";
import { MAX_TAG_FILTERS, type PostSearch as PostSearchValues } from "@/lib/post-search";
import type { PostTagOption } from "@/lib/posts";
import { cn } from "@/lib/utils";

type PostSearchProps = {
  search: PostSearchValues;
  tagOptions: PostTagOption[];
};

// F5, F6: the search form on /posts. It sends the search, the filters, the sort order and
// My posts in the address, where parsePostSearch reads them again.
export function PostSearch({ search, tagOptions }: PostSearchProps) {
  const { query, type, sort } = search;
  const [selectedTagIds, setSelectedTagIds] = useState(search.tagIds);
  const [mine, setMine] = useState(search.mine);
  const formRef = useRef<HTMLFormElement>(null);

  // A browser that keeps the page in its back/forward cache shows it again as it was left,
  // with My posts or a tag pressed just before the page was left. Back on the page, the
  // buttons follow the address again, so the next search does not send them unnoticed.
  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      setMine(search.mine);
      setSelectedTagIds(search.tagIds);
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [search]);

  // F6.3: My posts is a toggle like the tags, but it searches at once, because it changes
  // which posts there are to search in, not just narrows them. flushSync puts the hidden
  // field in the form before it is sent.
  function toggleMine() {
    flushSync(() => setMine((current) => !current));
    formRef.current?.requestSubmit();
  }

  function toggleTag(tagId: string) {
    setSelectedTagIds((selected) =>
      selected.includes(tagId)
        ? selected.filter((selectedId) => selectedId !== tagId)
        : [...selected, tagId],
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Search</CardTitle>
        <CardDescription>
          Search by topic, filter by post type or tags, and choose a sort order. My posts shows only
          your own posts, closed ones too.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <search aria-label="Search">
          <form ref={formRef} action="/posts" method="get" className="flex flex-col gap-4">
            <FieldGroup className="gap-4 md:grid md:grid-cols-4">
              <Field className="md:col-span-2">
                <FieldLabel htmlFor="post-search">Search posts</FieldLabel>
                <Input
                  id="post-search"
                  name="q"
                  type="search"
                  placeholder="Search by topic or skill"
                  defaultValue={query}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="post-type">Post type</FieldLabel>
                <NativeSelect id="post-type" name="type" defaultValue={type ?? ""}>
                  <option value="">All post types</option>
                  {POST_TYPES.map((postType) => (
                    <option key={postType} value={postType}>
                      {postType === "seeking" ? "Seeking help" : "Offering help"}
                    </option>
                  ))}
                </NativeSelect>
              </Field>

              <Field>
                <FieldLabel htmlFor="post-sort">Sort by</FieldLabel>
                <NativeSelect id="post-sort" name="sort" defaultValue={sort}>
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="title-asc">Title A–Z</option>
                  <option value="title-desc">Title Z–A</option>
                </NativeSelect>
              </Field>
            </FieldGroup>

            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm leading-none font-medium">Filter by tags</legend>
              <FieldDescription>
                Select up to {MAX_TAG_FILTERS} tags to show posts that match at least one of them.
              </FieldDescription>
              {tagOptions.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {tagOptions.map((tag) => {
                    const selected = selectedTagIds.includes(tag.id);
                    // parsePostSearch keeps only the first MAX_TAG_FILTERS, so the rest
                    // cannot be selected once the limit is reached.
                    const full = !selected && selectedTagIds.length >= MAX_TAG_FILTERS;
                    return (
                      <Button
                        key={tag.id}
                        type="button"
                        size="sm"
                        variant={selected ? "default" : "outline"}
                        aria-pressed={selected}
                        disabled={full}
                        onClick={() => toggleTag(tag.id)}
                        className="h-auto min-h-7 max-w-full text-left break-words whitespace-normal"
                      >
                        {tag.name}
                      </Button>
                    );
                  })}
                </div>
              ) : (
                <FieldDescription>
                  Tags will appear here when students add them to posts.
                </FieldDescription>
              )}
            </fieldset>

            {selectedTagIds.map((tagId) => (
              <input key={tagId} type="hidden" name="tag" value={tagId} />
            ))}
            {mine ? <input type="hidden" name="mine" value="1" /> : null}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="secondary">
                <Search data-icon="inline-start" />
                Search
              </Button>
              <Link
                href="/posts"
                onClick={(event) => {
                  setSelectedTagIds([]);
                  setMine(false);
                  event.currentTarget.closest("form")?.reset();
                }}
                className={cn(buttonVariants({ variant: "ghost" }), "w-fit")}
              >
                Clear filters
              </Link>
              <Button
                type="button"
                variant={mine ? "default" : "outline"}
                aria-pressed={mine}
                onClick={toggleMine}
                className="sm:ml-auto"
              >
                <UserRound data-icon="inline-start" />
                My posts
              </Button>
            </div>
          </form>
        </search>
      </CardContent>
    </Card>
  );
}
