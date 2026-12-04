"use client";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** App-wide toast manager: saved / error / undo feedback without modals. */
export const toastManager = ToastPrimitive.createToastManager();

export function notify(options: {
  title: string;
  description?: string;
  type?: "success" | "error" | "info";
  action?: { label: string; onClick: () => void };
  timeout?: number;
}) {
  return toastManager.add({
    title: options.title,
    description: options.description,
    type: options.type ?? "info",
    timeout: options.timeout ?? (options.type === "error" ? 8000 : 4000),
    priority: options.type === "error" ? "high" : "low",
    actionProps: options.action
      ? { children: options.action.label, onClick: options.action.onClick }
      : undefined,
  });
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager();
  return toasts.map((toast) => {
    const Icon =
      toast.type === "error"
        ? AlertCircle
        : toast.type === "success"
          ? CheckCircle2
          : Info;
    return (
      <ToastPrimitive.Root
        key={toast.id}
        toast={toast}
        className={cn(
          "absolute right-0 bottom-0 w-full origin-bottom rounded-lg border bg-popover text-popover-foreground shadow-float select-none",
          "[--gap:0.5rem] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1))]",
          "[transform:translateY(calc(var(--toast-index)*-0.4rem))_scale(calc(1-var(--toast-index)*0.04))] data-expanded:[transform:translateY(var(--offset-y))]",
          "z-[calc(1000-var(--toast-index))] transition-[transform,opacity] duration-200 ease-out data-ending-style:opacity-0 data-limited:opacity-0 data-starting-style:translate-y-3 data-starting-style:opacity-0",
        )}
      >
        <ToastPrimitive.Content className="flex items-start gap-2.5 p-3">
          <Icon
            aria-hidden="true"
            className={cn(
              "mt-0.5 size-4 shrink-0",
              toast.type === "error"
                ? "text-critical"
                : toast.type === "success"
                  ? "text-positive"
                  : "text-muted-foreground",
            )}
          />
          <div className="min-w-0 flex-1">
            <ToastPrimitive.Title className="text-body font-medium" />
            <ToastPrimitive.Description className="mt-0.5 text-dense text-muted-foreground" />
          </div>
          <ToastPrimitive.Action className="h-7 shrink-0 rounded-md border border-input bg-card px-2.5 text-dense font-medium hover:bg-hover" />
          <ToastPrimitive.Close
            aria-label="Dismiss notification"
            className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-hover hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </ToastPrimitive.Close>
        </ToastPrimitive.Content>
      </ToastPrimitive.Root>
    );
  });
}

export function ToastRegion({ children }: { children: React.ReactNode }) {
  return (
    <ToastPrimitive.Provider toastManager={toastManager} limit={3}>
      {children}
      <ToastPrimitive.Portal>
        <ToastPrimitive.Viewport className="print-hidden fixed right-6 bottom-6 z-[80] w-[22rem]">
          <ToastList />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}
