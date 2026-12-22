"use client";

import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import { motion } from "motion/react";
import Link from "next/link";
import { SignIn } from "@/components/auth-buttons";
import { GridSkeleton, toolGrid } from "@/components/loading";
import { RatingLabel } from "@/components/stars";
import { ToolPicture } from "@/components/tool-picture";
import { buttonClass, Empty } from "@/components/ui";
import { categories } from "@/lib/format";
import { api } from "../../convex/_generated/api";

export default function Home() {
  const tools = useQuery(api.tools.listPublic);
  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pt-12 pb-10 sm:pt-16">
        <div>
          <h1 className="max-w-xl text-4xl leading-[1.1] sm:text-5xl">
            Borrow what you need. Lend what you don&apos;t.
          </h1>
          <p className="mt-4 max-w-lg text-lg text-muted">
            Your neighbors already own the drill. See its condition, check what
            others said, and ask for the days you need it.
          </p>
        </div>
        <Unauthenticated>
          <SignIn label="Sign in to lend or borrow" />
        </Unauthenticated>
        <Authenticated>
          <Link href="/dashboard" className={buttonClass()}>
            Browse tools
          </Link>
        </Authenticated>
      </section>

      <section aria-label="Tools nearby">
        {tools === undefined ? (
          <GridSkeleton />
        ) : tools.length === 0 ? (
          <Empty>No tools yet. Sign in to list the first one.</Empty>
        ) : (
          <ul className={toolGrid}>
            {tools.map((tool, index) => (
              <motion.li
                key={index}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index, 12) * 0.04 }}
                className="group"
              >
                <ToolPicture
                  name={tool.name}
                  category={tool.category}
                  className="aspect-[6/5] rounded-2xl"
                />
                <h2 className="mt-3 text-lg leading-snug">{tool.name}</h2>
                <p className="flex flex-wrap justify-between gap-x-3">
                  <span className="text-muted">
                    {categories[tool.category]}
                  </span>
                  <RatingLabel rating={tool.rating} none="New" />
                </p>
              </motion.li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
