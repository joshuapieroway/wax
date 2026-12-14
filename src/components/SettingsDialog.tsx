import { useEffect, useRef } from "react";
import { Disc3, X } from "lucide-react";
import type { Album } from "../types";
import type { WaxThemeId } from "../lib/theme";
import { cn, plural } from "../lib/utils";
import { IconButton } from "./ui";
import {
  SETTINGS_GROUPS,
  SettingsSearchField,
  SettingsSectionContent,
  useSettingsBrowser,
} from "./settings";

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  albums: Album[];
  reduceMotion: boolean;
  onReduceMotionChange: (value: boolean) => void;
  showAlbumDetails: boolean;
  onShowAlbumDetailsChange: (value: boolean) => void;
  systemColors: boolean;
  onSystemColorsChange: (value: boolean) => void;
  themeId: WaxThemeId;
  onThemeChange: (id: WaxThemeId) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  importing?: boolean;
}

export function SettingsDialog({
  open,
  onClose,
  albums,
  reduceMotion,
  onReduceMotionChange,
  showAlbumDetails,
  onShowAlbumDetailsChange,
  systemColors,
  onSystemColorsChange,
  themeId,
  onThemeChange,
  onExport,
  onImport,
  importing = false,
}: SettingsDialogProps) {
  const { setSection, query, setQuery, visibleSections, active } =
    useSettingsBrowser();
  const panelRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const songCount = albums.reduce(
    (total, album) => total + album.tracks.length,
    0,
  );
  const q = query.trim();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(() => panelRef.current?.focus(), 40);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer);
      previous?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSection("appearance");
    }
  }, [open, setQuery, setSection]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:p-6">
      <button
        type="button"
        aria-label="Dismiss settings"
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        tabIndex={-1}
        className="dialog-enter relative z-10 flex h-dvh w-full max-w-[1000px] overflow-hidden bg-surface-container-low shadow-m3-3 outline-none sm:h-[min(760px,calc(100dvh-3rem))] sm:rounded-[28px]"
      >
        <aside className="hidden w-[232px] shrink-0 flex-col border-r border-white/5 bg-surface p-3 sm:flex">
          <SettingsSearchField
            value={query}
            onChange={setQuery}
            placeholder="Search settings…"
          />

          <nav
            aria-label="Settings sections"
            className="mt-4 min-h-0 flex-1 overflow-y-auto"
          >
            {SETTINGS_GROUPS.map((group) => {
              const items = visibleSections.filter(
                (item) => item.group === group,
              );
              if (items.length === 0) return null;
              return (
                <div key={group} className="mb-4">
                  <p className="px-2 pb-1.5 text-[10.5px] font-medium text-on-surface-variant/40">
                    {group}
                  </p>
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const selected = active?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={selected ? "page" : undefined}
                          onClick={() => setSection(item.id)}
                          className={cn(
                            "press flex h-10 w-full items-center gap-2.5 rounded-full px-3.5 text-left text-[12.5px] font-medium",
                            selected
                              ? "bg-primary-container font-semibold text-on-primary-container"
                              : "text-on-surface-variant/65 hover:bg-white/5 hover:text-on-surface",
                          )}
                        >
                          <Icon
                            size={15}
                            strokeWidth={selected ? 2.2 : 1.9}
                            className={
                              selected
                                ? "text-on-primary-container"
                                : "text-on-surface-variant/50"
                            }
                          />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>

          <div className="mt-2 flex items-center gap-2.5 rounded-[20px] bg-surface-container-high p-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-on-primary">
              <Disc3 size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-on-surface">
                Local library
              </p>
              <p className="truncate text-[10.5px] text-on-surface-variant/50">
                {plural(albums.length, "album")} · {plural(songCount, "song")}
              </p>
            </div>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-4 px-5 pb-1 pt-[calc(1.25rem+var(--safe-top))] sm:px-8 sm:pt-7">
            <div className="min-w-0">
              <h2 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] text-on-surface">
                {active?.label ?? "No results"}
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-on-surface-variant/60">
                {q
                  ? `${visibleSections.length} section${visibleSections.length === 1 ? "" : "s"} matching “${q}”`
                  : active?.description}
              </p>
            </div>
            <IconButton label="Close settings" size="sm" onClick={onClose}>
              <X size={17} />
            </IconButton>
          </div>

          <div className="px-5 pt-3 sm:hidden">
            <SettingsSearchField
              value={query}
              onChange={setQuery}
              placeholder="Search settings…"
            />
            <div className="mt-2 flex gap-1 overflow-x-auto pb-1 [mask-image:linear-gradient(to_right,black_90%,transparent)]">
              {visibleSections.map((item) => {
                const Icon = item.icon;
                const selected = active?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={selected ? "page" : undefined}
                    onClick={() => setSection(item.id)}
                    className={cn(
                      "press flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-medium",
                      selected
                        ? "bg-secondary-container font-semibold text-on-secondary-container"
                        : "bg-surface-container-high text-on-surface-variant/60 hover:text-on-surface",
                    )}
                  >
                    <Icon size={13} />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(7rem+var(--safe-bottom))] pt-5 sm:px-8 sm:pb-8 sm:pt-6">
            {active ? (
              <SettingsSectionContent
                id={active.id}
                albums={albums}
                reduceMotion={reduceMotion}
                onReduceMotionChange={onReduceMotionChange}
                showAlbumDetails={showAlbumDetails}
                onShowAlbumDetailsChange={onShowAlbumDetailsChange}
                systemColors={systemColors}
                onSystemColorsChange={onSystemColorsChange}
                themeId={themeId}
                onThemeChange={onThemeChange}
                onExport={onExport}
                onImport={onImport}
                importing={importing}
                fileInput={fileInputRef}
              />
            ) : (
              <div className="rounded-[24px] bg-surface-container-high px-5 py-12 text-center">
                <p className="text-[13px] font-medium text-on-surface">
                  No settings found
                </p>
                <p className="mt-1 text-[11.5px] text-on-surface-variant/55">
                  Try a different word, like “accent” or “export”.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
