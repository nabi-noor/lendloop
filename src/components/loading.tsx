import type { ReactNode } from "react";

function Skeleton({ children }: { children: ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

export const toolGrid =
  "grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4";

export function GridSkeleton() {
  return (
    <Skeleton>
      <div className={toolGrid}>
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="animate-pulse"
            style={{ animationDelay: `${index * 90}ms` }}
          >
            <div className="aspect-[6/5] rounded-2xl bg-well" />
            <div className="mt-3 h-5 w-3/4 rounded bg-well" />
            <div className="mt-2 h-4 w-1/2 rounded bg-well" />
          </div>
        ))}
      </div>
    </Skeleton>
  );
}

export function ToolPageSkeleton() {
  return (
    <Skeleton>
      <div className="grid gap-10 pt-6 lg:grid-cols-[1fr_24rem]">
        <div>
          <div className="skeleton aspect-[4/3] rounded-2xl" />
          <div className="skeleton mt-6 h-8 w-1/2" />
          <div className="skeleton mt-3 h-5 w-3/4" />
        </div>
        <div className="skeleton h-96 rounded-2xl" />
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
