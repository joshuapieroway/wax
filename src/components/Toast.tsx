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
          className="toast-enter pointer-events-auto flex min-h-12 w-full max-w-[430px] items-center gap-3 rounded-xl bg-surface-container-highest px-4 py-2.5 shadow-m3-3"
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/8 text-on-surface-variant">
            <Check size={13} strokeWidth={2.5} />
          </span>
          <p className="min-w-0 flex-1 text-[12px] text-on-surface/85">{toast.message}</p>
          {toast.action ? (
            <button
              type="button"
              onClick={() => {
                toast.action?.run();
                onDismiss(toast.id);
              }}
              className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant transition-colors hover:bg-white/6 hover:text-on-surface"
            >
              {toast.action.label}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(toast.id)}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-on-surface-variant/40 transition-colors hover:bg-white/8 hover:text-on-surface"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
