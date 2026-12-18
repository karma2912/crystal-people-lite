import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Crystal People", template: "%s · Crystal People" },
  description:
    "Monthly performance check-ins for Crystal Group: managers score and coach their team, employees follow their growth over time.",
  applicationName: "Crystal People",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TooltipProvider>{children}</TooltipProvider>
        <footer className="border-t px-4 py-4 text-center text-xs text-muted-foreground">
          Crystal People (Lite) · built by Yash Rajak for Crystal Group
        </footer>
        <Toaster richColors />
      </body>
    </html>
  );
}
