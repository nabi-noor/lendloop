"use client";

import { AnimatePresence, motion } from "motion/react";
import { useSyncExternalStore } from "react";

type Toast = { id: number; message: string };

const none: Toast[] = [];
let toasts: Toast[] = none;
let nextId = 0;
const listeners = new Set<() => void>();

function set(next: Toast[]) {
  toasts = next;
  listeners.forEach((listener) => listener());
}

/** Confirms something that worked. Errors stay next to the button instead. */
export function toast(message: string) {
  const id = nextId++;
  set([...toasts.slice(-2), { id, message }]);
  setTimeout(() => set(toasts.filter((item) => item.id !== id)), 4000);
}

export function Toaster() {
  const items = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => toasts,
    () => none,
  );
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-5 z-10 flex flex-col items-center gap-2"
    >
      <AnimatePresence>
        {items.map((item) => (
          <motion.p
            key={item.id}
            layout
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="rounded-full bg-ink px-5 py-2.5 font-semibold text-white"
          >
            {item.message}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  );
}
