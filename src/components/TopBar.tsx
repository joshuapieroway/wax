import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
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
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  // On phones the search collapses to an icon so the bar keeps its space;
  // tapping it opens a search field that spans the whole bar.
  const [searchOpen, setSearchOpen] = useState(false);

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
        focusSearch();
      }
      if (event.key === "/" && !typing) {
        event.preventDefault();
        focusSearch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Desktop has room for the inline field; close the phone overlay if the
  // window grows past the breakpoint.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 640px)");
    const onChange = () => {
      if (media.matches) setSearchOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // Navigation closes the expanded search so the query never stays hidden.
  const searchOpenRef = useRef(false);
  searchOpenRef.current = searchOpen;
  useEffect(() => {
    if (searchOpenRef.current) onSearch("");
    setSearchOpen(false);
    setSuggestOpen(false);
  }, [view.name]);

  useEffect(() => {
    if (!searchOpen) return;
    const frame = window.requestAnimationFrame(() =>
      mobileInputRef.current?.focus(),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [searchOpen]);

  const focusSearch = () => {
    if (window.matchMedia("(min-width: 640px)").matches) {
      inputRef.current?.focus();
      return;
    }
    setSearchOpen(true);
    setSuggestOpen(Boolean(search.trim()));
  };

  const collapseSearch = () => {
    setSearchOpen(false);
    setSuggestOpen(false);
    if (search) onSearch("");
  };

  return (
    <header
      ref={headerRef}
      className={cn(
        "sticky top-0 z-30 shrink-0 border-b pt-[var(--safe-top)] transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300",
        scrolled
          ? "border-outline-variant bg-surface/85 shadow-m3-2 backdrop-blur-2xl backdrop-saturate-150"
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
      {searchOpen ? (
        <div className="search-expand absolute inset-0 z-20 flex items-center bg-surface px-4 pt-[var(--safe-top)]">
          <div className="relative w-full">
            <span className="absolute left-1 top-1/2 z-10 -translate-y-1/2">
              <IconButton label="Close search" size="sm" onClick={collapseSearch}>
                <ArrowLeft size={20} />
              </IconButton>
            </span>
            <input
              ref={mobileInputRef}
              type="search"
              value={search}
              onChange={(event) => {
                onSearch(event.target.value);
                setSuggestOpen(true);
              }}
              onFocus={() => {
                if (search.trim()) setSuggestOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") collapseSearch();
              }}
              enterKeyHint="search"
              placeholder="Search albums and songs"
              aria-label="Search albums and songs"
              className="h-14 w-full rounded-full border border-transparent bg-surface-container-high pl-14 pr-14 text-body-large text-on-surface caret-primary outline-none transition-colors placeholder:text-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary [&::-webkit-search-cancel-button]:hidden"
            />
            {search ? (
              <span className="absolute right-1 top-1/2 -translate-y-1/2">
                <IconButton
                  label="Clear search"
                  size="sm"
                  onClick={() => {
                    onSearch("");
                    mobileInputRef.current?.focus();
                  }}
                >
                  <X size={20} />
                </IconButton>
              </span>
            ) : null}
            {suggestOpen && search.trim() ? (
              <SearchSuggestions
                albums={albums}
                query={search}
                onPickAlbum={(albumId) => {
                  setSuggestOpen(false);
                  setSearchOpen(false);
                  onPickAlbum(albumId);
                }}
                onPickTrack={(albumId, trackId) => {
                  setSuggestOpen(false);
                  setSearchOpen(false);
                  onPickTrack(albumId, trackId);
                }}
              />
            ) : null}
          </div>
        </div>
      ) : null}
      <div
        className={cn(
          "flex h-16 items-center gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8",
          searchOpen && "invisible",
        )}
      >
        <button
          type="button"
          onClick={() => onNavigate({ name: "library" })}
          className="group flex min-h-12 shrink-0 items-center gap-2.5"
          aria-label="Wax home"
        >
          <span className="relative grid h-10 w-10 place-items-center rounded-full bg-primary text-on-primary transition-transform duration-300 group-hover:rotate-12">
            <Disc3 size={20} strokeWidth={2.4} />
            <span className="absolute inset-[6px] rounded-full border border-on-primary/20" />
          </span>
          <span className="font-display text-title-large text-on-surface">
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
                  "press state-layer touch-target flex h-10 items-center gap-2 rounded-full px-4 text-label-large",
                  selected
                    ? "bg-secondary-container text-on-secondary-container"
                    : "text-on-surface-variant hover:text-on-surface",
                )}
              >
                <Icon
                  size={18}
                  strokeWidth={selected ? 2.3 : 1.9}
                  className={selected ? "text-on-secondary-container" : undefined}
                />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-2">
          <IconButton
            label="Search"
            onClick={focusSearch}
            aria-expanded={searchOpen}
            className="sm:hidden"
          >
            <Search size={20} />
          </IconButton>

          <div className="relative hidden min-w-0 sm:block">
            <Search
              size={18}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant"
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
                "h-14 w-[160px] rounded-full border border-transparent bg-surface-container-high pl-12 pr-12 text-body-medium text-on-surface outline-none transition-all placeholder:text-on-surface-variant sm:w-[220px] sm:pr-16",
                "hover:bg-surface-container-highest focus:w-[180px] focus:border-primary focus:bg-surface-container-highest focus:ring-1 focus:ring-primary sm:focus:w-[300px]",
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
                className="press state-layer absolute right-1 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full text-on-surface-variant hover:text-on-surface"
              >
                <X size={18} />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-3 top-1/2 hidden h-6 -translate-y-1/2 items-center justify-center gap-0.5 rounded-sm border border-outline-variant bg-surface-container-highest px-1.5 font-sans text-label-medium text-on-surface-variant sm:inline-flex">
                <span className="leading-none">⌘</span>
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
            className="hidden lg:grid"
          >
            <Settings size={20} />
          </IconButton>

          <Button
            variant="filled"
            size="sm"
            icon={<Plus size={18} />}
            onClick={onAdd}
          >
            <span className="hidden sm:inline">Add album</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
