import { Check, X } from "lucide-react";
import type { Toast } from "../types";

interface ToastStackProps {
  toasts: Toast[];
  onDismiss: (id: number) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+var(--safe-bottom))] z-50 flex flex-col items-center gap-2 px-4 lg:bottom-7">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="toast-enter pointer-events-auto flex min-h-12 w-full max-w-[430px] items-center gap-3 rounded-xs bg-inverse-surface px-4 py-2 text-inverse-on-surface shadow-m3-3"
        >
          <Check size={20} strokeWidth={2.4} className="shrink-0 text-inverse-primary" />
          <p className="min-w-0 flex-1 text-body-medium">{toast.message}</p>
          {toast.action ? (
            <button
              type="button"
              onClick={() => {
                toast.action?.run();
                onDismiss(toast.id);
              }}
              className="press state-layer shrink-0 rounded-full px-3 py-2 text-label-large text-inverse-primary"
            >
              {toast.action.label}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(toast.id)}
            className="press state-layer grid h-10 w-10 shrink-0 place-items-center rounded-full text-inverse-on-surface"
          >
            <X size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}
