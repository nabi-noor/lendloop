import type { ReactNode } from "react";

function Skeleton({ children }: { children: ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

export const wallGrid =
  "grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4";

export function WallSkeleton() {
  return (
    <Skeleton>
      <div className={wallGrid}>
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="flex animate-pulse flex-col items-center"
            style={{ animationDelay: `${index * 90}ms` }}
          >
            <div className="size-28 rounded-xl border-2 border-dashed border-line" />
            <div className="mt-4 h-5 w-28 rounded bg-line/70" />
            <div className="mt-2 h-4 w-16 rounded bg-line/50" />
            <div className="mt-3 h-10 w-24 rounded-lg bg-line/40" />
          </div>
        ))}
      </div>
    </Skeleton>
  );
}

export function CardsSkeleton() {
  return (
    <Skeleton>
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="panel p-5">
            <div className="skeleton h-6 w-40" />
            <div className="skeleton mt-3 h-4 w-56" />
            <div className="skeleton mt-6 h-10 w-28" />
          </div>
        ))}
      </div>
    </Skeleton>
  );
}

export function RowsSkeleton() {
  return (
    <Skeleton>
      <div className="panel divide-y divide-line">
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className="flex justify-between gap-6 px-5 py-4">
            <div className="skeleton h-5 w-2/5" />
            <div className="skeleton h-5 w-1/4" />
          </div>
        ))}
      </div>
    </Skeleton>
  );
}
