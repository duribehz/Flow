import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type PrintColumn = { header: string; align?: "left" | "right" };
export type PrintRow = { key: string; cells: ReactNode[] };

/**
 * Compact, print-only version of a record: a one-line heading and a single table. Hidden on
 * screen; when the page has one, ExportActions' "Imprimir" prints it instead of the page.
 */
export function PrintSheet({
  title,
  subtitle,
  columns,
  rows,
}: {
  title: string;
  subtitle?: string;
  columns: PrintColumn[];
  rows: PrintRow[];
}) {
  return (
    <div data-print-sheet className="hidden text-[10pt] leading-tight text-black">
      <div className="mb-2 flex items-baseline justify-between gap-4 border-b border-black pb-1">
        <h1 className="text-[12pt] font-semibold">{title}</h1>
        {subtitle && <p className="text-[9pt]">{subtitle}</p>}
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.header}
                className={cn(
                  "border-b border-black px-1.5 py-1 text-[9pt] font-semibold",
                  column.align === "right" ? "text-right" : "text-left",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="break-inside-avoid">
              {row.cells.map((cell, index) => (
                <td
                  key={columns[index]?.header ?? index}
                  className={cn(
                    "border-b border-neutral-300 px-1.5 py-0.5 align-top",
                    columns[index]?.align === "right" ? "text-right tabular-nums" : "text-left",
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-right text-[8pt] text-neutral-500">Powered by Flow</p>
    </div>
  );
}
