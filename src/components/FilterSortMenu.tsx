import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import { cn } from "../lib/utils";

export interface FilterSortOption<T extends string> {
  value: T;
  label: string;
}

interface FilterSortMenuProps<F extends string, S extends string> {
  filter: F;
  filterOptions: FilterSortOption<F>[];
  onFilterChange: (value: F) => void;
  sort: S;
  sortOptions: FilterSortOption<S>[];
  onSortChange: (value: S) => void;
  label: string;
  filterHeading?: string;
  sortHeading?: string;
  className?: string;
}

type MenuOption<F extends string, S extends string> =
  | { kind: "filter"; value: F; label: string }
  | { kind: "sort"; value: S; label: string };

/** One compact menu that owns both the show filter and the sort order. */
export function FilterSortMenu<F extends string, S extends string>({
  filter,
  filterOptions,
  onFilterChange,
  sort,
  sortOptions,
  onSortChange,
  label,
  filterHeading = "Show",
  sortHeading = "Sort by",
  className,
}: FilterSortMenuProps<F, S>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const menuOptions: MenuOption<F, S>[] = [
    ...filterOptions.map((option) => ({ kind: "filter" as const, ...option })),
    ...sortOptions.map((option) => ({ kind: "sort" as const, ...option })),
  ];

  const selectedIndex = Math.max(
    0,
    menuOptions.findIndex((option) =>
      option.kind === "filter" ? option.value === filter : option.value === sort,
    ),
  );

  const close = (focusTrigger = false) => {
    setOpen(false);
    if (focusTrigger) buttonRef.current?.focus();
  };

  const openMenu = () => {
    setActiveIndex(selectedIndex);
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = menuOptions[index];
    if (!option) return;
    if (option.kind === "filter") onFilterChange(option.value);
    else onSortChange(option.value);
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

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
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
        setActiveIndex((index) => (index + 1) % menuOptions.length);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + menuOptions.length) % menuOptions.length);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(menuOptions.length - 1);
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

  const filterLabel = filterOptions.find((item) => item.value === filter)?.label ?? "";
  const sortLabel = sortOptions.find((item) => item.value === sort)?.label ?? "";

  return (
    <div ref={wrapperRef} className={cn("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={`${filterLabel} · ${sortLabel}`}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onKeyDown}
        className={cn(
          "press group flex h-11 w-full items-center gap-2 rounded-full bg-surface-container-high pl-4 pr-3 text-[12.5px] font-medium tracking-[0.01em] text-on-surface-variant outline-none",
          "hover:bg-surface-container-highest hover:text-on-surface",
          "focus-visible:ring-2 focus-visible:ring-primary/25",
          open && "bg-surface-container-highest text-on-surface",
        )}
      >
        <span className="shrink-0 text-on-surface-variant/55 transition-colors group-hover:text-on-surface-variant/80">
          <SlidersHorizontal size={15} />
        </span>
        <span className="min-w-0 flex-1 truncate text-left">
          {filterLabel} · {sortLabel}
        </span>
        <ChevronDown
          size={15}
          className={cn(
            "shrink-0 text-on-surface-variant/55 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={label}
          className="dropdown-enter absolute right-0 top-full z-50 mt-2 w-full overflow-hidden rounded-[26px] border border-outline-variant/70 bg-surface-container-high p-2 shadow-m3-3"
        >
          {menuOptions.map((option, index) => {
            const isSelected =
              option.kind === "filter" ? option.value === filter : option.value === sort;
            const isActive = index === activeIndex;
            const startsGroup =
              index === 0 || menuOptions[index - 1].kind !== option.kind;
            return (
              <Fragment key={`${option.kind}-${option.value}`}>
                {startsGroup ? (
                  <p
                    className={cn(
                      "px-3.5 pb-1 text-[9.5px] font-bold uppercase tracking-[0.14em] text-on-surface-variant/40",
                      index === 0
                        ? "pt-1.5"
                        : "mt-1 border-t border-outline-variant/50 pt-3",
                    )}
                  >
                    {option.kind === "filter" ? filterHeading : sortHeading}
                  </p>
                ) : null}
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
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
                  {isSelected ? (
                    <Check size={14} className="shrink-0" />
                  ) : null}
                </button>
              </Fragment>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
