import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export function PageHeader({
  title,
  children,
  className,
  headingClassName,
  heading: Heading = "h1",
}: {
  title: ReactNode;
  children?: ReactNode;
  className?: string;
  headingClassName?: string;
  heading?: "h1" | "h2" | "h3";
}) {
  return (
    <header
      data-slot="page-header"
      className={cn("mb-6 flex flex-wrap items-center gap-3", className)}
    >
      <Heading
        className={cn(
          "mr-auto text-3xl font-medium tracking-tight",
          headingClassName,
        )}
      >
        {title}
      </Heading>
      {children}
    </header>
  );
}
