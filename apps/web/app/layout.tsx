import "@fontsource-variable/roboto";
import "./globals.css";
import { Toaster } from "@workflow/ui";
import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { QueryProvider } from "../components/providers/QueryProvider";

export const metadata: Metadata = {
  title: { default: "Workflow Engine", template: "%s · Workflow Engine" },
  description: "A workspace for building workflow automations.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          disableTransitionOnChange
        >
          <QueryProvider>{children}</QueryProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
