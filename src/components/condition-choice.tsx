"use client";

import { useId } from "react";

/** Conditions as cards, since what each one means matters more than its name. */
export function ConditionChoice<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { id: T; label: string; detail: string }[];
  value: T | null;
  onChange: (id: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="font-medium">{legend}</legend>
      <div
        className={`mt-1.5 grid gap-2 ${options.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
      >
        {options.map((option) => (
          <label
            key={option.id}
            className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line-strong px-3 py-2.5 transition-colors hover:bg-well has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-brand"
          >
            <input
              type="radio"
              name={name}
              checked={value === option.id}
              onChange={() => onChange(option.id)}
              className="mt-0.5 size-4 shrink-0 accent-brand outline-none"
            />
            <span className="leading-tight">
              <span className="block font-semibold">{option.label}</span>
              <span className="text-sm text-muted">{option.detail}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
