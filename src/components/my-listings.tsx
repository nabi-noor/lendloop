"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import {
  categories,
  type Category,
  type Condition,
  conditions,
  localToday,
} from "@/lib/format";
import { api } from "../../convex/_generated/api";
import { AnimatePresence, motion } from "motion/react";
import { RowsSkeleton } from "./loading";
import { toast } from "./toast";
import { ToolShape } from "./tool-shape";
import {
  ActionButton,
  BusyLabel,
  Badge,
  buttonClass,
  Dialog,
  Empty,
  ErrorNote,
  Field,
  useAction,
} from "./ui";

type Listing = FunctionReturnType<typeof api.tools.mine>[number];

const NAME = { min: 2, max: 80 };
const DESCRIPTION_MAX = 500;

type Draft = {
  name: string;
  category: Category | "";
  condition: Condition;
  description: string;
};
type Errors = Partial<Record<keyof Draft, string>>;

/** Same rules as convex/tools.ts, which has the final say. */
function check(draft: Draft): Errors {
  const errors: Errors = {};
  const name = draft.name.trim();
  if (!name) errors.name = "Enter the tool's name.";
  else if (name.length < NAME.min) errors.name = "Use at least 2 characters.";
  else if (name.length > NAME.max) {
    errors.name = `Keep it to ${NAME.max} characters. This is ${name.length}.`;
  }
  if (!draft.category) errors.category = "Choose a category.";
  const extra = draft.description.trim().length - DESCRIPTION_MAX;
  if (extra > 0) {
    errors.description = `Too long by ${extra} character${extra === 1 ? "" : "s"}.`;
  }
  return errors;
}

function ToolDialog({
  tool,
  onClose,
}: {
  tool?: Listing;
  onClose: () => void;
}) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const { busy, error, run } = useAction();
  const [draft, setDraft] = useState<Draft>({
    name: tool?.name ?? "",
    category: tool?.category ?? "",
    condition: tool?.condition ?? "good",
    description: tool?.description ?? "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const change = (part: Partial<Draft>) => {
    setDraft({ ...draft, ...part });
    // The message goes away as soon as the field is being corrected.
    const fixed = Object.keys(part).map((key) => [key, undefined]);
    setErrors({ ...errors, ...Object.fromEntries(fixed) });
  };

  return (
    <Dialog
      title={tool ? `Edit ${tool.name}` : "List a tool"}
      onClose={onClose}
    >
      <form
        noValidate
        className="mt-4 space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const found = check(draft);
          setErrors(found);
          const firstError = (Object.keys(draft) as (keyof Draft)[]).find(
            (key) => found[key],
          );
          if (firstError || !draft.category) {
            (form.elements.namedItem(firstError ?? "") as HTMLElement)?.focus();
            return;
          }
          const input = { ...draft, category: draft.category };
          const saved = await run(() =>
            tool ? update({ toolId: tool._id, ...input }) : create(input),
          );
          if (!saved) return;
          onClose();
          toast(tool ? "Changes saved" : `${draft.name.trim()} is on the wall`);
        }}
      >
        <Field label="Name" error={errors.name}>
          {(props) => (
            <input
              {...props}
              name="name"
              autoComplete="off"
              value={draft.name}
              onChange={(event) => change({ name: event.target.value })}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category" error={errors.category}>
            {(props) => (
              <select
                {...props}
                name="category"
                value={draft.category}
                onChange={(event) =>
                  change({ category: event.target.value as Category })
                }
              >
                <option value="" disabled>
                  Choose one
                </option>
                {Object.entries(categories).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Condition" error={errors.condition}>
            {(props) => (
              <select
                {...props}
                name="condition"
                value={draft.condition}
                onChange={(event) =>
                  change({ condition: event.target.value as Condition })
                }
              >
                {Object.entries(conditions).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Field label="Description" hint="(optional)" error={errors.description}>
          {(props) => (
            <textarea
              {...props}
              name="description"
              rows={3}
              value={draft.description}
              onChange={(event) => change({ description: event.target.value })}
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
            Close
          </button>
          <button className={buttonClass()} disabled={busy}>
            <BusyLabel busy={busy}>
              {tool ? "Save changes" : "List tool"}
            </BusyLabel>
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function MyListings() {
  const tools = useQuery(api.tools.mine, { today: localToday() });
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<Listing | "new" | null>(null);

  if (tools === undefined) return <RowsSkeleton />;
  return (
    <>
      <button
        type="button"
        className={`mb-5 ${buttonClass()}`}
        onClick={() => setEditing("new")}
      >
        List a tool
      </button>
      {tools.length === 0 ? (
        <Empty>You haven&apos;t listed anything yet.</Empty>
      ) : (
        <ul className="panel divide-y divide-line overflow-hidden">
          <AnimatePresence initial={false}>
            {tools.map((tool) => (
              <motion.li
                key={tool._id}
                layout="position"
                initial={{ opacity: 0, x: -24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 40 }}
                className="tool flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <ToolShape
                  name={tool.name}
                  category={tool.category}
                  out={tool.onLoan}
                  className="size-14"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-2xl">
                    {tool.name}{" "}
                    {tool.onLoan ? (
                      <Badge tone="amber" className="ml-1 font-sans">
                        On loan
                      </Badge>
                    ) : (
                      tool.hasApprovedLoan && (
                        <Badge tone="green" className="ml-1 font-sans">
                          Booked
                        </Badge>
                      )
                    )}
                  </h2>
                  <p className="text-muted">
                    {categories[tool.category]},{" "}
                    {conditions[tool.condition].toLowerCase()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={buttonClass("secondary")}
                    onClick={() => setEditing(tool)}
                  >
                    Edit
                  </button>
                  <ActionButton
                    variant="danger"
                    confirm={`Remove ${tool.name}? Waiting requests will be declined.`}
                    done={`${tool.name} is off the wall`}
                    action={() => remove({ toolId: tool._id })}
                  >
                    Remove
                  </ActionButton>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {editing && (
        <ToolDialog
          tool={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
