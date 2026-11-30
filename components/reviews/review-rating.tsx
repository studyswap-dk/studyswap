import { Star } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ReviewSummary } from "@/lib/reviews";

const STARS = 5;

// F17, F18: an average over several reviews, or a single score when single is set. A
// single score is one review's own, so it is shown as "4 / 5" without "(1 review)".
export function ReviewRating({
  summary,
  single = false,
  className,
}: {
  summary: ReviewSummary;
  single?: boolean;
  className?: string;
}) {
  if (summary.count === 0) {
    return <p className={cn("text-sm text-muted-foreground", className)}>No reviews yet.</p>;
  }

  // F18: rounded to one decimal, the same number the text shows, so the stars and the
  // text never disagree. A whole number is shown without ".0".
  const rounded = Math.round(summary.average * 10) / 10;
  const average = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  const reviews = `${summary.count} ${summary.count === 1 ? "review" : "reviews"}`;

  return (
    <div
      aria-label={`${average} out of ${STARS} stars${single ? "" : ` from ${reviews}`}`}
      className={cn("flex items-center gap-1.5", className)}
    >
      <span aria-hidden="true" className="inline-flex items-center gap-0.5">
        {Array.from({ length: STARS }, (_, index) => (
          <PartialStar key={index} fill={Math.min(Math.max(rounded - index, 0), 1)} />
        ))}
      </span>
      <span className="text-sm font-medium">
        {average} / {STARS}
      </span>
      {single ? null : <span className="text-sm text-muted-foreground">({reviews})</span>}
    </div>
  );
}

// An empty star with a filled one on top, cut to the share of the star that is filled,
// so 4.5 shows four and a half stars and 4.3 a little less.
function PartialStar({ fill }: { fill: number }) {
  return (
    <span className="relative inline-block size-4">
      <Star className="absolute inset-0 size-4 text-muted-foreground" />
      {fill > 0 ? (
        <span
          data-fill={fill}
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ width: `${fill * 100}%` }}
        >
          <Star className="size-4 fill-current text-primary" />
        </span>
      ) : null}
    </span>
  );
}
