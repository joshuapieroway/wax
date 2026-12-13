import { useEffect, useRef, useState } from "react";
import {
  ChartNoAxesColumnIncreasing,
  Disc3,
  LibraryBig,
  ListMusic,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import type { Album, View } from "../types";
import { cn } from "../lib/utils";
import { Button, IconButton } from "./ui";
import { SearchSuggestions } from "./SearchSuggestions";

interface TopBarProps {
  albums: Album[];
  view: View;
  search: string;
  onSearch: (value: string) => void;
  onPickAlbum: (albumId: string) => void;
  onPickTrack: (albumId: string, trackId: string) => void;
  onAdd: () => void;
  onSettings: () => void;
  onNavigate: (view: View) => void;
  /** True on album pages, where a wash sits behind the shell. */
  overWash?: boolean;
}

const navItems = [
  { name: "library" as const, label: "Library", icon: LibraryBig },
  { name: "songs" as const, label: "Songs", icon: ListMusic },
  { name: "stats" as const, label: "Insights", icon: ChartNoAxesColumnIncreasing },
];

export function TopBar({
  albums,
  view,
  search,
  onSearch,
  onPickAlbum,
  onPickTrack,
  onAdd,
  onSettings,
  onNavigate,
  overWash = false,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);

  // M3 top app bar: flat against the page at rest, tonal glass once content
  // starts moving underneath it.
  useEffect(() => {
    const scroller = headerRef.current?.closest("main");
    if (!scroller) return;
    const onScroll = () => setScrolled(scroller.scrollTop > 6);
    onScroll();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
      if (event.key === "/" && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header
      ref={headerRef}
      className={cn(
        "sticky top-0 z-30 shrink-0 border-b pt-[var(--safe-top)] transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300",
        scrolled
          ? "border-white/[0.07] bg-surface/68 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.95)] backdrop-blur-2xl backdrop-saturate-150"
          : overWash
            ? "border-transparent bg-transparent"
            : "border-transparent bg-surface",
      )}
    >
      {overWash && !scrolled ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-surface/55 via-surface/20 to-transparent"
        />
      ) : null}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary/55 to-transparent transition-opacity duration-300",
          scrolled ? "opacity-100" : "opacity-0",
        )}
      />
      <div className="flex h-[72px] items-center gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate({ name: "library" })}
          className="group flex shrink-0 items-center gap-2.5"
          aria-label="Wax home"
        >
          <span className="relative grid h-9 w-9 place-items-center rounded-full bg-primary text-on-primary transition-transform duration-300 group-hover:rotate-12">
            <Disc3 size={18} strokeWidth={2.4} />
            <span className="absolute inset-[6px] rounded-full border border-on-primary/20" />
          </span>
          <span className="font-display text-[21px] font-extrabold leading-none tracking-[-0.06em] text-on-surface">
            wax<span className="text-primary">.</span>
          </span>
        </button>

        <nav className="ml-2 hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const selected =
              view.name === item.name ||
              (item.name === "library" &&
                (view.name === "album" ||
                  view.name === "edit" ||
                  view.name === "create"));
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => onNavigate({ name: item.name })}
                aria-current={selected ? "page" : undefined}
                className={cn(
                  "press flex h-10 items-center gap-2 rounded-full px-4 text-[12.5px] font-medium tracking-[0.01em]",
                  selected
                    ? "bg-secondary-container font-semibold text-on-secondary-container"
                    : "text-on-surface-variant/70 hover:bg-white/5 hover:text-on-surface",
                )}
              >
                <Icon
                  size={15}
                  strokeWidth={selected ? 2.3 : 1.9}
                  className={
                    selected ? "text-on-secondary-container" : "text-on-surface-variant/55"
                  }
                />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-2">
          <div className="relative min-w-0">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant/50"
            />
            <input
              ref={inputRef}
              type="search"
              value={search}
              onChange={(event) => {
                onSearch(event.target.value);
                setSuggestOpen(true);
              }}
              onFocus={() => {
                if (search.trim()) setSuggestOpen(true);
              }}
              onBlur={() => {
                // Let a suggestion row's click land before closing.
                window.setTimeout(() => setSuggestOpen(false), 120);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSuggestOpen(false);
              }}
              placeholder="Search"
              aria-label="Search albums and songs"
              className={cn(
                "h-11 w-[132px] rounded-full border border-transparent bg-surface-container-high pl-10 pr-9 text-[12.5px] leading-[44px] text-on-surface outline-none transition-all placeholder:text-on-surface-variant/40 sm:w-[220px] sm:pr-16",
                "hover:bg-surface-container-highest focus:w-[176px] focus:border-primary/45 focus:bg-surface-container-highest focus:ring-4 focus:ring-primary/12 sm:focus:w-[300px]",
                "[&::-webkit-search-cancel-button]:hidden",
              )}
            />
            {search ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  onSearch("");
                  inputRef.current?.focus();
                }}
                className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-on-surface-variant hover:bg-white/8 hover:text-on-surface"
              >
                <X size={14} />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden h-5 -translate-y-1/2 items-center justify-center gap-0.5 rounded border border-white/10 bg-white/[0.04] px-1.5 font-sans text-[10px] font-semibold text-on-surface-variant/60 sm:inline-flex">
                <span className="text-[11px] leading-none">⌘</span>
                <span className="leading-none">K</span>
              </kbd>
            )}

            {suggestOpen && search.trim() ? (
              <SearchSuggestions
                albums={albums}
                query={search}
                onPickAlbum={(albumId) => {
                  setSuggestOpen(false);
                  onPickAlbum(albumId);
                }}
                onPickTrack={(albumId, trackId) => {
                  setSuggestOpen(false);
                  onPickTrack(albumId, trackId);
                }}
              />
            ) : null}
          </div>

          <IconButton
            label="Settings"
            onClick={onSettings}
            variant="tonal"
            className="hidden h-10 w-10 lg:grid"
          >
            <Settings size={16} />
          </IconButton>

          <Button
            variant="filled"
            size="sm"
            icon={<Plus size={15} />}
            onClick={onAdd}
            className="h-11 px-4 sm:h-10 sm:px-4"
          >
            <span className="hidden sm:inline">Add album</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
