"use client";

import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "../../convex/_generated/api";
import { Account, SignIn } from "./auth-buttons";

function NavLink({ href, children }: { href: string; children: string }) {
  const active = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-lg px-3 py-2 font-semibold ${active ? "bg-panel text-tool" : "text-muted hover:text-ink"}`}
    >
      {children}
    </Link>
  );
}

function SignedInNav() {
  const me = useQuery(api.users.me);
  return (
    <>
      <NavLink href="/dashboard">Tools</NavLink>
      {me?.role === "admin" && <NavLink href="/admin">Admin</NavLink>}
      <Account />
    </>
  );
}

export function Header() {
  return (
    <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
      <Link href="/" className="font-display text-3xl text-ink">
        LendLoop
      </Link>
      <nav className="flex items-center gap-1 sm:gap-2">
        <Authenticated>
          <SignedInNav />
        </Authenticated>
        <Unauthenticated>
          <SignIn />
        </Unauthenticated>
      </nav>
    </header>
  );
}
