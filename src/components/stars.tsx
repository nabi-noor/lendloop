"use client";

import { useMutation } from "convex/react";
import { motion } from "motion/react";
import { useId, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { api } from "../../convex/_generated/api";
import { toast } from "./toast";
import {
  BusyLabel,
  buttonClass,
  Dialog,
  ErrorNote,
  Field,
  FieldError,
  useAction,
} from "./ui";

const STAR =
  "M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z";
const WORDS = ["", "Not good", "Could be better", "Fine", "Good", "Great"];

export type Rating = { average: number; count: number } | null;

function Star({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={className}>
      <path d={STAR} fill="currentColor" />
    </svg>
  );
}

/** "4.8 (12)" with a star, or nothing to judge by yet. */
export function RatingLabel({
  rating,
  none = "No ratings yet",
}: {
  rating: Rating;
  none?: string;
}) {
  if (!rating) return <span className="text-muted">{none}</span>;
  const average = rating.average.toFixed(1);
  return (
    <span className="inline-flex items-center gap-1 align-bottom whitespace-nowrap">
      <Star className="size-4 text-star" />
      <span className="sr-only">Rated</span>
      <span className="font-semibold">{average}</span>
      <span className="text-muted">
        ({rating.count}
        <span className="sr-only"> ratings</span>)
      </span>
    </span>
  );
}

export function Stars({ value }: { value: number }) {
  return (
    <span
      role="img"
      aria-label={`${value} out of 5 stars`}
      className="inline-flex"
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`size-4 ${star <= value ? "text-star" : "text-line"}`}
        />
      ))}
    </span>
  );
}

function StarInput({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (stars: number) => void;
  label: string;
}) {
  const name = useId();
  const [hovered, setHovered] = useState(0);
  const shown = hovered || value;
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="flex items-center" onMouseLeave={() => setHovered(0)}>
        {[1, 2, 3, 4, 5].map((star) => (
          <label
            key={star}
            onMouseEnter={() => setHovered(star)}
            className="cursor-pointer rounded-lg p-1 has-focus-visible:outline-3 has-focus-visible:outline-brand"
          >
            <input
              type="radio"
              name={name}
              value={star}
              checked={value === star}
              onChange={() => onChange(star)}
              className="sr-only"
            />
            <span className="sr-only">
              {star} {star === 1 ? "star" : "stars"}, {WORDS[star]}
            </span>
            <motion.span
              className="block"
              animate={{ scale: value === star ? [1, 1.25, 1] : 1 }}
            >
              <Star
                className={`size-9 transition-colors ${star <= shown ? "text-star" : "text-line"}`}
              />
            </motion.span>
          </label>
        ))}
        <span aria-hidden="true" className="ml-3 text-muted">
          {WORDS[shown]}
        </span>
      </div>
    </fieldset>
  );
}

const COMMENT_MAX = 300;

export function RateDialog({
  loanId,
  title,
  audience,
  placeholder,
  onClose,
}: {
  loanId: Id<"loans">;
  title: string;
  audience: string;
  placeholder: string;
  onClose: () => void;
}) {
  const submit = useMutation(api.reviews.submit);
  const { busy, error, run } = useAction();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [tried, setTried] = useState(false);
  const extra = comment.trim().length - COMMENT_MAX;
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="mt-1 text-muted">{audience}</p>
      <form
        noValidate
        className="mt-4 space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setTried(true);
          if (!stars || extra > 0) return;
          if (!(await run(() => submit({ loanId, stars, comment })))) return;
          onClose();
          toast("Rating posted");
        }}
      >
        <div>
          <StarInput label={title} value={stars} onChange={setStars} />
          <FieldError>
            {tried && !stars ? "Pick a star rating first." : undefined}
          </FieldError>
        </div>
        <Field
          label="Comment"
          hint="(optional)"
          error={
            extra > 0
              ? `Too long by ${extra} character${extra === 1 ? "" : "s"}.`
              : undefined
          }
        >
          {(props) => (
            <textarea
              {...props}
              rows={3}
              placeholder={placeholder}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          )}
        </Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={onClose}
          >
            Not now
          </button>
          <button className={buttonClass()} disabled={busy}>
            <BusyLabel busy={busy}>Post rating</BusyLabel>
          </button>
        </div>
      </form>
    </Dialog>
  );
}

type Review = {
  _id: string;
  stars: number;
  comment: string;
  authorName: string;
  loanEnd: string | null;
};

const month = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function ReviewList({ reviews }: { reviews: Review[] }) {
  return (
    <ul className="divide-y divide-line">
      {reviews.map((review) => (
        <li key={review._id} className="py-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold">{review.authorName}</span>
            <Stars value={review.stars} />
            {review.loanEnd && (
              <span className="text-sm text-muted">
                {month.format(new Date(review.loanEnd))}
              </span>
            )}
          </div>
          {review.comment && (
            <p className="mt-1 max-w-prose wrap-break-word">{review.comment}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
