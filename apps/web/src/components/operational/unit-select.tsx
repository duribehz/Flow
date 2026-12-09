import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { describeEquivalence, type UnitOption } from "@/lib/supply-units";

type UnitSelectProps = {
  id?: string;
  options: UnitOption[];
  value: string;
  onChange: (unitId: string) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
};

/**
 * Picks the unit a quantity is typed in. With only the base unit it renders the symbol as
 * plain text, so articles without extra units look as before.
 */
export function UnitSelect({
  id,
  options,
  value,
  onChange,
  disabled,
  className,
  "aria-label": ariaLabel = "Unidad",
}: UnitSelectProps) {
  const base = options.find((option) => option.isBase);
  const selected = options.find((option) => option.id === value) ?? base;

  if (options.length <= 1) {
    return (
      <span className={cn("shrink-0 text-sm text-muted-foreground", className)}>
        {selected?.symbol}
      </span>
    );
  }

  return (
    <Select value={selected?.id ?? ""} onValueChange={(next) => next && onChange(next)}>
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        disabled={disabled}
        className={cn("h-9 min-w-20 shrink-0", className)}
      >
        <SelectValue>{selected?.symbol}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id}>
            <span className="font-medium">{option.symbol}</span>
            <span className="text-xs text-muted-foreground">
              {option.isBase ? option.name : describeEquivalence(option, base?.symbol ?? "")}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
