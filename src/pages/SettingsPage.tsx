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
        <p className="text-label-medium uppercase tracking-[0.08em] text-primary">
          Wax
        </p>
        <h1 className="mt-1 font-display text-headline-medium text-on-surface sm:text-headline-large">
          Settings
        </h1>
        <p className="mt-2 text-body-medium text-on-surface-variant sm:mt-3">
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
                  "press state-layer touch-target flex h-8 shrink-0 items-center gap-1.5 rounded-sm border px-3 text-label-large",
                  selected
                    ? "border-transparent bg-secondary-container text-on-secondary-container"
                    : "border-outline text-on-surface-variant hover:text-on-surface",
                )}
              >
                <Icon size={16} />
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
              <h2 className="font-display text-title-large text-on-surface">
                {active.label}
              </h2>
              <span className="text-label-medium uppercase tracking-[0.08em] text-on-surface-variant">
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
          <div className="rounded-md bg-surface-container-high px-5 py-12 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-surface-container-highest text-on-surface-variant">
              <SearchX size={20} />
            </span>
            <p className="mt-4 text-body-large font-medium text-on-surface">
              No settings found
            </p>
            <p className="mt-1 text-body-medium text-on-surface-variant">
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
