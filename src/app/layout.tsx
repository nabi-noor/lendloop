import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { ConvexProvider } from "@/components/convex-provider";
import { Header } from "@/components/header";
import { Toaster } from "@/components/toast";
import "./globals.css";

const body = Barlow({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});
const heading = Barlow_Condensed({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["700"],
});

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don't.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable}`}>
      <body className="min-h-dvh font-sans antialiased">
        <ClerkProvider>
          <ConvexProvider>
            <Header />
            <main className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
              {children}
            </main>
            <Toaster />
          </ConvexProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
