"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { type ReturnCondition, returnConditions } from "@/lib/format";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ConditionChoice } from "./condition-choice";
import { PhotoPicker, usePhotos } from "./photo-picker";
import { toast } from "./toast";
import {
  BusyLabel,
  buttonClass,
  Dialog,
  ErrorNote,
  Field,
  FieldError,
  useAction,
} from "./ui";

const NOTES_MAX = 1000;
const options = Object.entries(returnConditions).map(([id, option]) => ({
  id: id as ReturnCondition,
  ...option,
}));

export function ReportDialog({
  loanId,
  toolName,
  borrowerName,
  onClose,
  onSent,
}: {
  loanId: Id<"loans">;
  toolName: string;
  borrowerName: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const submit = useMutation(api.reports.submit);
  const { busy, error, run } = useAction();
  const photos = usePhotos();
  const [condition, setCondition] = useState<ReturnCondition | null>(null);
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);

  const problem = condition === "damaged" || condition === "incomplete";
  const extra = notes.trim().length - NOTES_MAX;
  const notesError =
    extra > 0
      ? `Too long by ${extra} character${extra === 1 ? "" : "s"}.`
      : tried && problem && !notes.trim()
        ? "Describe what's damaged or missing."
        : undefined;

  return (
    <Dialog title={`How did the ${toolName} come back?`} onClose={onClose}>
      <p className="mt-1 text-muted">
        {borrowerName} and the admins will see this report. It can&apos;t be
        changed later.
      </p>
      <form
        noValidate
        className="mt-4 space-y-5"
        onSubmit={async (event) => {
          event.preventDefault();
          setTried(true);
          if (!condition || photos.uploading) return;
          if (extra > 0 || (problem && !notes.trim())) return;
          const sent = await run(() =>
            submit({ loanId, condition, notes, photos: photos.ids }),
          );
          if (!sent) return;
          toast(problem ? "Report sent to the admins" : "Return report saved");
          onSent();
        }}
      >
        <div>
          <ConditionChoice
            legend="Condition"
            options={options}
            value={condition}
            onChange={setCondition}
          />
          <FieldError>
            {tried && !condition ? "Choose the condition." : undefined}
          </FieldError>
        </div>
        <Field
          label="What happened?"
          hint={problem ? "" : "(optional)"}
          error={notesError}
        >
          {(props) => (
            <textarea
              {...props}
              rows={3}
              placeholder="The grip is cracked on the left side"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </Field>
        <PhotoPicker
          photos={photos}
          label="Photos"
          hint={problem ? "They help an admin decide" : "(optional)"}
        />
        {tried && photos.uploading && (
          <FieldError>Wait for the photos to finish uploading.</FieldError>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={onClose}
          >
            Do it later
          </button>
          <button className={buttonClass()} disabled={busy}>
            <BusyLabel busy={busy}>Send report</BusyLabel>
          </button>
        </div>
      </form>
    </Dialog>
  );
}
