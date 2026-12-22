"use client";

import { useState } from "react";
import { dateRange, localToday } from "@/lib/format";
import { addDays } from "../../convex/lib/dates";

export type Range = { startDate: string; endDate: string };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKS = 5;

/** Five weeks with booked days crossed out. First click starts, second ends. */
export function DatePicker({
  booked,
  value,
  onChange,
}: {
  booked: Range[];
  value: Range | null;
  onChange: (range: Range) => void;
}) {
  const today = localToday();
  const [page, setPage] = useState(0);
  const [choosingEnd, setChoosingEnd] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);

  const sunday = addDays(today, -new Date(today).getUTCDay());
  const first = addDays(sunday, page * WEEKS * 7);
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(first, i));
  const isBooked = (day: string) =>
    booked.some((loan) => loan.startDate <= day && day <= loan.endDate);
  const crossesBooking = (start: string, end: string) =>
    booked.some((loan) => loan.startDate <= end && start <= loan.endDate);

  const extending =
    choosingEnd && value && hovered && hovered > value.startDate
      ? !crossesBooking(value.startDate, hovered)
      : false;
  const shownEnd = extending ? hovered! : value?.endDate;

  function pick(day: string) {
    if (
      choosingEnd &&
      value &&
      day >= value.startDate &&
      !crossesBooking(value.startDate, day)
    ) {
      onChange({ startDate: value.startDate, endDate: day });
      setChoosingEnd(false);
    } else {
      onChange({ startDate: day, endDate: day });
      setChoosingEnd(true);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="font-semibold">
          {dateRange(first, addDays(first, WEEKS * 7 - 1))}
        </p>
        <div className="flex gap-1">
          {[
            { label: "Earlier dates", step: -1, sign: "←", off: page === 0 },
            { label: "Later dates", step: 1, sign: "→", off: page === 4 },
          ].map(({ label, step, sign, off }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              disabled={off}
              onClick={() => setPage(page + step)}
              className="size-10 rounded-lg text-lg hover:bg-line/60 disabled:opacity-40"
            >
              {sign}
            </button>
          ))}
        </div>
      </div>
      <div
        className="mt-2 grid grid-cols-7 gap-1 text-center"
        onMouseLeave={() => setHovered(null)}
      >
        {WEEKDAYS.map((day) => (
          <span key={day} className="text-sm text-muted">
            {day}
          </span>
        ))}
        {days.map((day) => {
          const taken = isBooked(day);
          const past = day < today;
          const chosen =
            value && shownEnd && value.startDate <= day && day <= shownEnd;
          return (
            <button
              key={day}
              type="button"
              disabled={past || taken}
              aria-pressed={Boolean(chosen)}
              aria-label={`${dateRange(day, day)}${taken ? ", booked" : ""}`}
              onClick={() => pick(day)}
              onMouseEnter={() => setHovered(day)}
              onFocus={() => setHovered(day)}
              className={`h-10 rounded-md font-medium transition-colors ${
                chosen
                  ? "bg-tool text-tool-ink"
                  : taken
                    ? "bg-well text-muted line-through decoration-late decoration-2"
                    : past
                      ? "text-line"
                      : "bg-line/30 hover:bg-line"
              }`}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-3 text-muted">
        {!value
          ? "Choose your first day."
          : choosingEnd
            ? `From ${dateRange(value.startDate, value.startDate)}. Choose the last day, or send for one day.`
            : dateRange(value.startDate, value.endDate)}
      </p>
    </div>
  );
}
