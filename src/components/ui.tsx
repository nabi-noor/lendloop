"use client";

import { ConvexError } from "convex/values";
import { AnimatePresence, motion } from "motion/react";
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { toast } from "./toast";

type Variant = "primary" | "secondary" | "danger";

const variants: Record<Variant, string> = {
  primary: "border border-tool bg-tool text-tool-ink hover:bg-tool-bright",
  secondary: "border border-line bg-panel text-ink hover:bg-line/60",
  danger:
    "border border-line bg-panel text-late hover:border-late hover:bg-late hover:text-late-ink",
};

export function buttonClass(variant: Variant = "primary") {
  return `inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 font-semibold transition active:scale-95 disabled:active:scale-100 ${variants[variant]}`;
}

function messageOf(error: unknown): string {
  // Only messages we wrote for people arrive as ConvexError.
  return error instanceof ConvexError
    ? String(error.data)
    : "Something went wrong. Please try again.";
}

/** Runs an action, blocks double clicks and keeps the error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      // Long enough to see that something happened, short enough not to annoy.
      await Promise.all([action(), new Promise((r) => setTimeout(r, 350))]);
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, clear: () => setError(null) };
}

/** Adds a spinner without hiding what the button does. */
export function BusyLabel({
  busy,
  children,
}: {
  busy: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <AnimatePresence initial={false}>
        {busy && (
          <motion.span
            aria-hidden="true"
            className="overflow-hidden"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 26, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
          >
            <span className="block size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
          </motion.span>
        )}
      </AnimatePresence>
      <span aria-busy={busy}>{children}</span>
    </>
  );
}

export function ActionButton({
  action,
  variant,
  confirm: question,
  done,
  children,
}: {
  action: () => Promise<unknown>;
  variant?: Variant;
  confirm?: string;
  /** Shown as a confirmation once it worked. */
  done?: string;
  children: ReactNode;
}) {
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  const start = async () => {
    const worked = await run(action);
    if (!worked) return;
    setAsking(false);
    if (done) toast(done);
  };
  return (
    <>
      <button
        type="button"
        className={buttonClass(variant)}
        disabled={busy}
        onClick={() => (question ? setAsking(true) : void start())}
      >
        <BusyLabel busy={busy}>{children}</BusyLabel>
      </button>
      {error && !question && <ErrorNote>{error}</ErrorNote>}
      {asking && (
        <Dialog title={question!} onClose={() => setAsking(false)}>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => setAsking(false)}
            >
              Keep it
            </button>
            <button
              type="button"
              className={buttonClass("danger")}
              disabled={busy}
              onClick={start}
            >
              <BusyLabel busy={busy}>{children}</BusyLabel>
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-label={title}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-panel p-6 text-ink"
    >
      <h2 className="font-display text-2xl">{title}</h2>
      {children}
    </dialog>
  );
}

/**
 * A labelled control with its error right below. The control gets its id and
 * error state from here, so screen readers announce the message with the field.
 */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (props: {
    id: string;
    className: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
        {hint && <span className="ml-1 font-normal text-muted">{hint}</span>}
      </label>
      {children({
        id,
        className: "field",
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? `${id}-error` : undefined,
      })}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

export function FieldError({
  id,
  children,
}: {
  id?: string;
  children?: string;
}) {
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.p
          id={id}
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto", x: [0, -6, 6, -3, 0] }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden pt-1 font-medium text-late"
        >
          {children}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="mt-3 w-full rounded-lg bg-late px-3 py-2 font-medium text-late-ink"
    >
      {children}
    </p>
  );
}

const tones = {
  green: "bg-ok text-ok-ink",
  amber: "bg-wait text-wait-ink",
  red: "bg-late text-late-ink",
  plain: "bg-well text-ink",
};

export type Tone = keyof typeof tones;

export function Badge({
  tone = "plain",
  className = "",
  ...props
}: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      {...props}
      className={`inline-block rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap ${tones[tone]} ${className}`}
    />
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="panel border-dashed px-6 py-12 text-center text-muted">
      {children}
    </p>
  );
}

/** Tabs with the arrow-key behavior screen reader and keyboard users expect. */
export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const id = useId();
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-1 overflow-x-auto border-b border-line"
      onKeyDown={(event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        const index = tabs.findIndex((tab) => tab.id === active);
        const next = (index + step + tabs.length) % tabs.length;
        onChange(tabs[next].id);
        (event.currentTarget.children[next] as HTMLElement).focus();
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === active}
          tabIndex={tab.id === active ? 0 : -1}
          onClick={() => onChange(tab.id)}
          className={`relative px-3 py-3 text-lg font-semibold whitespace-nowrap transition-colors -outline-offset-2 ${
            tab.id === active ? "text-tool" : "text-muted hover:text-ink"
          }`}
        >
          {tab.label}
          {tab.count ? (
            <motion.span
              key={tab.count}
              initial={{ scale: 1.6 }}
              animate={{ scale: 1 }}
              className="ml-2 inline-block rounded-md bg-tool px-1.5 text-sm text-tool-ink"
            >
              {tab.count}
            </motion.span>
          ) : null}
          {tab.id === active && (
            <motion.span
              layoutId={id}
              className="absolute inset-x-0 bottom-0 h-1 bg-tool"
            />
          )}
        </button>
      ))}
    </div>
  );
}
