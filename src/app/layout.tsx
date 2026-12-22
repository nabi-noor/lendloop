import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { ConvexProvider } from "@/components/convex-provider";
import { Header } from "@/components/header";
import { Toaster } from "@/components/toast";
import "./globals.css";

const body = Figtree({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don't.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={body.variable}>
      <body className="min-h-dvh font-sans antialiased">
        <ClerkProvider>
          <ConvexProvider>
            <Header />
            <main className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
              {children}
            </main>
            <Toaster />
          </ConvexProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
