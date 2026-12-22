"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useState } from "react";
import {
  categories,
  type Category,
  type Condition,
  conditionDetails,
  conditions,
  localToday,
} from "@/lib/format";
import { api } from "../../convex/_generated/api";
import { AnimatePresence, motion } from "motion/react";
import { CardsSkeleton } from "./loading";
import { toast } from "./toast";
import { ConditionChoice } from "./condition-choice";
import { PhotoPicker, usePhotos } from "./photo-picker";
import { RatingLabel } from "./stars";
import { ToolPicture } from "./tool-picture";
import {
  ActionButton,
  BusyLabel,
  Badge,
  buttonClass,
  Dialog,
  Empty,
  ErrorNote,
  Field,
  FieldError,
  useAction,
} from "./ui";

type Listing = FunctionReturnType<typeof api.tools.mine>[number];

const NAME = { min: 2, max: 80 };
const DESCRIPTION_MAX = 500;
const NOTES_MAX = 300;

const conditionOptions = Object.entries(conditions).map(([id, label]) => ({
  id: id as Condition,
  label,
  detail: conditionDetails[id as Condition],
}));

type Draft = {
  name: string;
  category: Category | "";
  condition: Condition;
  conditionNotes: string;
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
  const limits = {
    conditionNotes: NOTES_MAX,
    description: DESCRIPTION_MAX,
  } as const;
  for (const key of ["conditionNotes", "description"] as const) {
    const extra = draft[key].trim().length - limits[key];
    if (extra > 0) {
      errors[key] = `Too long by ${extra} character${extra === 1 ? "" : "s"}.`;
    }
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
    conditionNotes: tool?.conditionNotes ?? "",
    description: tool?.description ?? "",
  });
  const photos = usePhotos(tool?.photos);
  const [waiting, setWaiting] = useState(false);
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
          setWaiting(photos.uploading);
          if (photos.uploading) return;
          const input = {
            ...draft,
            category: draft.category,
            photos: photos.ids,
          };
          const saved = await run(() =>
            tool ? update({ toolId: tool._id, ...input }) : create(input),
          );
          if (!saved) return;
          onClose();
          toast(tool ? "Changes saved" : `${draft.name.trim()} is listed`);
        }}
      >
        <PhotoPicker
          photos={photos}
          label="Photos"
          hint="Up to 5. Show any wear."
        />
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
        <ConditionChoice
          legend="Condition"
          options={conditionOptions}
          value={draft.condition}
          onChange={(condition) => change({ condition })}
        />
        <Field
          label="Scratches, quirks or missing parts"
          hint="(optional)"
          error={errors.conditionNotes}
        >
          {(props) => (
            <textarea
              {...props}
              name="conditionNotes"
              rows={2}
              placeholder="One battery runs down quickly"
              value={draft.conditionNotes}
              onChange={(event) =>
                change({ conditionNotes: event.target.value })
              }
            />
          )}
        </Field>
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
        <FieldError>
          {waiting && photos.uploading
            ? "Wait for the photos to finish uploading."
            : undefined}
        </FieldError>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={onClose}
          >
            Cancel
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

  if (tools === undefined) return <CardsSkeleton />;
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
        <Empty>
          You haven&apos;t listed anything yet. That ladder in the garage
          counts.
        </Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          <AnimatePresence initial={false}>
            {tools.map((tool) => (
              <motion.li
                key={tool._id}
                layout="position"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                className="panel flex gap-4 p-4"
              >
                <ToolPicture
                  name={tool.name}
                  category={tool.category}
                  photo={tool.photos[0]?.url}
                  className="size-28 shrink-0 rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg leading-snug wrap-break-word">
                    <Link
                      href={`/tools/${tool._id}`}
                      className="hover:underline"
                    >
                      {tool.name}
                    </Link>
                  </h2>
                  <p className="text-muted">
                    {conditions[tool.condition]} condition
                  </p>
                  <p className="flex flex-wrap items-center gap-x-3">
                    <RatingLabel rating={tool.rating} />
                    {tool.onLoan ? (
                      <Badge tone="amber">On loan</Badge>
                    ) : (
                      tool.hasApprovedLoan && <Badge tone="green">Booked</Badge>
                    )}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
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
                      done={`${tool.name} was removed`}
                      action={() => remove({ toolId: tool._id })}
                    >
                      Remove
                    </ActionButton>
                  </div>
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
