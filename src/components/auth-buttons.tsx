"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { buttonClass } from "./ui";

export function SignIn({ label = "Sign in" }: { label?: string }) {
  return (
    <SignInButton
      mode="modal"
      forceRedirectUrl="/dashboard"
      signUpForceRedirectUrl="/dashboard"
    >
      <button type="button" className={buttonClass("primary")}>
        {label}
      </button>
    </SignInButton>
  );
}

export function Account() {
  return <UserButton />;
}
