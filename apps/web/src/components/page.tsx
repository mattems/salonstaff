import { Alert, AlertDescription, AlertTitle } from "@salonstaff/ui/components/alert";
import { Button } from "@salonstaff/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@salonstaff/ui/components/empty";
import { cn } from "@salonstaff/ui/lib/utils";
import { type ErrorComponentProps, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { errorMessage } from "@/lib/api";
import { useBrandFrame } from "@/lib/frames";
import { pill } from "./brand/pill";
import { FRAME } from "./brand/public-frame";

export function Page({
  children,
  width = "default",
  className,
}: {
  children: ReactNode;
  width?: "narrow" | "default" | "wide";
  className?: string;
}) {
  const max = { narrow: "max-w-2xl", default: "max-w-4xl", wide: "max-w-6xl" }[width];
  return <div className={cn("mx-auto w-full px-4 py-8 sm:px-6", max, className)}>{children}</div>;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      {/* Takes the room left, so a long description wraps beside the actions, not above them. */}
      <div className="min-w-0 flex-1 basis-72 space-y-1">
        {/* The salon area sets it in the brand's serif (D-77, styles.css). */}
        <h1 data-slot="page-title" className="font-semibold text-2xl tracking-tight">
          {title}
        </h1>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Section({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="space-y-1">
        <h2 className="font-semibold text-lg">{title}</h2>
        {description && <p className="text-muted-foreground text-sm">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function Notice({
  title,
  children,
  tone = "default",
}: {
  title?: ReactNode;
  children?: ReactNode;
  tone?: "default" | "destructive";
}) {
  return (
    <Alert variant={tone}>
      {title && <AlertTitle>{title}</AlertTitle>}
      {children && <AlertDescription>{children}</AlertDescription>}
    </Alert>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

/**
 * The 404 and error pages in the brand, when the frame around them is (D-70): the serif heading,
 * a line under it, and pills.
 */
function BrandProblem({
  title,
  description,
  actions,
}: {
  title: string;
  description: ReactNode;
  actions: ReactNode;
}) {
  return (
    <section className={cn(FRAME, "pt-10 pb-20 sm:pt-20 sm:pb-28")}>
      <h1 className="font-display text-[44px] leading-none tracking-[-1px] sm:text-[56px]">
        {title}
      </h1>
      <p className="mt-4 max-w-[560px] text-[17px] text-stone-600 leading-normal sm:text-[19px]">
        {description}
      </p>
      <div className="mt-7 flex flex-wrap gap-2">{actions}</div>
    </section>
  );
}

const NOT_FOUND = "There's nothing at this address. It may have moved, or the link may be wrong.";

export function NotFound() {
  if (useBrandFrame()) {
    return (
      <BrandProblem
        title="Page not found"
        description={NOT_FOUND}
        actions={
          <>
            <Link to="/jobs" className={pill("light", "solid", "lg")}>
              Find jobs
            </Link>
            <Link to="/" className={pill("light", "outline", "lg")}>
              Home
            </Link>
          </>
        }
      />
    );
  }
  return (
    <Page width="narrow">
      <EmptyState
        title="Page not found"
        description={NOT_FOUND}
        action={
          <div className="flex gap-2">
            <Button asChild>
              <Link to="/jobs">Find jobs</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Home</Link>
            </Button>
          </div>
        }
      />
    </Page>
  );
}

export function PageError({ error, reset }: ErrorComponentProps) {
  if (useBrandFrame()) {
    return (
      <BrandProblem
        title="Something went wrong"
        description={errorMessage(error)}
        actions={
          <button type="button" onClick={reset} className={pill("light", "outline", "lg")}>
            Try again
          </button>
        }
      />
    );
  }
  return (
    <Page width="narrow">
      <EmptyState
        title="Something went wrong"
        description={errorMessage(error)}
        action={
          <Button variant="outline" onClick={reset}>
            Try again
          </Button>
        }
      />
    </Page>
  );
}
