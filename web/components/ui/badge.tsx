import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** shadcn/ui badge. Colour carries meaning only: pass = worked, trap = blocked, warn = needs attention. */
const badgeVariants = cva("inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium", {
  variants: {
    tone: {
      neutral: "border-line-2 text-muted",
      pass: "border-pass/40 bg-pass/10 text-pass",
      trap: "border-trap/40 bg-trap/10 text-trap",
      warn: "border-cl/40 bg-cl/10 text-cl",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
