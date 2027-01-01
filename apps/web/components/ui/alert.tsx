import { cva, type VariantProps } from "class-variance-authority";
import {
  CircleAlertIcon,
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * The one inline message for the website and dashboard (component audit,
 * "Alert / Banner"): the status tint, a status icon, a title, an optional
 * description and an optional action. It stretches to its container.
 */
const alertVariants = cva(
  "flex w-full items-start gap-2 rounded-xl border border-border p-4 text-foreground",
  {
    defaultVariants: { variant: "info" },
    variants: {
      variant: {
        error: "bg-destructive-tint [&>svg]:text-destructive",
        info: "bg-info-tint [&>svg]:text-info",
        success: "bg-success-tint [&>svg]:text-success",
        warning: "bg-warning-tint [&>svg]:text-warning",
      },
    },
  },
);

type AlertVariant = NonNullable<VariantProps<typeof alertVariants>["variant"]>;

const icons: Record<AlertVariant, typeof InfoIcon> = {
  error: CircleAlertIcon,
  info: InfoIcon,
  success: CircleCheckIcon,
  warning: TriangleAlertIcon,
};

export function Alert({
  className,
  variant,
  children,
  role,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof alertVariants>): React.ReactElement {
  const Icon = icons[variant ?? "info"];
  return (
    <div
      className={cn(alertVariants({ variant }), className)}
      data-slot="alert"
      data-variant={variant ?? "info"}
      role={role ?? (variant === "error" ? "alert" : "status")}
      {...props}
    >
      <Icon aria-hidden="true" className="mt-px size-5 shrink-0" />
      <div className="flex min-w-0 grow flex-col gap-0.5">{children}</div>
    </div>
  );
}

export function AlertTitle({
  className,
  ...props
}: React.ComponentProps<"p">): React.ReactElement {
  return (
    <p
      className={cn(
        "font-bold text-vm-item tracking-[-0.01em]",
        className,
      )}
      data-slot="alert-title"
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn("text-muted-foreground text-vm-body-md", className)}
      data-slot="alert-description"
      {...props}
    />
  );
}

/** Holds a link-style action, such as "Try again", in the status colour. */
export function AlertAction({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        "mt-2 flex items-center gap-3 font-bold text-vm-label-lg",
        "in-data-[variant=error]:text-destructive-foreground in-data-[variant=info]:text-info-foreground in-data-[variant=success]:text-success-foreground in-data-[variant=warning]:text-warning-foreground",
        className,
      )}
      data-slot="alert-action"
      {...props}
    />
  );
}
