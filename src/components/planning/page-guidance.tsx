"use client";

import { usePathname } from "next/navigation";
import { CircleHelp } from "lucide-react";
import { ScopedLink } from "@/components/scoped-link";
import { planningSteps } from "@/lib/planning-guide";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";

/** Page help on demand: first action, steps, outcome and next destination. */
export function PageGuidance() {
  const path = usePathname();
  const step = planningSteps.find((s) => s.href.split("?")[0] === path);
  if (!step) return null;
  return (
    <Popover>
      <Tooltip content="How to use this page">
        <PopoverTrigger
          aria-label="How to use this page"
          className="page-help flex size-6 items-center justify-center rounded-md text-subtle-foreground transition-colors hover:bg-hover hover:text-foreground"
        >
          <CircleHelp className="size-4" aria-hidden="true" />
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent className="w-[26rem] p-4" align="start">
        <p className="text-meta font-medium text-muted-foreground">
          {step.area}
        </p>
        <p className="mt-1 text-body font-semibold">{step.title}</p>
        <p className="mt-2 text-body">
          <span className="font-medium">Start here: </span>
          {step.first}
        </p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-dense text-muted-foreground">
          {step.steps.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ol>
        <p className="mt-3 text-dense">
          <span className="font-medium">What you get: </span>
          {step.result}
        </p>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t pt-3 text-dense">
          <ScopedLink
            href={step.next}
            className="font-medium text-link hover:underline"
          >
            Next: {step.nextLabel}
          </ScopedLink>
          <ScopedLink
            href={`/guide#${step.id}`}
            className="text-link hover:underline"
          >
            Full workflow
          </ScopedLink>
        </div>
      </PopoverContent>
    </Popover>
  );
}
