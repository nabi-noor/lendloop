"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { availability } from "@/components/browse-tools";
import { DatePicker, type Range } from "@/components/date-picker";
import { ToolPageSkeleton } from "@/components/loading";
import { SignedIn } from "@/components/signed-in";
import { RatingLabel, ReviewList } from "@/components/stars";
import { toast } from "@/components/toast";
import { Photo, ToolPicture } from "@/components/tool-picture";
import {
  ActionButton,
  Badge,
  BusyLabel,
  buttonClass,
  ErrorNote,
  FieldError,
  useAction,
} from "@/components/ui";
import {
  categories,
  conditionDetails,
  conditions,
  dateRange,
  localToday,
} from "@/lib/format";
import { api } from "../../../../convex/_generated/api";

type Tool = NonNullable<FunctionReturnType<typeof api.tools.get>>;

function Gallery({ tool }: { tool: Tool }) {
  const [chosen, setChosen] = useState(0);
  const photo = tool.photos[chosen] ?? tool.photos[0];
  return (
    <div>
      <motion.div
        key={photo?.id ?? "drawing"}
        initial={{ opacity: 0.4 }}
        animate={{ opacity: 1 }}
      >
        <ToolPicture
          name={tool.name}
          category={tool.category}
          photo={photo?.url}
          className="aspect-[4/3] rounded-2xl"
        />
      </motion.div>
      {tool.photos.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {tool.photos.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Show photo ${index + 1}`}
              aria-pressed={item.id === photo?.id}
              onClick={() => setChosen(index)}
              className="size-16 overflow-hidden rounded-lg ring-brand ring-offset-2 aria-pressed:ring-2"
            >
              <Photo src={item.url} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Booking({ tool }: { tool: Tool }) {
  const request = useMutation(api.loans.request);
  const { busy, error, run, clear } = useAction();
  const [range, setRange] = useState<Range | null>(null);
  const [missing, setMissing] = useState(false);
  const [sent, setSent] = useState<Range | null>(null);
  const today = localToday();
  const status = availability(tool, today);
  // An overdue tool is still out, whatever its end date says.
  const booked = tool.booked.map((loan) =>
    loan.endDate < today ? { ...loan, endDate: today } : loan,
  );

  if (sent) {
    return (
      <motion.div
        role="status"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h2 className="text-xl">Request sent</h2>
        <p className="mt-2 text-muted">
          {tool.ownerName} has been asked for{" "}
          {dateRange(sent.startDate, sent.endDate)}. You&apos;ll get an email
          with the answer.
        </p>
        <Link
          href="/dashboard?tab=borrowing"
          className={`mt-5 w-full ${buttonClass("secondary")}`}
        >
          See your requests
        </Link>
      </motion.div>
    );
  }
  return (
    <>
      <h2 className="text-xl">When do you need it?</h2>
      <p className={`mb-4 font-semibold ${status.tone}`}>{status.label}</p>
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
      {error && <ErrorNote>{error}</ErrorNote>}
      <button
        type="button"
        className={`mt-5 w-full ${buttonClass()}`}
        disabled={busy}
        onClick={async () => {
          if (!range) {
            setMissing(true);
            return;
          }
          if (await run(() => request({ toolId: tool._id, ...range }))) {
            setSent(range);
            toast(`Request sent to ${tool.ownerName}`);
          }
        }}
      >
        <BusyLabel busy={busy}>Ask {tool.ownerName}</BusyLabel>
      </button>
    </>
  );
}

function Reviews({ tool }: { tool: Tool }) {
  const reviews = useQuery(api.reviews.forTool, { toolId: tool._id });
  return (
    <section className="border-t border-line pt-6">
      <h2 className="text-xl">What borrowers said</h2>
      {reviews === undefined ? (
        <div className="skeleton mt-4 h-20" />
      ) : reviews.length === 0 ? (
        <p className="mt-2 text-muted">
          No one has rated this yet. Borrowers can once they&apos;ve returned
          it.
        </p>
      ) : (
        <ReviewList reviews={reviews} />
      )}
    </section>
  );
}

function ToolView({ toolId }: { toolId: string }) {
  const router = useRouter();
  const tool = useQuery(api.tools.get, { toolId, today: localToday() });
  const me = useQuery(api.users.me);
  const remove = useMutation(api.tools.remove);

  if (tool === undefined) return <ToolPageSkeleton />;
  if (tool === null) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-3xl">This tool isn&apos;t listed anymore</h1>
        <p className="mt-2 mb-6 text-muted">Its owner may have removed it.</p>
        <Link href="/dashboard" className={buttonClass()}>
          Browse tools
        </Link>
      </div>
    );
  }
  return (
    <>
      <Link
        href="/dashboard"
        className="inline-block py-5 font-semibold text-brand hover:underline"
      >
        All tools
      </Link>
      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <Gallery tool={tool} />
          <div>
            <h1 className="text-3xl">{tool.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-4">
              <RatingLabel rating={tool.rating} />
              <span className="text-muted">{categories[tool.category]}</span>
            </p>
            {tool.description && (
              <p className="mt-4 max-w-prose text-lg wrap-break-word">
                {tool.description}
              </p>
            )}
          </div>
          <section className="rounded-2xl bg-well p-5">
            <h2 className="text-lg">
              Condition: {conditions[tool.condition].toLowerCase()}
            </h2>
            <p className="text-muted">{conditionDetails[tool.condition]}.</p>
            {tool.conditionNotes && (
              <p className="mt-3 max-w-prose wrap-break-word">
                <span className="font-semibold">Good to know: </span>
                {tool.conditionNotes}
              </p>
            )}
          </section>
          <section className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="grid size-12 shrink-0 place-items-center rounded-full bg-brand text-lg font-semibold text-white"
            >
              {tool.ownerName[0]}
            </span>
            <div>
              <h2 className="text-lg">
                {tool.isMine ? "Listed by you" : `Lent by ${tool.ownerName}`}{" "}
                {tool.trustedLender && (
                  <Badge tone="green" className="ml-1 tracking-normal">
                    Trusted Lender
                  </Badge>
                )}
              </h2>
              <p>
                <RatingLabel
                  rating={tool.ownerRating}
                  none="New lender, no ratings yet"
                />{" "}
                {tool.ownerRating && (
                  <span className="text-muted">across all their tools</span>
                )}
              </p>
            </div>
          </section>
          <div className="hidden lg:block">
            <Reviews tool={tool} />
          </div>
        </div>
        <aside className="lg:sticky lg:top-22">
          <div className="panel p-5">
            {tool.isMine ? (
              <>
                <h2 className="text-xl">This one is yours</h2>
                <p className="mt-1 mb-5 text-muted">
                  Edit its photos and condition from My tools.
                </p>
                <Link
                  href="/dashboard?tab=listings"
                  className={`w-full ${buttonClass("secondary")}`}
                >
                  Go to My tools
                </Link>
              </>
            ) : (
              <Booking tool={tool} />
            )}
          </div>
          {me?.role === "admin" && !tool.isMine && (
            <div className="mt-4">
              <ActionButton
                variant="danger"
                confirm={`Remove ${tool.name} for everyone?`}
                done={`${tool.name} was removed`}
                onDone={() => router.push("/dashboard")}
                action={() => remove({ toolId: tool._id })}
              >
                Remove listing
              </ActionButton>
            </div>
          )}
        </aside>
        <div className="lg:hidden">
          <Reviews tool={tool} />
        </div>
      </div>
    </>
  );
}

export default function ToolPage({ params }: PageProps<"/tools/[toolId]">) {
  const { toolId } = use(params);
  return (
    <SignedIn>
      <ToolView toolId={toolId} />
    </SignedIn>
  );
}
