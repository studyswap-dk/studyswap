import { Star } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ReviewSummary } from "@/lib/reviews";

const STARS = 5;

// F17, F18: how a rating is shown.
// - average: an average over a student's reviews, "4.5 / 5 (2 reviews)"
// - single: one review's own score, "4 / 5", because "(1 review)" says nothing there
// - compact: the stars and "4.5" only, for a post card where space is short. The full
//   text is still read out by screen readers
export type ReviewRatingVariant = "average" | "single" | "compact";

// One line per variant. satisfies makes TypeScript fail if a variant is missing. A post
// card gets smaller stars, so they match the small text and leave room for the author's
// name on a phone. The class names are written out in full, so Tailwind finds them.
const SIZES = {
  average: { text: "text-sm", star: "size-4" },
  single: { text: "text-sm", star: "size-4" },
  compact: { text: "text-xs", star: "size-3" },
} as const satisfies Record<ReviewRatingVariant, { text: string; star: string }>;

type StarSize = (typeof SIZES)[ReviewRatingVariant]["star"];

export function ReviewRating({
  summary,
  variant = "average",
  className,
}: {
  summary: ReviewSummary;
  variant?: ReviewRatingVariant;
  className?: string;
}) {
  const sizes = SIZES[variant];

  if (summary.count === 0) {
    return <p className={cn(sizes.text, "text-muted-foreground", className)}>No reviews yet.</p>;
  }

  // F18: rounded to one decimal, the same number the text shows, so the stars and the
  // text never disagree. A whole number is shown without ".0".
  const rounded = Math.round(summary.average * 10) / 10;
  const average = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  const reviews = `${summary.count} ${summary.count === 1 ? "review" : "reviews"}`;

  const label = `${average} out of ${STARS} stars${variant === "single" ? "" : ` from ${reviews}`}`;

  // Screen readers read the label once. The stars and numbers are for the eye only, so
  // they are not read one by one, and the compact card still says how many reviews.
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="inline-flex items-center gap-0.5">
        {Array.from({ length: STARS }, (_, index) => (
          <PartialStar
            key={index}
            fill={Math.min(Math.max(rounded - index, 0), 1)}
            size={sizes.star}
          />
        ))}
      </span>
      <span aria-hidden="true" className={cn(sizes.text, "font-medium")}>
        {variant === "compact" ? average : `${average} / ${STARS}`}
      </span>
      {variant === "average" ? (
        <span aria-hidden="true" className="text-sm text-muted-foreground">
          ({reviews})
        </span>
      ) : null}
    </div>
  );
}

// An empty star with a filled one on top, cut to the share of the star that is filled,
// so 4.5 shows four and a half stars and 4.3 a little less.
function PartialStar({ fill, size }: { fill: number; size: StarSize }) {
  return (
    <span className={cn("relative inline-block", size)}>
      <Star className={cn("absolute inset-0 text-muted-foreground", size)} />
      {fill > 0 ? (
        <span
          data-fill={fill}
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ width: `${fill * 100}%` }}
        >
          <Star className={cn("fill-current text-primary", size)} />
        </span>
      ) : null}
    </span>
  );
}
