import { useRef } from "react";
import { SearchX } from "lucide-react";
import type { Album } from "../types";
import type { WaxThemeId } from "../lib/theme";
import { cn } from "../lib/utils";
import {
  SettingsSearchField,
  SettingsSectionContent,
  useSettingsBrowser,
} from "../components/settings";

interface SettingsPageProps {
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

/** The mobile Settings destination: a normal page in the tab shell. */
export function SettingsPage({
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
}: SettingsPageProps) {
  const { setSection, query, setQuery, visibleSections, active } =
    useSettingsBrowser();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const q = query.trim();

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 pb-[calc(6rem+var(--safe-bottom))] pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-9">
      <div className="fade-up">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary/80">
          Wax
        </p>
        <h1 className="mt-1 font-display text-[34px] font-bold leading-none tracking-[-0.04em] text-on-surface sm:text-[40px]">
          Settings
        </h1>
        <p className="mt-2 text-[13px] text-on-surface-variant/65 sm:mt-3">
          How Wax looks and where your library lives.
        </p>
      </div>

      <div className="mt-6">
        <SettingsSearchField
          value={query}
          onChange={setQuery}
          placeholder="Search settings…"
        />
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 [mask-image:linear-gradient(to_right,black_92%,transparent)]">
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
                  "press flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[12px] font-medium",
                  selected
                    ? "bg-secondary-container font-semibold text-on-secondary-container"
                    : "bg-surface-container-high text-on-surface-variant/60 hover:bg-surface-container-highest hover:text-on-surface",
                )}
              >
                <Icon size={14} />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6">
        {active ? (
          <section>
            <div className="mb-3 flex items-baseline justify-between gap-3 px-0.5">
              <h2 className="font-display text-[18px] font-bold tracking-tight text-on-surface">
                {active.label}
              </h2>
              <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-on-surface-variant/35">
                {active.group}
              </span>
            </div>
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
          </section>
        ) : (
          <div className="rounded-[24px] bg-surface-container-high px-5 py-12 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-surface-container-highest text-on-surface-variant/55">
              <SearchX size={20} />
            </span>
            <p className="mt-4 text-[13px] font-medium text-on-surface">
              No settings found
            </p>
            <p className="mt-1 text-[11.5px] text-on-surface-variant/55">
              {q
                ? `Nothing matches “${q}”. Try “accent” or “export”.`
                : "Try a different word, like “accent” or “export”."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
