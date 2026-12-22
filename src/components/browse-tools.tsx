"use client";

import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { categories, type Category, dateRange, localToday } from "@/lib/format";
import { api } from "../../convex/_generated/api";
import { GridSkeleton, toolGrid } from "./loading";
import { RatingLabel } from "./stars";
import { ToolPicture } from "./tool-picture";
import { Empty } from "./ui";

type Tool = FunctionReturnType<typeof api.tools.browse>[number];

export function availability(
  tool: Pick<Tool, "availability" | "booked">,
  today: string,
) {
  const current = tool.booked.find((loan) => loan.startDate <= today);
  if (tool.availability === "available" || !current) {
    return { free: true, label: "Free today", tone: "text-brand" };
  }
  const end = dateRange(current.endDate, current.endDate);
  return tool.availability === "overdue"
    ? { free: false, label: `Overdue since ${end}`, tone: "text-late-ink" }
    : { free: false, label: `Out until ${end}`, tone: "text-wait-ink" };
}

const chip = (active: boolean) =>
  `min-h-10 rounded-full border px-4 font-medium transition-colors ${
    active
      ? "border-brand bg-brand text-white"
      : "border-line-strong bg-paper text-ink hover:border-ink"
  }`;

export function BrowseTools() {
  const today = localToday();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [freeOnly, setFreeOnly] = useState(false);
  const all = useQuery(api.tools.browse, { today });

  if (all === undefined) return <GridSkeleton />;
  if (all.length === 0) {
    return <Empty>No tools yet. Open My tools to list the first one.</Empty>;
  }
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const tools = all.filter((tool) => {
    const text =
      `${tool.name} ${tool.description} ${tool.ownerName} ${categories[tool.category]}`.toLowerCase();
    return (
      (!category || tool.category === category) &&
      (!freeOnly || tool.availability === "available") &&
      words.every((word) => text.includes(word))
    );
  });
  const present = Object.entries(categories).filter(([id]) =>
    all.some((tool) => tool.category === id),
  );

  return (
    <>
      <div className="mb-8 space-y-4">
        <input
          type="search"
          aria-label="Search tools"
          placeholder="Search for a drill, a tent, a neighbor"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="block h-12 w-full max-w-xl rounded-full border border-line-strong bg-paper px-5 text-base placeholder:text-muted"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={freeOnly}
            onClick={() => setFreeOnly(!freeOnly)}
            className={chip(freeOnly)}
          >
            Free today
          </button>
          <span aria-hidden="true" className="mx-1 w-px bg-line" />
          {[["", "All"], ...present].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={(category ?? "") === id}
              onClick={() => setCategory((id || null) as Category | null)}
              className={chip((category ?? "") === id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {tools.length === 0 && (
        <Empty>
          Nothing matches.{" "}
          <button
            type="button"
            className="font-semibold text-brand underline underline-offset-2"
            onClick={() => {
              setSearch("");
              setCategory(null);
              setFreeOnly(false);
            }}
          >
            Show all tools
          </button>
        </Empty>
      )}
      <ul className={toolGrid}>
        <AnimatePresence mode="popLayout">
          {tools.map((tool, index) => {
            const status = availability(tool, today);
            return (
              <motion.li
                key={tool._id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  transition: { delay: Math.min(index, 12) * 0.03 },
                }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
              >
                <Link
                  href={`/tools/${tool._id}`}
                  className="group block rounded-2xl"
                >
                  <ToolPicture
                    name={tool.name}
                    category={tool.category}
                    photo={tool.cover}
                    className="aspect-[6/5] rounded-2xl"
                  />
                  <h2 className="mt-3 text-lg leading-snug">{tool.name}</h2>
                  <p className="flex flex-wrap justify-between gap-x-3">
                    <span className="text-muted">
                      {tool.isMine ? "Yours" : tool.ownerName}
                    </span>
                    <RatingLabel rating={tool.rating} none="New" />
                  </p>
                  <p className={`font-semibold ${status.tone}`}>
                    {status.label}
                  </p>
                </Link>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </>
  );
}
