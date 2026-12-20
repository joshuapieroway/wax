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
import { useModalFocus } from "../lib/useModalFocus";

type ButtonVariant = "filled" | "tonal" | "outlined" | "text" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
}

/* M3 Expressive button color roles. Interaction is carried by the shared
   state layer, so variants only set their enabled and disabled colors. */
const variants: Record<ButtonVariant, string> = {
  filled:
    "bg-primary text-on-primary disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none",
  tonal:
    "bg-secondary-container text-on-secondary-container disabled:bg-on-surface/12 disabled:text-on-surface/38",
  outlined:
    "border border-outline text-on-surface-variant hover:border-on-surface disabled:border-on-surface/12 disabled:text-on-surface/38",
  text: "text-primary disabled:text-on-surface/38",
  ghost: "text-on-surface-variant disabled:text-on-surface/38",
  danger:
    "bg-error-container text-on-error-container disabled:bg-on-surface/12 disabled:text-on-surface/38",
};

/* M3 Expressive button sizes: small 40dp, medium 48dp, large 56dp. Small
   keeps a 48dp touch target without growing its visible container. */
const sizes: Record<ButtonSize, string> = {
  sm: "h-10 touch-target gap-1.5 rounded-full px-4 text-label-large",
  md: "h-12 gap-2 rounded-full px-6 text-label-large",
  lg: "h-14 gap-2 rounded-full px-6 text-title-medium",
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
        size === "sm" && "h-10 w-10 touch-target",
        size === "md" && "h-12 w-12",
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
        "press state-layer touch-target inline-flex h-8 items-center gap-1.5 rounded-sm border px-3 text-label-large",
        selected
          ? "border-transparent bg-secondary-container text-on-secondary-container"
          : "border-outline bg-transparent text-on-surface-variant hover:text-on-surface",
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
        "text-label-medium uppercase tracking-[0.08em] text-on-surface-variant",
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
          "press state-layer group flex h-12 w-full items-center gap-2 rounded-full bg-surface-container-high pl-4 pr-3 text-label-large text-on-surface-variant outline-none",
          "hover:text-on-surface",
          "focus-visible:ring-2 focus-visible:ring-primary",
          open && "bg-surface-container-highest text-on-surface",
        )}
      >
        {icon ? (
          <span className="shrink-0 text-on-surface-variant transition-colors group-hover:text-on-surface">
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-left">{selected?.label}</span>
        <ChevronDown
          size={18}
          className={cn(
            "shrink-0 text-on-surface-variant transition-transform duration-200",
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
            "dropdown-enter absolute top-full z-50 mt-2 w-full overflow-hidden rounded-xl border border-outline-variant bg-surface-container p-2 shadow-m3-2",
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
                  "press state-layer flex h-12 w-full items-center gap-2 rounded-full px-3 text-left text-label-large",
                  isActive
                    ? "bg-on-surface/8 text-on-surface"
                    : "text-on-surface-variant",
                  isSelected && "bg-secondary-container text-on-secondary-container",
                )}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {isSelected ? <Check size={18} className="shrink-0" /> : null}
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
        "press group grid h-12 w-[52px] shrink-0 place-items-center rounded-full outline-none",
        "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container-high",
      )}
    >
      <span
        className={cn(
          "relative block h-8 w-[52px] rounded-full border-2 transition-colors duration-200",
          checked
            ? "border-primary bg-primary"
            : "border-outline bg-surface-container-highest",
        )}
      >
        <span
          className={cn(
            "absolute top-1/2 -translate-y-1/2 rounded-full transition-all duration-200",
            checked
              ? "left-[22px] h-6 w-6 bg-on-primary"
              : "left-[6px] h-4 w-4 bg-outline group-hover:bg-on-surface-variant",
          )}
        />
      </span>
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
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useModalFocus(open, panelRef, onClose);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-scrim/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          "dialog-enter relative z-10 flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-xl bg-surface-container-high shadow-m3-3 outline-none",
          width,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
          <div>
            <h2
              id={titleId}
              className="font-display text-headline-small text-on-surface"
            >
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                className="mt-2 text-body-medium text-on-surface-variant"
              >
                {description}
              </p>
            ) : null}
          </div>
          <IconButton label="Close" size="sm" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">
          {children}
        </div>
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
      <span className="mb-2 flex items-center gap-1 text-label-large text-on-surface-variant">
        {label}
        {required ? <span className="text-primary">*</span> : null}
      </span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-body-small text-error">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-body-small text-on-surface-variant">{hint}</span>
      ) : null}
    </label>
  );
}

/* M3 outlined text field: 56dp container, 4dp corners, 1dp outline, and a
   primary boundary in focus. */
export const inputClassName =
  "h-14 w-full rounded-xs border border-outline bg-surface-container-high px-4 text-body-large text-on-surface caret-primary placeholder:text-on-surface-variant transition-colors hover:border-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

export const textareaClassName =
  "w-full resize-none rounded-xs border border-outline bg-surface-container-high px-4 py-3.5 text-body-large text-on-surface caret-primary placeholder:text-on-surface-variant transition-colors hover:border-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";
