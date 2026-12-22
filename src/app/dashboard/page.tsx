"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { BrowseTools } from "@/components/browse-tools";
import { LoanList } from "@/components/loan-list";
import { MyListings } from "@/components/my-listings";
import { SignedIn } from "@/components/signed-in";
import { Tabs } from "@/components/ui";
import { api } from "../../../convex/_generated/api";

type Tab = "browse" | "listings" | "requests" | "incoming";

function Dashboard() {
  const [tab, setTab] = useState<Tab>("browse");
  const incoming = useQuery(api.loans.incoming);
  const requests = useQuery(api.loans.myRequests);
  const waiting = incoming?.filter(
    (loan) => loan.status === "requested",
  ).length;

  return (
    <>
      <h1 className="pt-4 pb-4 font-display text-5xl">The tool wall</h1>
      <Tabs<Tab>
        label="Dashboard"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "browse", label: "On the wall" },
          { id: "listings", label: "My listings" },
          { id: "requests", label: "My requests" },
          { id: "incoming", label: "Incoming requests", count: waiting },
        ]}
      />
      <div role="tabpanel" className="pt-8">
        {tab === "browse" && <BrowseTools />}
        {tab === "listings" && <MyListings />}
        {tab === "requests" && <LoanList side="borrower" loans={requests} />}
        {tab === "incoming" && <LoanList side="owner" loans={incoming} />}
      </div>
    </>
  );
}

export default function DashboardPage() {
  return (
    <SignedIn>
      <Dashboard />
    </SignedIn>
  );
}
