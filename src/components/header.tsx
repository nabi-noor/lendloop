"use client";

import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "../../convex/_generated/api";
import { Account, SignIn } from "./auth-buttons";

function NavLink({ href, children }: { href: string; children: string }) {
  const path = usePathname();
  const active =
    path === href || (href === "/dashboard" && path.startsWith("/tools"));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-full px-4 py-2 font-semibold transition-colors ${active ? "bg-brand-soft text-brand-deep" : "text-muted hover:text-ink"}`}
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
      <span className="ml-2 flex">
        <Account />
      </span>
    </>
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-paper">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="text-xl font-bold tracking-tight text-brand">
          LendLoop
        </Link>
        <nav className="flex items-center gap-1">
          <Authenticated>
            <SignedInNav />
          </Authenticated>
          <Unauthenticated>
            <SignIn />
          </Unauthenticated>
        </nav>
      </div>
    </header>
  );
}
