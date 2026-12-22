import { clerkMiddleware } from "@clerk/nextjs/server";

// Only keeps the Clerk session fresh. Access is decided in Convex functions.
export default clerkMiddleware();

export const config = {
  matcher: ["/((?!_next|.*\\.(?:ico|png|svg|css|js|woff2?)$).*)"],
};
