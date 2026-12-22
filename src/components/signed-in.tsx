"use client";

import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
  useMutation,
  useQuery,
} from "convex/react";
import { type ReactNode, useEffect } from "react";
import { api } from "../../convex/_generated/api";
import { SignIn } from "./auth-buttons";
import { WallSkeleton } from "./loading";
import { ErrorNote, useAction } from "./ui";

function PageSkeleton() {
  return (
    <div className="pt-16">
      <WallSkeleton />
    </div>
  );
}

/** Makes sure the person has a LendLoop user before showing the page. */
function EnsureUser({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.me);
  const ensure = useMutation(api.users.ensure);
  const { run, error } = useAction();
  useEffect(() => {
    void run(() => ensure());
    // Once per visit is enough. It also picks up a changed name or email.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (me) return children;
  return error ? <ErrorNote>{error}</ErrorNote> : <PageSkeleton />;
}

export function SignedIn({ children }: { children: ReactNode }) {
  return (
    <>
      <AuthLoading>
        <PageSkeleton />
      </AuthLoading>
      <Unauthenticated>
        <div className="py-20 text-center">
          <h1 className="font-display text-5xl">Sign in to continue</h1>
          <p className="mt-2 mb-6 text-muted">
            Lending and borrowing are for signed-in neighbors.
          </p>
          <SignIn />
        </div>
      </Unauthenticated>
      <Authenticated>
        <EnsureUser>{children}</EnsureUser>
      </Authenticated>
    </>
  );
}
