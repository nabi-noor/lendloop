"use client";

import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { dateRange, loanStatus, timeAgo } from "@/lib/format";
import { api } from "../../convex/_generated/api";
import { AnimatePresence, motion } from "motion/react";
import { CardsSkeleton } from "./loading";
import { ActionButton, Badge, Empty } from "./ui";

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
        className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-tool border-r-transparent"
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

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.06 }}
      className="panel p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">{loan.toolName}</h2>
          <p className="text-muted">
            {side === "owner"
              ? `For ${loan.otherName}`
              : `From ${loan.otherName}`}
            , {dateRange(loan.startDate, loan.endDate)}
          </p>
          {loan.otherEmail && (
            <a
              className="text-tool underline underline-offset-2"
              href={`mailto:${loan.otherEmail}`}
            >
              {loan.otherEmail}
            </a>
          )}
        </div>
        <motion.span
          key={status.label}
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          <Badge tone={status.tone}>{status.label}</Badge>
        </motion.span>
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
                className={`flex items-center gap-2 ${entry.state === "failed" ? "text-late" : ""}`}
              >
                <StateMark state={entry.state} />
                {describe(entry)}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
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
