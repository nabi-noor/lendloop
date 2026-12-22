"use client";

import { useQuery } from "convex/react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BrowseTools } from "@/components/browse-tools";
import { LoanList } from "@/components/loan-list";
import { MyListings } from "@/components/my-listings";
import { SignedIn } from "@/components/signed-in";
import { RatingLabel } from "@/components/stars";
import { Tabs } from "@/components/ui";
import { api } from "../../../convex/_generated/api";

const titles = {
  browse: "Tools near you",
  listings: "My tools",
  borrowing: "Borrowing",
  lending: "Lending",
};
type Tab = keyof typeof titles;

function Dashboard() {
  // In the address, so links and the back button land on the right tab.
  const asked = useSearchParams().get("tab");
  const tab: Tab = asked && asked in titles ? (asked as Tab) : "browse";
  const me = useQuery(api.users.me);
  const incoming = useQuery(api.loans.incoming);
  const requests = useQuery(api.loans.myRequests);
  const waiting = incoming?.filter(
    (loan) => loan.status === "requested",
  ).length;
  const rating =
    tab === "borrowing"
      ? me?.borrowerRating
      : tab === "lending"
        ? me?.lenderRating
        : null;

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 pt-8 pb-3">
        <h1 className="text-3xl">{titles[tab]}</h1>
        {rating && (
          <p>
            <span className="text-muted">Your rating: </span>
            <RatingLabel rating={rating} />
          </p>
        )}
      </div>
      <Tabs<Tab>
        label="Dashboard"
        active={tab}
        onChange={(id) =>
          window.history.pushState(null, "", `/dashboard?tab=${id}`)
        }
        tabs={[
          { id: "browse", label: "Browse" },
          { id: "listings", label: "My tools" },
          { id: "borrowing", label: "Borrowing" },
          { id: "lending", label: "Lending", count: waiting },
        ]}
      />
      <div role="tabpanel" className="pt-6">
        {tab === "browse" && <BrowseTools />}
        {tab === "listings" && <MyListings />}
        {tab === "borrowing" && <LoanList side="borrower" loans={requests} />}
        {tab === "lending" && <LoanList side="owner" loans={incoming} />}
      </div>
    </>
  );
}

export default function DashboardPage() {
  return (
    <SignedIn>
      <Suspense>
        <Dashboard />
      </Suspense>
    </SignedIn>
  );
}
