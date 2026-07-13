import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  /** Optional node rendered at the left of the trigger (e.g. a status dot). */
  leading?: React.ReactNode;
  ariaLabel?: string;
  className?: string;
}

/** Console-styled dropdown built on Radix Select (keyboard + a11y for free). */
export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  leading,
  ariaLabel,
  className,
}: SelectProps) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={cn(
          "group inline-flex h-9 items-center gap-2 rounded-md border border-line bg-elevated/70 px-3 font-mono text-xs text-foreground",
          "outline-none transition-colors hover:border-signal/40 focus-visible:border-signal/60 focus-visible:ring-2 focus-visible:ring-signal/25 data-[state=open]:border-signal/60",
          className,
        )}
      >
        {leading}
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="h-3.5 w-3.5 text-dim transition-transform group-data-[state=open]:rotate-180 group-data-[state=open]:text-signal" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className={cn(
            "z-50 min-w-[--radix-select-trigger-width] overflow-hidden rounded-lg border border-hairline bg-panel/95 p-1 shadow-panel backdrop-blur",
            "data-[state=open]:animate-pop-in",
          )}
        >
          <SelectPrimitive.Viewport>
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className={cn(
                  "relative flex cursor-pointer select-none items-center gap-2 rounded-md py-1.5 pl-7 pr-3 font-mono text-xs text-muted outline-none",
                  "data-[highlighted]:bg-elevated data-[highlighted]:text-foreground data-[state=checked]:text-signal",
                )}
              >
                <SelectPrimitive.ItemIndicator className="absolute left-2">
                  <Check className="h-3.5 w-3.5" />
                </SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
