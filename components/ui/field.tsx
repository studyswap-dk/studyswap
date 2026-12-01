import * as React from "react";

import { cn } from "@/lib/utils";

function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="field-group" className={cn("flex flex-col gap-5", className)} {...props} />
  );
}

function Field({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="field" className={cn("flex flex-col gap-2", className)} {...props} />;
}

function FieldLabel({ className, htmlFor, children, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      htmlFor={htmlFor}
      data-slot="field-label"
      className={cn("text-sm font-medium leading-none", className)}
      {...props}
    >
      {children}
    </label>
  );
}

function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

function FieldError({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      role="alert"
      data-slot="field-error"
      className={cn("text-sm font-medium text-destructive", className)}
      {...props}
    />
  );
}

// The ids that tie a control to its error and its description, so a screen reader reads
// them with the control when it gets focus, not only when the error first appears. Give
// FieldError errorId and FieldDescription descriptionId, and the control
// aria-describedby={describedBy}. Say which of the two are on the screen, so describedBy
// only points at text that is there.
function fieldIds(controlId: string, shown: { error: boolean; description: boolean }) {
  const errorId = `${controlId}-error`;
  const descriptionId = `${controlId}-description`;
  const ids = [shown.error ? errorId : null, shown.description ? descriptionId : null].filter(
    (id) => id !== null,
  );
  return { errorId, descriptionId, describedBy: ids.length > 0 ? ids.join(" ") : undefined };
}

export { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, fieldIds };
