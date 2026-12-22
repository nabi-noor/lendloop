"use client";

import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { type ReactNode, useState } from "react";
import { CardsSkeleton, RowsSkeleton } from "@/components/loading";
import { SignedIn } from "@/components/signed-in";
import { RatingLabel, Stars } from "@/components/stars";
import { PhotoStrip } from "@/components/tool-picture";
import { ActionButton, Badge, buttonClass, Empty, Tabs } from "@/components/ui";
import {
  conditions,
  dateRange,
  loanStatus,
  returnConditions,
  timeAgo,
} from "@/lib/format";
import { api } from "../../../convex/_generated/api";

type Tab = "reports" | "loans" | "people" | "reviews" | "problems";
type Report = FunctionReturnType<typeof api.reports.listAll>["page"][number];

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-150 text-left">
        <thead className="border-b border-line text-muted">
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className="px-5 py-3 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&_td]:px-5 [&_td]:py-3">
          {children}
        </tbody>
      </table>
    </div>
  );
}

function More({ status, onClick }: { status: string; onClick: () => void }) {
  if (status !== "CanLoadMore") return null;
  return (
    <button
      type="button"
      className={`mt-4 ${buttonClass("secondary")}`}
      onClick={onClick}
    >
      Show more
    </button>
  );
}

function Person({ role, person }: { role: string; person: Report["owner"] }) {
  return (
    <p>
      <span className="text-muted">{role}: </span>
      {person ? (
        <a
          href={`mailto:${person.email}`}
          className="font-semibold text-brand underline underline-offset-2"
        >
          {person.name}
        </a>
      ) : (
        "Unknown"
      )}
    </p>
  );
}

/** How the tool went out next to how it came back. */
function ReportCard({ report }: { report: Report }) {
  const settle = useMutation(api.reports.settle);
  const { label, tone } = returnConditions[report.condition];
  return (
    <li className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl">{report.toolName}</h2>
          <p className="text-muted">
            Lent {dateRange(report.startDate, report.endDate)}, reported{" "}
            {timeAgo(report.at)}
          </p>
        </div>
        {report.needsReview && (
          <ActionButton
            done="Report settled"
            action={() => settle({ reportId: report._id })}
          >
            Mark as settled
          </ActionButton>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-6">
        <Person role="Owner" person={report.owner} />
        <Person role="Borrower" person={report.borrower} />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <section className="space-y-2 rounded-xl bg-well p-4">
          <h3 className="text-base">
            {report.before
              ? `Went out: ${conditions[report.before.condition].toLowerCase()}`
              : "Condition before wasn't recorded"}
          </h3>
          {report.before?.notes && (
            <p className="wrap-break-word">{report.before.notes}</p>
          )}
          <PhotoStrip photos={report.listingPhotos} label="Current listing" />
        </section>
        <section className="space-y-2 rounded-xl bg-well p-4">
          <h3 className="flex flex-wrap items-center gap-2 text-base">
            Came back: <Badge tone={tone}>{label}</Badge>
          </h3>
          {report.notes && <p className="wrap-break-word">{report.notes}</p>}
          <PhotoStrip photos={report.photos} label="Return report" />
        </section>
      </div>
    </li>
  );
}

function Reports() {
  const [openOnly, setOpenOnly] = useState(true);
  const { results, status, loadMore } = usePaginatedQuery(
    api.reports.listAll,
    { open: openOnly },
    { initialNumItems: 10 },
  );
  return (
    <>
      <label className="mb-5 flex w-fit cursor-pointer items-center gap-2 font-medium">
        <input
          type="checkbox"
          checked={openOnly}
          onChange={(event) => setOpenOnly(event.target.checked)}
          className="size-5 accent-brand"
        />
        Only show problems that aren&apos;t settled
      </label>
      {status === "LoadingFirstPage" ? (
        <CardsSkeleton />
      ) : results.length === 0 ? (
        <Empty>
          {openOnly
            ? "No open problems. Untick the box to see every report."
            : "No return reports yet. Owners send one when a tool comes back."}
        </Empty>
      ) : (
        <ul className="space-y-4">
          {results.map((report) => (
            <ReportCard key={report._id} report={report} />
          ))}
        </ul>
      )}
      <More status={status} onClick={() => loadMore(10)} />
    </>
  );
}

function Reviews() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.reviews.listAll,
    {},
    { initialNumItems: 25 },
  );
  const remove = useMutation(api.reviews.remove);
  if (status === "LoadingFirstPage") return <RowsSkeleton />;
  if (results.length === 0) return <Empty>No reviews yet.</Empty>;
  return (
    <>
      <ul className="panel divide-y divide-line">
        {results.map((review) => (
          <li
            key={review._id}
            className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
          >
            <div className="min-w-0 flex-1 basis-64">
              <p className="flex flex-wrap items-center gap-x-3">
                <span className="font-semibold">{review.subject}</span>
                <Stars value={review.stars} />
                <span className="text-muted">by {review.authorName}</span>
              </p>
              {review.comment && (
                <p className="wrap-break-word">{review.comment}</p>
              )}
            </div>
            <ActionButton
              variant="danger"
              confirm="Remove this review? It stops counting, and can't be posted again."
              done="Review removed"
              action={() => remove({ reviewId: review._id })}
            >
              Remove
            </ActionButton>
          </li>
        ))}
      </ul>
      <More status={status} onClick={() => loadMore(25)} />
    </>
  );
}

function Loans() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.loans.listAll,
    {},
    { initialNumItems: 25 },
  );
  if (status === "LoadingFirstPage") return <RowsSkeleton />;
  if (results.length === 0) return <Empty>No loans yet.</Empty>;
  return (
    <>
      <Table head={["Tool", "Owner", "Borrower", "Dates", "Status"]}>
        {results.map((loan) => {
          const { label, tone } = loanStatus(loan);
          return (
            <tr key={loan._id}>
              <td className="font-semibold">
                {loan.toolName}
                {loan.toolHidden && (
                  <span className="font-normal text-muted"> (removed)</span>
                )}
              </td>
              <td>{loan.ownerName}</td>
              <td>{loan.borrowerName}</td>
              <td className="whitespace-nowrap">
                {dateRange(loan.startDate, loan.endDate)}
              </td>
              <td>
                <Badge tone={tone}>{label}</Badge>
              </td>
            </tr>
          );
        })}
      </Table>
      <More status={status} onClick={() => loadMore(25)} />
    </>
  );
}

function People() {
  const users = useQuery(api.users.list);
  const setTrusted = useMutation(api.users.setTrustedLender);
  if (!users) return <RowsSkeleton />;
  return (
    <Table
      head={[
        "Name",
        "Email",
        "Role",
        "As lender",
        "As borrower",
        "Trusted Lender",
      ]}
    >
      {users.map((user) => (
        <tr key={user._id}>
          <td className="font-semibold">{user.name}</td>
          <td>{user.email}</td>
          <td>{user.role === "admin" ? "Admin" : "User"}</td>
          <td>
            <RatingLabel rating={user.lenderRating} none="None yet" />
          </td>
          <td>
            <RatingLabel rating={user.borrowerRating} none="None yet" />
          </td>
          <td>
            <ActionButton
              variant="secondary"
              done={
                user.trustedLender
                  ? `${user.name} is no longer a Trusted Lender`
                  : `${user.name} is now a Trusted Lender`
              }
              action={() =>
                setTrusted({ userId: user._id, trusted: !user.trustedLender })
              }
            >
              {user.trustedLender ? "Remove badge" : "Mark as trusted"}
            </ActionButton>
          </td>
        </tr>
      ))}
    </Table>
  );
}

const messages: Record<string, string> = {
  "loan.requested": "Request notice",
  "loan.approved": "Approval notice",
  "loan.declined": "Decline notice",
  "loan.cancelled": "Cancellation notice",
  "loan.returned": "Return notice",
  "loan.overdue": "Overdue reminder",
};

function Problem({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        <p className="wrap-break-word text-muted">{detail}</p>
      </div>
      <div>{children}</div>
    </li>
  );
}

function Problems() {
  const problems = useQuery(api.outbox.problems);
  const retryEvent = useMutation(api.outbox.retryEvent);
  const retryReminder = useMutation(api.outbox.retryReminder);
  const dismiss = useMutation(api.outbox.dismissError);
  if (!problems) return <RowsSkeleton />;
  const { events, reminders, workflowErrors } = problems;
  if (events.length + reminders.length + workflowErrors.length === 0) {
    return <Empty>All automations are working.</Empty>;
  }
  return (
    <ul className="panel divide-y divide-line">
      {events.map((event) => (
        <Problem
          key={event._id}
          title={`${messages[event.type]} for ${event.toolName}`}
          detail={`${event.error}. Gave up after ${event.attempts} tries.`}
        >
          <ActionButton
            done="Sending again"
            action={() => retryEvent({ eventId: event._id })}
          >
            Try again
          </ActionButton>
        </Problem>
      ))}
      {reminders.map((reminder) => (
        <Problem
          key={reminder._id}
          title={`Overdue reminder for ${reminder.toolName}`}
          detail={`${reminder.error} (${dateRange(reminder.date, reminder.date)})`}
        >
          <ActionButton
            done="Sending again"
            action={() => retryReminder({ reminderId: reminder._id })}
          >
            Try again
          </ActionButton>
        </Problem>
      ))}
      {workflowErrors.map((error) => (
        <Problem
          key={error._id}
          title={`${error.workflow} stopped at "${error.node}"`}
          detail={`${error.message} (${timeAgo(error.at)})`}
        >
          <ActionButton
            variant="secondary"
            action={() => dismiss({ errorId: error._id })}
          >
            Dismiss
          </ActionButton>
        </Problem>
      ))}
    </ul>
  );
}

function Admin() {
  const [tab, setTab] = useState<Tab>("reports");
  const me = useQuery(api.users.me);
  const isAdmin = me?.role === "admin";
  const open = useQuery(api.reports.openCount, isAdmin ? {} : "skip");
  if (!me) return <RowsSkeleton />;
  // Only for a friendlier page. Convex refuses these queries to non-admins.
  if (!isAdmin) {
    return <Empty>This page is for admins.</Empty>;
  }
  return (
    <>
      <h1 className="pt-8 pb-3 text-3xl">Admin</h1>
      <Tabs<Tab>
        label="Admin"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "reports", label: "Return reports", count: open },
          { id: "loans", label: "Loans" },
          { id: "people", label: "People" },
          { id: "reviews", label: "Reviews" },
          { id: "problems", label: "Failed automations" },
        ]}
      />
      <div role="tabpanel" className="pt-6">
        {tab === "reports" && <Reports />}
        {tab === "loans" && <Loans />}
        {tab === "people" && <People />}
        {tab === "reviews" && <Reviews />}
        {tab === "problems" && <Problems />}
      </div>
    </>
  );
}

export default function AdminPage() {
  return (
    <SignedIn>
      <Admin />
    </SignedIn>
  );
}
