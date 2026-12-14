import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "../lib/utils";

type ButtonVariant = "filled" | "tonal" | "outlined" | "text" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
}

const variants: Record<ButtonVariant, string> = {
  filled:
    "bg-primary text-on-primary hover:shadow-m3-2 hover:brightness-105 disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none",
  tonal:
    "bg-secondary-container text-on-secondary-container hover:brightness-125 disabled:bg-on-surface/8 disabled:text-on-surface/38",
  outlined:
    "border border-outline text-on-surface hover:bg-white/5 disabled:border-on-surface/12 disabled:text-on-surface/38",
  text: "text-on-surface-variant hover:bg-white/6 hover:text-on-surface disabled:text-on-surface/38",
  ghost:
    "text-on-surface-variant hover:bg-white/6 hover:text-on-surface disabled:text-on-surface/38",
  danger:
    "bg-error-container text-on-error-container hover:brightness-110 disabled:bg-on-surface/8 disabled:text-on-surface/38",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-10 gap-1.5 rounded-full px-4 text-[12.5px] font-semibold tracking-[0.01em]",
  md: "h-11 gap-2 rounded-full px-6 text-[13.5px] font-semibold tracking-[0.01em]",
  lg: "h-14 gap-2 rounded-full px-7 text-[15px] font-semibold tracking-[0.01em]",
};

export function Button({
  className,
  variant = "filled",
  size = "md",
  icon,
  trailingIcon,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      // Inside a form the browser would default this to "submit"; callers that
      // really want a submit button pass type="submit" explicitly.
      type="button"
      className={cn(
        "press state-layer inline-flex shrink-0 items-center justify-center whitespace-nowrap",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {icon}
      {children}
      {trailingIcon}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: "sm" | "md" | "lg";
  variant?: "ghost" | "tonal" | "filled";
}

export function IconButton({
  label,
  className,
  size = "md",
  variant = "ghost",
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "press state-layer grid shrink-0 place-items-center rounded-full",
        size === "sm" && "h-9 w-9",
        size === "md" && "h-11 w-11",
        size === "lg" && "h-14 w-14",
        variant === "ghost" && "text-on-surface-variant hover:text-on-surface",
        variant === "tonal" &&
          "bg-surface-container-high text-on-surface-variant hover:text-on-surface",
        variant === "filled" && "bg-primary text-on-primary",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

interface ChipProps {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}

export function Chip({ selected = false, onClick, children, className }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "press inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-medium tracking-[0.01em]",
        selected
          ? "bg-secondary-container font-semibold text-on-secondary-container"
          : "bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface",
        className,
      )}
    >
      {children}
    </button>
  );
}

interface SectionLabelProps {
  children: ReactNode;
  className?: string;
}

export function SectionLabel({ children, className }: SectionLabelProps) {
  return (
    <p
      className={cn(
        "text-[10.5px] font-bold uppercase tracking-[0.14em] text-on-surface-variant/55",
        className,
      )}
    >
      {children}
    </p>
  );
}

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  label: string;
  icon?: ReactNode;
  className?: string;
  align?: "start" | "end";
}

/**
 * Themed listbox used for sorting. Replaces the native select so the popup
 * matches the app's dark surface instead of the platform chrome.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  icon,
  className,
  align = "end",
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex];

  const close = (focusTrigger = false) => {
    setOpen(false);
    if (focusTrigger) buttonRef.current?.focus();
  };

  const openMenu = () => {
    setActiveIndex(selectedIndex);
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    close(true);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % options.length);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + options.length) % options.length);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(activeIndex);
        break;
      case "Escape":
        event.preventDefault();
        close(true);
        break;
      case "Tab":
        close();
        break;
    }
  };

  return (
    <div ref={wrapperRef} className={cn("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onKeyDown}
        className={cn(
          "press group flex h-10 w-full items-center gap-2 rounded-full bg-surface-container-high pl-3.5 pr-3 text-[12px] font-medium text-on-surface-variant outline-none",
          "hover:bg-surface-container-highest hover:text-on-surface",
          "focus-visible:ring-2 focus-visible:ring-primary/25",
          open && "bg-surface-container-highest text-on-surface",
        )}
      >
        {icon ? (
          <span className="shrink-0 text-on-surface-variant/55 transition-colors group-hover:text-on-surface-variant/80">
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-left">{selected?.label}</span>
        <ChevronDown
          size={13}
          className={cn(
            "shrink-0 text-on-surface-variant/55 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div
          id={menuId}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`${menuId}-${activeIndex}`}
          className={cn(
            "dropdown-enter absolute top-full z-50 mt-2 w-full overflow-hidden rounded-[24px] border border-outline-variant/70 bg-surface-container-high p-1.5 shadow-m3-3",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;
            return (
              <button
                key={option.value}
                id={`${menuId}-${index}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(index)}
                className={cn(
                  "press flex w-full items-center gap-2 rounded-full px-3.5 py-2.5 text-left text-[12.5px]",
                  isActive
                    ? "bg-surface-container-highest text-on-surface"
                    : "text-on-surface-variant",
                  isSelected && "bg-primary-container font-semibold text-on-primary-container",
                )}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {isSelected ? <Check size={13} className="shrink-0 text-primary" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "press relative h-7 w-12 shrink-0 rounded-full outline-none",
        "focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container-low",
        checked ? "bg-primary" : "bg-surface-container-highest",
      )}
    >
      <span
        className={cn(
          "absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full transition-all duration-300",
          checked
            ? "left-[26px] bg-on-primary shadow-m3-1"
            : "left-1 bg-on-surface-variant/60",
        )}
      />
    </button>
  );
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = "max-w-md",
}: DialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Keep the latest handler without restarting the effect (and stealing focus
  // back to the panel) every time the parent re-renders.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(() => {
      panelRef.current
        ?.querySelector<HTMLElement>(
          "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
        )
        ?.focus();
    }, 40);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer);
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "dialog-enter relative z-10 flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[32px] bg-surface-container-high shadow-m3-3",
          width,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
          <div>
            <h2
              id={titleId}
              className="font-display text-[23px] font-bold leading-tight tracking-[-0.02em] text-on-surface"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-1.5 text-[13px] leading-relaxed text-on-surface-variant">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton label="Close" size="sm" onClick={onClose}>
            <X size={17} />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">{children}</div>
        {footer ? <div className="flex justify-end gap-2 px-6 pb-6 pt-2">{footer}</div> : null}
      </div>
    </div>
  );
}

interface FormFieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

export function FormField({
  label,
  hint,
  error,
  required,
  children,
  className,
}: FormFieldProps) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-2 flex items-center gap-1 text-[12.5px] font-semibold tracking-[0.01em] text-on-surface-variant">
        {label}
        {required ? <span className="text-primary">*</span> : null}
      </span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-[11px] text-error">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-[11px] text-on-surface-variant/65">{hint}</span>
      ) : null}
    </label>
  );
}

export const inputClassName =
  "h-12 w-full rounded-[18px] border border-outline-variant/70 bg-surface-container-high px-4 text-[14px] text-on-surface placeholder:text-on-surface-variant/45 transition-all hover:border-outline focus:border-primary focus:bg-surface-container-highest focus:outline-none focus:ring-4 focus:ring-primary/12";

export const textareaClassName =
  "w-full resize-none rounded-[20px] border border-outline-variant/70 bg-surface-container-high px-4 py-3.5 text-[14px] leading-relaxed text-on-surface placeholder:text-on-surface-variant/45 transition-all hover:border-outline focus:border-primary focus:bg-surface-container-highest focus:outline-none focus:ring-4 focus:ring-primary/12";
