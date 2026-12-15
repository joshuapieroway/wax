import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import {
  GENRE_FAMILIES,
  filterGenres,
  findGenre,
  type GenreEntry,
} from "../lib/genres";
import { cn, normalizeGenres } from "../lib/utils";

interface GenreComboboxProps {
  value: string[];
  onChange: (genres: string[]) => void;
}

type Option =
  | { kind: "custom"; label: string }
  | { kind: "genre"; entry: GenreEntry };

export function GenreCombobox({ value, onChange }: GenreComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [placement, setPlacement] = useState<"bottom" | "top">("bottom");

  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selectedKeys = useMemo(
    () => new Set(value.map((genre) => genre.toLowerCase())),
    [value],
  );

  const matches = useMemo(() => filterGenres(query), [query]);
  const trimmedQuery = query.trim();
  const canCreate =
    trimmedQuery.length > 0 && !findGenre(trimmedQuery);
  const grouped = trimmedQuery.length === 0;

  const options = useMemo<Option[]>(() => {
    const genres = matches.map<Option>((entry) => ({ kind: "genre", entry }));
    return canCreate
      ? [...genres, { kind: "custom", label: trimmedQuery }]
      : genres;
  }, [canCreate, matches, trimmedQuery]);

  const optionIndexByName = useMemo(() => {
    const map = new Map<string, number>();
    matches.forEach((entry, index) => {
      map.set(entry.name.toLowerCase(), index);
    });
    return map;
  }, [matches]);

  const close = (focusInput = false) => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    if (focusInput) inputRef.current?.focus();
  };

  const openMenu = () => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (rect) {
      const below = window.innerHeight - rect.bottom;
      const above = rect.top;
      setPlacement(below < 380 && above > below ? "top" : "bottom");
    }
    setOpen(true);
  };

  const addGenre = (raw: string) => {
    const next = normalizeGenres([...value, raw]);
    onChange(next);
  };

  const removeGenre = (genre: string) => {
    // Chip names keep their original casing, while catalog suggestions may use
    // different casing for the same genre.
    const key = genre.toLowerCase();
    onChange(value.filter((entry) => entry.toLowerCase() !== key));
  };

  const toggleGenre = (name: string) => {
    if (selectedKeys.has(name.toLowerCase())) {
      removeGenre(name);
    } else {
      addGenre(name);
    }
  };

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    if (option.kind === "custom") {
      addGenre(option.label);
      setQuery("");
      setActiveIndex(0);
    } else {
      toggleGenre(option.entry.name);
    }
    inputRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
        setActiveIndex(0);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    node?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const moveActive = (delta: number) => {
    if (options.length === 0) return;
    setActiveIndex(
      (index) => (index + delta + options.length) % options.length,
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openMenu();
        setActiveIndex(0);
      } else {
        moveActive(1);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
        setActiveIndex(Math.max(0, options.length - 1));
      } else {
        moveActive(-1);
      }
      return;
    }
    if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(Math.max(0, options.length - 1));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      if (options[activeIndex]) {
        choose(activeIndex);
      } else if (trimmedQuery) {
        addGenre(trimmedQuery);
        setQuery("");
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
      return;
    }
    if (
      event.key === "Backspace" &&
      !query &&
      value.length > 0
    ) {
      removeGenre(value[value.length - 1]);
      return;
    }
    if (event.key === "Tab") {
      close();
    }
  };

  const handleQuery = (next: string) => {
    setQuery(next);
    setActiveIndex(0);
    if (!open) openMenu();
  };

  const renderOption = (option: Option, index: number) => {
    const isCustom = option.kind === "custom";
    const name = isCustom ? option.label : option.entry.name;
    const selected = !isCustom && selectedKeys.has(name.toLowerCase());
    const isActive = index === activeIndex;

    return (
      <button
        key={isCustom ? `custom-${name}` : option.entry.name}
        id={`${listId}-${index}`}
        data-option-index={index}
        type="button"
        role="option"
        aria-selected={selected}
        tabIndex={-1}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => choose(index)}
        className={cn(
          "press flex h-10 w-full items-center gap-2 rounded-full px-3.5 text-left text-[12.5px]",
          selected
            ? "bg-primary/15 text-on-surface"
            : isActive
              ? "bg-white/8 text-on-surface"
              : "text-on-surface-variant hover:bg-white/5 hover:text-on-surface",
        )}
      >
        {isCustom ? (
          <Plus size={13} className="shrink-0 text-on-surface-variant/60" />
        ) : null}
        <span className="min-w-0 flex-1 truncate">
          {isCustom ? `Add “${name}”` : name}
        </span>
        {selected ? (
          <Check size={13} className="shrink-0 text-primary" />
        ) : null}
      </button>
    );
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div
        onClick={() => {
          inputRef.current?.focus();
          openMenu();
        }}
        className={cn(
          "flex min-h-12 w-full flex-wrap items-center gap-1.5 rounded-[20px] border border-outline-variant/70 bg-surface-container-high px-3 py-2 transition-all",
          open
            ? "border-primary bg-surface-container-highest ring-4 ring-primary/12"
            : "hover:border-outline focus-within:border-primary focus-within:bg-surface-container-highest focus-within:ring-4 focus-within:ring-primary/12",
        )}
      >
        <Search
          size={13}
          className="ml-0.5 shrink-0 text-on-surface-variant/40"
        />
        {value.map((genre) => (
          <span
            key={genre}
            className="inline-flex items-center gap-1 rounded-full bg-secondary-container py-1 pl-2.5 pr-1.5 text-[11px] font-medium text-on-secondary-container"
          >
            {genre}
            <button
              type="button"
              aria-label={`Remove ${genre}`}
              onClick={(event) => {
                event.stopPropagation();
                removeGenre(genre);
              }}
              className="grid h-4 w-4 place-items-center rounded-full text-on-secondary-container/60 transition-colors hover:bg-white/10 hover:text-on-secondary-container"
            >
              <X size={10} />
            </button>
          </span>
        ))}

        <input
          ref={inputRef}
          value={query}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="Search or add album genres"
          aria-activedescendant={
            open && options[activeIndex] ? `${listId}-${activeIndex}` : undefined
          }
          onChange={(event) => handleQuery(event.target.value)}
          onFocus={() => openMenu()}
          onKeyDown={onKeyDown}
          placeholder={value.length ? "Add a genre…" : "Search genres…"}
          className="h-7 min-w-[120px] flex-1 bg-transparent px-1 text-[12px] text-on-surface outline-none placeholder:text-on-surface-variant/45"
        />

        <button
          type="button"
          aria-label={open ? "Close genre list" : "Open genre list"}
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation();
            if (open) {
              close();
            } else {
              inputRef.current?.focus();
              openMenu();
            }
          }}
          className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-on-surface-variant/50 transition-colors hover:bg-white/8 hover:text-on-surface"
        >
          <ChevronDown
            size={14}
            className={cn(
              "transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </button>
      </div>

      {open ? (
        <div
          className={cn(
            "dropdown-enter absolute left-0 right-0 z-50 overflow-hidden rounded-[24px] bg-surface-container-highest p-2 shadow-m3-3 ring-1 ring-white/5",
            placement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
          onClick={(event) => event.stopPropagation()}
        >
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Genres"
            className="max-h-[320px] overflow-y-auto"
          >
            {grouped
              ? GENRE_FAMILIES.map((family) => {
                  const entries = matches.filter(
                    (entry) => entry.family === family,
                  );
                  if (entries.length === 0) return null;
                  return (
                    <div key={family}>
                      <p className="px-2.5 pb-1 pt-2.5 text-[10.5px] font-semibold text-on-surface-variant/45">
                        {family}
                      </p>
                      {entries.map((entry) => (
                        <div key={entry.name}>
                          {renderOption(
                            { kind: "genre", entry },
                            optionIndexByName.get(entry.name.toLowerCase()) ?? 0,
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })
              : options.map((option, index) => renderOption(option, index))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
