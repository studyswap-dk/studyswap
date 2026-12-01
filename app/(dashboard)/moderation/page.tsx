import { Scale, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { cardTitleId } from "@/components/confirm/card-title-id";
import { OpenDisputeCard } from "@/components/disputes/open-dispute-card";
import { StickyList } from "@/components/moderation/sticky-list";
import { PageHeader } from "@/components/page-header";
import { AuthorLine } from "@/components/posts/author-line";
import { PostDescription } from "@/components/posts/post-description";
import { PostTypeBadge } from "@/components/posts/post-type-badge";
import { ModerationActions } from "@/components/reports/moderation-actions";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { requireModerator } from "@/lib/current-user";
import { formatDateTime } from "@/lib/dates";
import { getOpenDisputes, type OpenDisputeItem } from "@/lib/disputes";
import { getReportedPosts, type ReportedPostItem } from "@/lib/reports";

// F21, F22: one reported post. After the moderator's decision StickyList keeps the card,
// dimmed, with the receipt in the footer, until the page is loaded again. ModerationActions
// sets data-handled, also when the post was decided elsewhere, and the header and content
// fade; the footer with the receipt does not.
function ReportedPostCard({ item }: { item: ReportedPostItem }) {
  const count = item.reports.length;
  return (
    <Card className="group/card">
      <CardHeader className="gap-2 transition-opacity group-has-data-handled/card:opacity-60">
        <div className="flex flex-wrap items-center gap-2">
          <PostTypeBadge type={item.type} />
          {item.status === "closed" ? <Badge variant="outline">Closed</Badge> : null}
          <Badge>
            {count} {count === 1 ? "report" : "reports"}
          </Badge>
        </div>
        <CardTitle id={cardTitleId(item.id)} tabIndex={-1} className="text-lg leading-snug">
          <Link href={`/posts/${item.id}`} className="hover:underline">
            {item.title}
          </Link>
        </CardTitle>
        <PostDescription text={item.description} />
        <AuthorLine name={item.authorName} programme={item.authorProgramme} />
      </CardHeader>
      <CardContent className="transition-opacity group-has-data-handled/card:opacity-60">
        <h3 className="mb-2 text-sm font-medium">Reasons</h3>
        <ul className="flex flex-col gap-3">
          {item.reports.map((r) => (
            <li key={r.id} className="rounded-lg border bg-muted/40 p-3 text-sm">
              <p className="break-words whitespace-pre-wrap">{r.reason}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {r.reporterName} ·{" "}
                <time dateTime={r.createdAt.toISOString()}>{formatDateTime(r.createdAt)}</time>
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
      <CardFooter>
        {/* Keyed on the open reports: a post reported again while the page is open comes
            back with the same id, and StickyList keeps the card, so without the key the
            actions would keep the old receipt and no buttons. New reports start them over. */}
        <ModerationActions key={item.reports.map((r) => r.id).join()} postId={item.id} />
      </CardFooter>
    </Card>
  );
}

// F16: the open disputes, which the moderator decides.
function DisputesSection({ disputes }: { disputes: OpenDisputeItem[] | null }) {
  return (
    <section aria-labelledby="disputes-title" className="flex flex-col gap-4">
      <h2 id="disputes-title" className="text-2xl font-semibold tracking-tight">
        Disputes
      </h2>
      {disputes === null ? (
        <Card>
          <CardHeader>
            <CardTitle>Disputes are unavailable</CardTitle>
            <CardDescription>The disputes could not be loaded. Please try again.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <StickyList
          items={disputes.map((item) => ({
            id: item.agreementId,
            node: <OpenDisputeCard item={item} />,
          }))}
          empty={
            <Empty>
              <Scale aria-hidden="true" className="size-8 text-muted-foreground" />
              <EmptyTitle>No open disputes</EmptyTitle>
              <EmptyDescription>
                When a receiver disputes the help, it shows up here.
              </EmptyDescription>
            </Empty>
          }
          done="No more open disputes."
        />
      )}
    </section>
  );
}

// F16, F21, F22: the open disputes, which a moderator decides, and the posts students have
// reported, which a moderator removes or whose reports they dismiss. Only for moderators;
// anyone else gets "not found".
export default async function ModerationPage() {
  await connection();
  await requireModerator();

  let disputes: OpenDisputeItem[] | null = null;
  try {
    disputes = await getOpenDisputes();
  } catch (error) {
    console.error("Could not load the disputes:", error);
  }

  let items: ReportedPostItem[] | null = null;
  try {
    items = await getReportedPosts();
  } catch (error) {
    console.error("Could not load the reported posts:", error);
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Moderation"
        title="Moderation"
        description="Decide disputes about agreements, and remove reported posts that break the guidelines or dismiss their reports."
      />
      <DisputesSection disputes={disputes} />
      {/* F21, F22: the same structure as the disputes, so both are regions a screen reader can jump to. */}
      <section aria-labelledby="reported-posts-title" className="flex flex-col gap-4">
        <h2 id="reported-posts-title" className="text-2xl font-semibold tracking-tight">
          Reported posts
        </h2>
        {items === null ? (
          <Card>
            <CardHeader>
              <CardTitle>Reported posts are unavailable</CardTitle>
              <CardDescription>
                The reported posts could not be loaded. Please try again.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <StickyList
            items={items.map((item) => ({
              id: item.id,
              node: <ReportedPostCard item={item} />,
            }))}
            empty={
              <Empty>
                <ShieldCheck aria-hidden="true" className="size-8 text-muted-foreground" />
                <EmptyTitle>No reported posts</EmptyTitle>
                <EmptyDescription>
                  When a student reports a post, it shows up here.
                </EmptyDescription>
              </Empty>
            }
            done="No more reported posts."
          />
        )}
      </section>
    </div>
  );
}
