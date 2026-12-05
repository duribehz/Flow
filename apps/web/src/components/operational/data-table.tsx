import type { ComponentProps, ReactNode } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

/** Standard container for every data table. */
export function TableCard({ children, className }: { children: ReactNode; className?: string }) {
  return <Card className={cn("gap-0 overflow-hidden py-0", className)}>{children}</Card>;
}

/** Filters and view toggles shown above a table, outside its card. */
export function TableToolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

export function TableSearch({
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "type"> & { "aria-label": string }) {
  return (
    <div className={cn("relative w-full sm:w-80", className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input type="search" className="h-9 pl-9" {...props} />
    </div>
  );
}
