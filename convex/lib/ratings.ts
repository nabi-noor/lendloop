import { ConvexError, Infer, v } from "convex/values";

/** Kept next to what was rated, so lists don't have to read every review. */
export const ratingTotals = v.object({ sum: v.number(), count: v.number() });
type Totals = Infer<typeof ratingTotals>;

export function addRating(
  totals: Totals | undefined,
  stars: number,
  direction: 1 | -1 = 1,
): Totals {
  return {
    sum: (totals?.sum ?? 0) + stars * direction,
    count: (totals?.count ?? 0) + direction,
  };
}

export function rating(totals: Totals | undefined) {
  if (!totals || totals.count === 0) return null;
  return { average: totals.sum / totals.count, count: totals.count };
}

export function assertStars(stars: number): void {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    throw new ConvexError("Pick 1 to 5 stars.");
  }
}

/** Trims free text and refuses it when it's too long. */
export function cleanText(text: string, max: number, label: string): string {
  const clean = text.trim();
  if (clean.length > max) {
    throw new ConvexError(`Keep ${label} under ${max} characters.`);
  }
  return clean;
}
