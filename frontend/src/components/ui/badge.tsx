import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs",
  {
    variants: {
      variant: {
        default: "border-hairline bg-elevated text-muted",
        ok: "border-ok/25 bg-ok/10 text-ok",
        crit: "border-crit/25 bg-crit/10 text-crit",
        warn: "border-warn/25 bg-warn/10 text-warn",
        signal: "border-signal/25 bg-signal/10 text-signal",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
