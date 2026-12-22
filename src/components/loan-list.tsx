"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useState } from "react";
import { dateRange, loanStatus, returnConditions, timeAgo } from "@/lib/format";
import { api } from "../../convex/_generated/api";
import { AnimatePresence, motion } from "motion/react";
import { CardsSkeleton } from "./loading";
import { ReportDialog } from "./report-dialog";
import { RateDialog, RatingLabel, ReviewList, Stars } from "./stars";
import { PhotoStrip, ToolPicture } from "./tool-picture";
import { ActionButton, Badge, buttonClass, Dialog, Empty } from "./ui";

type Loan = FunctionReturnType<typeof api.loans.incoming>[number];

const events: Record<string, string> = {
  "loan.requested": "Owner notified of the request",
  "loan.approved": "Borrower told it's approved",
  "loan.declined": "Borrower told it's declined",
  "loan.cancelled": "Owner told it's cancelled",
  "loan.returned": "Borrower told it's returned",
  "loan.overdue": "Reminder sent",
};

function describe(entry: Loan["activity"][number]) {
  const label = events[entry.type] ?? "Message sent";
  if (entry.state === "delivered") return `${label} ${timeAgo(entry.at)}`;
  if (entry.state === "failed") return `Not delivered: ${label.toLowerCase()}`;
  return `Sending: ${label.toLowerCase()}`;
}

/** A tick that draws itself, a spinner while sending, or a cross. */
function StateMark({ state }: { state: string }) {
  if (state !== "delivered" && state !== "failed") {
    return (
      <span
        aria-hidden="true"
        className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-brand border-r-transparent"
      />
    );
  }
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-3.5 shrink-0 fill-none stroke-current stroke-2"
    >
      <motion.path
        d={state === "failed" ? "M3 3l10 10M13 3 3 13" : "M2 9l4 4 8-10"}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.4 }}
      />
    </svg>
  );
}

function Report({ report }: { report: NonNullable<Loan["report"]> }) {
  const { label, tone } = returnConditions[report.condition];
  return (
    <div className="space-y-2 rounded-xl bg-well p-4">
      <h3 className="flex flex-wrap items-center gap-2 text-base">
        Return report <Badge tone={tone}>{label}</Badge>
      </h3>
      {report.notes && <p className="wrap-break-word">{report.notes}</p>}
      <PhotoStrip photos={report.photos} label="Return report" />
    </div>
  );
}

function Said({
  who,
  review,
}: {
  who: string;
  review: NonNullable<Loan["yourReview"]>;
}) {
  return (
    <div>
      <p className="flex flex-wrap items-center gap-x-2">
        <span className="font-semibold">{who}</span>
        {review.removed ? (
          <span className="text-muted">Removed by an admin</span>
        ) : (
          <Stars value={review.stars} />
        )}
      </p>
      {review.comment && <p className="wrap-break-word">{review.comment}</p>}
    </div>
  );
}

function BorrowerReviews({
  loanId,
  name,
  onClose,
}: {
  loanId: Loan["_id"];
  name: string;
  onClose: () => void;
}) {
  const reviews = useQuery(api.reviews.forBorrower, { loanId });
  return (
    <Dialog title={`${name} as a borrower`} onClose={onClose}>
      {reviews ? (
        <ReviewList reviews={reviews} />
      ) : (
        <div className="skeleton my-4 h-24" />
      )}
      <div className="flex justify-end">
        <button
          type="button"
          className={buttonClass("secondary")}
          onClick={onClose}
        >
          Close
        </button>
      </div>
    </Dialog>
  );
}

function LoanCard({
  loan,
  side,
  index,
}: {
  loan: Loan;
  side: "owner" | "borrower";
  index: number;
}) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const cancel = useMutation(api.loans.cancel);
  const status = loanStatus(loan);
  const loanId = loan._id;

  const [dialog, setDialog] = useState<"report" | "rate" | "reviews" | null>(
    null,
  );
  const name = loan.otherName;

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.05 }}
      className="panel p-5"
    >
      <div className="flex gap-4">
        <ToolPicture
          name={loan.toolName}
          category={loan.category}
          photo={loan.cover}
          className="size-20 shrink-0 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <motion.span
            key={status.label}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="float-right ml-2"
          >
            <Badge tone={status.tone}>{status.label}</Badge>
          </motion.span>
          <h2 className="text-lg leading-snug wrap-break-word">
            {loan.toolId ? (
              <Link href={`/tools/${loan.toolId}`} className="hover:underline">
                {loan.toolName}
              </Link>
            ) : (
              loan.toolName
            )}
          </h2>
          <p className="text-muted">
            {side === "owner" ? `For ${name}` : `From ${name}`},{" "}
            {dateRange(loan.startDate, loan.endDate)}
          </p>
          {side === "owner" && loan.otherRating ? (
            <button
              type="button"
              aria-label={`Read what lenders said about ${name}`}
              className="flex items-center gap-1 hover:underline"
              onClick={() => setDialog("reviews")}
            >
              <RatingLabel rating={loan.otherRating} />
              <span className="text-brand underline underline-offset-2">
                as a borrower
              </span>
            </button>
          ) : (
            <p>
              <RatingLabel
                rating={loan.otherRating}
                none={side === "owner" ? "First-time borrower" : "New lender"}
              />
              {side === "borrower" && loan.otherRating && (
                <span className="text-muted"> as a lender</span>
              )}
            </p>
          )}
          {loan.otherEmail && (
            <a
              className="block truncate text-brand underline underline-offset-2"
              href={`mailto:${loan.otherEmail}`}
            >
              {loan.otherEmail}
            </a>
          )}
        </div>
      </div>

      {(loan.status === "requested" ||
        (loan.status === "approved" && side === "owner")) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {side === "owner" && loan.status === "requested" && (
            <>
              <ActionButton
                done={`Approved. ${loan.otherName} is being told.`}
                action={() => approve({ loanId })}
              >
                Approve
              </ActionButton>
              <ActionButton
                variant="secondary"
                done="Request declined"
                action={() => decline({ loanId })}
              >
                Decline
              </ActionButton>
            </>
          )}
          {side === "owner" && loan.status === "approved" && (
            <ActionButton
              variant="secondary"
              done="Marked as returned"
              onDone={() => setDialog("report")}
              action={() => markReturned({ loanId })}
            >
              Mark returned
            </ActionButton>
          )}
          {side === "borrower" && loan.status === "requested" && (
            <ActionButton
              variant="secondary"
              done="Request cancelled"
              action={() => cancel({ loanId })}
            >
              Cancel request
            </ActionButton>
          )}
        </div>
      )}

      {loan.status === "returned" && (
        <div className="mt-4 space-y-3">
          {loan.report && <Report report={loan.report} />}
          {loan.theirReview && (
            <Said
              who={`${name} rated ${side === "owner" ? "the tool" : "you"}`}
              review={loan.theirReview}
            />
          )}
          {loan.yourReview && (
            <Said
              who={`You rated ${side === "owner" ? name : "the tool"}`}
              review={loan.yourReview}
            />
          )}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {side === "owner" && !loan.report && (
              <button
                type="button"
                className={buttonClass()}
                onClick={() => setDialog("report")}
              >
                Report its condition
              </button>
            )}
            {!loan.yourReview && (
              <button
                type="button"
                className={buttonClass(
                  side === "owner" && !loan.report ? "secondary" : "primary",
                )}
                onClick={() => setDialog("rate")}
              >
                Rate {side === "owner" ? name : "this tool"}
              </button>
            )}
          </div>
        </div>
      )}

      {loan.activity.length > 0 && (
        <ul
          aria-label="Automation activity"
          className="mt-4 space-y-1 border-t border-line pt-3 text-sm text-muted"
        >
          <AnimatePresence initial={false}>
            {loan.activity.slice(0, 3).map((entry) => (
              <motion.li
                key={`${entry.type}-${entry.state}-${entry.at}`}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className={`flex items-center gap-2 ${entry.state === "failed" ? "text-late-ink" : ""}`}
              >
                <StateMark state={entry.state} />
                {describe(entry)}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {dialog === "report" && (
        <ReportDialog
          loanId={loanId}
          toolName={loan.toolName}
          borrowerName={name}
          onClose={() => setDialog(null)}
          onSent={() => setDialog(loan.yourReview ? null : "rate")}
        />
      )}
      {dialog === "rate" && (
        <RateDialog
          loanId={loanId}
          onClose={() => setDialog(null)}
          {...(side === "owner"
            ? {
                title: `How was ${name} as a borrower?`,
                audience: `${name} and lenders they ask will see this with your first name.`,
                placeholder: "Returned on time and clean",
              }
            : {
                title: `How was the ${loan.toolName}?`,
                audience: "Neighbors will see this with your first name.",
                placeholder: "Both batteries were charged",
              })}
        />
      )}
      {dialog === "reviews" && (
        <BorrowerReviews
          loanId={loanId}
          name={name}
          onClose={() => setDialog(null)}
        />
      )}
    </motion.li>
  );
}

export function LoanList({
  loans,
  side,
}: {
  loans: Loan[] | undefined;
  side: "owner" | "borrower";
}) {
  if (loans === undefined) return <CardsSkeleton />;
  if (loans.length === 0) {
    return (
      <Empty>
        {side === "owner"
          ? "No one has asked for your tools yet."
          : "You haven't asked to borrow anything yet."}
      </Empty>
    );
  }
  return (
    <ul className="grid items-start gap-4 md:grid-cols-2">
      {loans.map((loan, index) => (
        <LoanCard key={loan._id} loan={loan} side={side} index={index} />
      ))}
    </ul>
  );
}
