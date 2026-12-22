"use client";

import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { type ReactNode, useState } from "react";
import { RowsSkeleton } from "@/components/loading";
import { SignedIn } from "@/components/signed-in";
import { ActionButton, Badge, buttonClass, Empty, Tabs } from "@/components/ui";
import { dateRange, loanStatus, timeAgo } from "@/lib/format";
import { api } from "../../../convex/_generated/api";

type Tab = "loans" | "people" | "problems";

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
      {status === "CanLoadMore" && (
        <button
          type="button"
          className={`mt-4 ${buttonClass("secondary")}`}
          onClick={() => loadMore(25)}
        >
          Show more
        </button>
      )}
    </>
  );
}

function People() {
  const users = useQuery(api.users.list);
  const setTrusted = useMutation(api.users.setTrustedLender);
  if (!users) return <RowsSkeleton />;
  return (
    <Table head={["Name", "Email", "Role", "Trusted Lender"]}>
      {users.map((user) => (
        <tr key={user._id}>
          <td className="font-semibold">{user.name}</td>
          <td>{user.email}</td>
          <td>{user.role === "admin" ? "Admin" : "User"}</td>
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
  const [tab, setTab] = useState<Tab>("loans");
  const me = useQuery(api.users.me);
  if (!me) return <RowsSkeleton />;
  // Only for a friendlier page. Convex refuses these queries to non-admins.
  if (me.role !== "admin") {
    return <Empty>This page is for admins.</Empty>;
  }
  return (
    <>
      <h1 className="pt-4 pb-4 font-display text-5xl">Admin</h1>
      <Tabs<Tab>
        label="Admin"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "loans", label: "All loans" },
          { id: "people", label: "People" },
          { id: "problems", label: "Failed automations" },
        ]}
      />
      <div role="tabpanel" className="pt-6">
        {tab === "loans" && <Loans />}
        {tab === "people" && <People />}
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
