import { cn } from "@/lib/utils";

const labels: Record<string, string> = {
  open: "Abierto",
  closed: "Cerrado",
  draft: "En captura",
  submitted: "Enviado",
  reviewed: "Revisado",
  rejected: "Rechazado",
  fulfilled: "Completado",
  cancelled: "Cancelado",
  dispatched: "En recepción",
  delivered: "Entregado",
  pending: "Pendiente",
  accepted: "Aceptada",
  in_progress: "En recepción",
  completed: "Completado",
  investigating: "En investigación",
  resolved: "Resuelto",
};

const GREEN = "bg-emerald-600";
const RED = "bg-red-600";
const AMBER = "bg-amber-500";
const VIOLET = "bg-violet-600";
const GRAY = "bg-neutral-500";

const tones: Record<string, string> = {
  draft: GRAY,
  closed: GRAY,
  pending: AMBER,
  open: GREEN,
  submitted: AMBER,
  in_progress: VIOLET,
  dispatched: VIOLET,
  investigating: AMBER,
  rejected: RED,
  cancelled: RED,
  reviewed: GREEN,
  completed: GREEN,
  accepted: GREEN,
  fulfilled: GREEN,
  delivered: GREEN,
  resolved: GREEN,
};

export type BadgeTone = "green" | "red" | "amber" | "violet" | "gray";

const toneClasses: Record<BadgeTone, string> = {
  green: GREEN,
  red: RED,
  amber: AMBER,
  violet: VIOLET,
  gray: GRAY,
};

const badgeClass =
  "inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold text-white";

/** Solid colored pill with white text, for any label that is not a workflow status. */
export function Badge({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  return <span className={cn(badgeClass, toneClasses[tone])}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn(badgeClass, tones[status] ?? GRAY)}>
      {labels[status] ?? status.replaceAll("_", " ")}
    </span>
  );
}
