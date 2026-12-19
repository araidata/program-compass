"use client";
import type { ComponentProps, ReactNode } from "react";
import { useHistorical } from "./historical-provider";

export const initiativeOpenEvent = "program-compass:initiative-open";
export type InitiativeRequest = {
  id: string;
  scenarioId?: string;
  cycleId?: string;
};
export function openInitiative(request: InitiativeRequest) {
  window.dispatchEvent(
    new CustomEvent(initiativeOpenEvent, { detail: request }),
  );
}

/** A native keyboard-accessible opener that leaves the source workspace mounted. */
export function InitiativeLink({
  id,
  scenarioId,
  children,
  className = "text-link hover:underline",
  onClick,
  onKeyDown,
  ...props
}: Omit<ComponentProps<"button">, "id"> & {
  id: string;
  scenarioId?: string;
  children?: ReactNode;
}) {
  const historical = useHistorical();
  return (
    <button
      {...props}
      type="button"
      className={className}
      data-initiative-id={id}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
        onKeyDown?.(event);
      }}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.(event);
        if (!event.defaultPrevented)
          openInitiative({ id, scenarioId, cycleId: historical?.cycleId });
      }}
    >
      {children}
    </button>
  );
}
