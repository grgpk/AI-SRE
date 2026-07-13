import * as React from "react";
import { cn } from "@/lib/utils";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Optional leading icon element. */
  icon?: React.ReactNode;
}

/** Console-styled text input with an optional leading icon and signal focus ring. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, icon, ...props }, ref) => (
    <div className="relative flex items-center">
      {icon ? (
        <span className="pointer-events-none absolute left-3 flex text-dim">{icon}</span>
      ) : null}
      <input
        ref={ref}
        className={cn(
          "h-9 w-full rounded-md border border-line bg-elevated/70 font-mono text-xs text-foreground",
          "outline-none transition-colors placeholder:text-dim",
          "hover:border-signal/30 focus-visible:border-signal/60 focus-visible:ring-2 focus-visible:ring-signal/25",
          icon ? "pl-9 pr-3" : "px-3",
          className,
        )}
        {...props}
      />
    </div>
  ),
);
Input.displayName = "Input";
