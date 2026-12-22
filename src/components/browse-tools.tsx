"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import {
  categories,
  type Category,
  conditions,
  dateRange,
  localToday,
} from "@/lib/format";
import { api } from "../../convex/_generated/api";
import { DatePicker, type Range } from "./date-picker";
import { wallGrid, WallSkeleton } from "./loading";
import { toast } from "./toast";
import { ToolShape } from "./tool-shape";
import {
  ActionButton,
  Badge,
  BusyLabel,
  buttonClass,
  Dialog,
  Empty,
  ErrorNote,
  FieldError,
  useAction,
} from "./ui";

type Tool = FunctionReturnType<typeof api.tools.browse>[number];

function status(tool: Tool, today: string) {
  if (tool.availability === "available") return null;
  const current = tool.booked.find((loan) => loan.startDate <= today);
  if (!current) return null;
  const end = dateRange(current.endDate, current.endDate);
  return tool.availability === "overdue"
    ? `Overdue since ${end}`
    : `Out until ${end}`;
}

function ToolDialog({
  tool,
  isAdmin,
  onClose,
}: {
  tool: Tool;
  isAdmin: boolean;
  onClose: () => void;
}) {
  const request = useMutation(api.loans.request);
  const remove = useMutation(api.tools.remove);
  const { busy, error, run, clear } = useAction();
  const [range, setRange] = useState<Range | null>(null);
  const [missing, setMissing] = useState(false);
  const today = localToday();
  // An overdue tool is still out, whatever its end date says.
  const booked = tool.booked.map((loan) =>
    loan.endDate < today ? { ...loan, endDate: today } : loan,
  );
  return (
    <Dialog title={tool.name} onClose={onClose}>
      <p className="text-muted">
        {categories[tool.category]}, {conditions[tool.condition].toLowerCase()}{" "}
        condition.{" "}
        {tool.isMine ? "Listed by you." : `Lent by ${tool.ownerName}.`}
      </p>
      {tool.trustedLender && (
        <Badge tone="green" className="mt-2">
          Trusted Lender
        </Badge>
      )}
      {tool.description && (
        <p className="mt-3 wrap-break-word">{tool.description}</p>
      )}
      <div className="mt-5">
        {!tool.isMine && (
          <>
            <DatePicker
              booked={booked}
              value={range}
              onChange={(next) => {
                setRange(next);
                setMissing(false);
                clear();
              }}
            />
            <FieldError>
              {missing ? "Pick at least one day first." : undefined}
            </FieldError>
          </>
        )}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {isAdmin && !tool.isMine && (
          <div className="mr-auto">
            <ActionButton
              variant="danger"
              confirm={`Remove ${tool.name} for everyone?`}
              done={`${tool.name} is off the wall`}
              action={() => remove({ toolId: tool._id })}
            >
              Remove
            </ActionButton>
          </div>
        )}
        <button
          type="button"
          className={buttonClass("secondary")}
          onClick={onClose}
        >
          Close
        </button>
        {!tool.isMine && (
          <button
            type="button"
            className={buttonClass()}
            disabled={busy}
            onClick={async () => {
              if (!range) {
                setMissing(true);
                return;
              }
              const sent = await run(() =>
                request({ toolId: tool._id, ...range }),
              );
              if (!sent) return;
              onClose();
              toast(`Request sent to ${tool.ownerName}`);
            }}
          >
            <BusyLabel busy={busy}>Send request</BusyLabel>
          </button>
        )}
      </div>
    </Dialog>
  );
}

export function BrowseTools() {
  const today = localToday();
  const [category, setCategory] = useState<Category | null>(null);
  const [chosenId, setChosenId] = useState<Tool["_id"] | null>(null);
  const me = useQuery(api.users.me);
  const all = useQuery(api.tools.browse, { today });

  if (all === undefined) return <WallSkeleton />;
  if (all.length === 0) {
    return <Empty>The wall is empty. List the first tool.</Empty>;
  }
  const present = Object.entries(categories).filter(([id]) =>
    all.some((tool) => tool.category === id),
  );
  const tools = all.filter((tool) => !category || tool.category === category);
  // Read from live data, so an open dialog shows new bookings right away.
  const chosen = all.find((tool) => tool._id === chosenId);

  return (
    <>
      <div
        role="group"
        aria-label="Category"
        className="mb-10 flex flex-wrap gap-2"
      >
        {[["", "All"], ...present].map(([id, label]) => {
          const active = (category ?? "") === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory((id || null) as Category | null)}
              className={buttonClass(active ? "primary" : "secondary")}
            >
              {label}
            </button>
          );
        })}
      </div>
      <ul className={wallGrid}>
        <AnimatePresence mode="popLayout">
          {tools.map((tool, index) => {
            const out = status(tool, today);
            return (
              <motion.li
                key={tool._id}
                layout
                initial={{ opacity: 0, y: -50, rotate: -7 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  rotate: 0,
                  transition: {
                    type: "spring",
                    bounce: 0.45,
                    delay: Math.min(index, 12) * 0.05,
                  },
                }}
                exit={{ opacity: 0, y: 30, transition: { duration: 0.2 } }}
                className="tool flex flex-col items-center text-center"
              >
                <ToolShape
                  name={tool.name}
                  category={tool.category}
                  out={out !== null}
                />
                <h2 className="mt-2 font-display text-2xl leading-tight">
                  {tool.name}
                </h2>
                <p
                  className={
                    tool.availability === "overdue"
                      ? "font-semibold text-late"
                      : "text-muted"
                  }
                >
                  {out ??
                    (tool.isMine
                      ? "Yours, available"
                      : `${tool.ownerName}'s, available`)}
                </p>
                <button
                  type="button"
                  className={`mt-3 ${buttonClass(out || tool.isMine ? "secondary" : "primary")}`}
                  onClick={() => setChosenId(tool._id)}
                  aria-label={`${tool.isMine ? "View" : "Borrow"} ${tool.name}`}
                >
                  {tool.isMine ? "View" : out ? "Pick later dates" : "Borrow"}
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {chosen && (
        <ToolDialog
          tool={chosen}
          isAdmin={me?.role === "admin"}
          onClose={() => setChosenId(null)}
        />
      )}
    </>
  );
}
