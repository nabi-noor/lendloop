"use client";

import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import { motion } from "motion/react";
import Link from "next/link";
import { SignIn } from "@/components/auth-buttons";
import { wallGrid, WallSkeleton } from "@/components/loading";
import { ToolShape } from "@/components/tool-shape";
import { buttonClass, Empty } from "@/components/ui";
import { categories } from "@/lib/format";
import { api } from "../../convex/_generated/api";

export default function Home() {
  const tools = useQuery(api.tools.listPublic);
  return (
    <>
      <section className="pt-8 pb-14 sm:pt-12">
        <h1 className="max-w-3xl font-display text-6xl leading-none text-balance sm:text-8xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Unauthenticated>
            <SignIn label="Sign in to lend or borrow" />
          </Unauthenticated>
          <Authenticated>
            <Link href="/dashboard" className={buttonClass()}>
              Go to the wall
            </Link>
          </Authenticated>
          <p className="max-w-sm text-lg text-muted">
            LendLoop is the tool wall your whole neighborhood shares.
          </p>
        </div>
      </section>

      <section aria-label="Tools on the wall">
        {tools === undefined ? (
          <WallSkeleton />
        ) : tools.length === 0 ? (
          <Empty>The wall is empty. Sign in to list the first tool.</Empty>
        ) : (
          <ul className={wallGrid}>
            {tools.map((tool, index) => (
              <motion.li
                key={index}
                initial={{ opacity: 0, y: -50, rotate: -7 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{
                  type: "spring",
                  bounce: 0.45,
                  delay: Math.min(index, 12) * 0.05,
                }}
                className="tool flex flex-col items-center text-center"
              >
                <ToolShape name={tool.name} category={tool.category} />
                <h2 className="mt-2 font-display text-2xl leading-tight">
                  {tool.name}
                </h2>
                <p className="text-muted">{categories[tool.category]}</p>
              </motion.li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
