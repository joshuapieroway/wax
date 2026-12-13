import { useState, type ReactNode, type RefObject } from "react";
import {
  Check,
  Download,
  HardDrive,
  Info,
  Palette,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import type { Album } from "../types";
import { cn, plural } from "../lib/utils";
import { WAX_THEMES, type WaxThemeId } from "../lib/theme";
import { Button, Switch } from "./ui";

export const SETTINGS_SECTIONS = [
  {
    id: "appearance",
    label: "Appearance",
    description: "Choose how Wax looks and feels.",
    group: "Interface",
    icon: Palette,
    keywords: [
      "accent",
      "color",
      "colour",
      "swatch",
      "palette",
      "custom",
      "system",
      "material you",
      "wallpaper",
      "pixel",
      "dynamic",
      "album details",
      "details",
      "panel",
      "glow",
      "theme",
      "dark",
    ],
  },
  {
    id: "playback",
    label: "Playback",
    description: "Tune how scores and ratings behave.",
    group: "Player",
    icon: SlidersHorizontal,
    keywords: [
      "animate",
      "animation",
      "motion",
      "score",
      "reveal",
      "rating",
      "scale",
      "count",
    ],
  },
  {
    id: "library",
    label: "Library",
    description: "Manage the records stored on this device.",
    group: "Library",
    icon: HardDrive,
    keywords: [
      "albums",
      "songs",
      "export",
      "import",
      "backup",
      "restore",
      "json",
      "storage",
      "library",
      "device",
      "local",
    ],
  },
  {
    id: "about",
    label: "About",
    description: "Details about this build of Wax.",
    group: "Application",
    icon: Info,
    keywords: ["about", "version", "build", "accent", "scale", "credits"],
  },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

export const SETTINGS_GROUPS = [
  "Interface",
  "Player",
  "Library",
  "Application",
] as const;

/** Section + search state shared by the desktop dialog and the mobile page. */
export function useSettingsBrowser() {
  const [section, setSection] = useState<SettingsSectionId>("appearance");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const visibleSections = SETTINGS_SECTIONS.filter((item) => {
    if (!q) return true;
    return `${item.label} ${item.description} ${item.keywords.join(" ")}`
      .toLowerCase()
      .includes(q);
  });

  const active =
    visibleSections.find((item) => item.id === section) ??
    visibleSections[0] ??
    null;

  return {
    section,
    setSection,
    query,
    setQuery,
    visibleSections,
    active,
  };
}

interface SettingsSectionContentProps {
  id: SettingsSectionId;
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
  fileInput: RefObject<HTMLInputElement | null>;
}

export function SettingsSectionContent({
  id,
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
  fileInput,
}: SettingsSectionContentProps) {
  const songCount = albums.reduce(
    (total, album) => total + album.tracks.length,
    0,
  );
  const activeTheme =
    WAX_THEMES.find((theme) => theme.id === themeId) ?? WAX_THEMES[0];

  if (id === "appearance") {
    return (
      <div className="space-y-6">
        <SettingsCard>
          <SettingRow
            label="System colors"
            description="Follow the Material You palette your wallpaper gives the phone."
          >
            <Switch
              checked={systemColors}
              onChange={onSystemColorsChange}
              label="Use system colors"
            />
          </SettingRow>

          <div className="border-t border-white/5 px-4 pb-4 pt-3.5 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-on-surface">
                  Color theme
                </p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-on-surface-variant/55">
                  Pick a palette. Choosing one turns System colors off.
                </p>
              </div>
              <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-surface-container-highest px-2.5 text-[10.5px] font-medium text-on-surface-variant">
                {systemColors ? "Material You" : activeTheme.name}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-7">
              {WAX_THEMES.map((theme) => {
                const selected = !systemColors && theme.id === themeId;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    aria-label={`Use ${theme.name} theme`}
                    aria-pressed={selected}
                    onClick={() => onThemeChange(theme.id)}
                    className="press group flex flex-col items-center gap-1.5 rounded-2xl py-1 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    <span
                      className={cn(
                        "grid h-10 w-10 place-items-center rounded-full ring-1 ring-white/10 transition-all duration-200 group-hover:scale-105",
                        selected &&
                          "ring-2 ring-on-surface ring-offset-2 ring-offset-surface-container-high",
                      )}
                      style={{
                        background: `linear-gradient(145deg, ${theme.accent} 0%, ${theme.secondary} 55%, ${theme.tertiary} 100%)`,
                      }}
                    >
                      {selected ? (
                        <Check
                          size={15}
                          strokeWidth={3}
                          className="text-black/65"
                        />
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        "text-[10px] font-medium",
                        selected
                          ? "text-on-surface"
                          : "text-on-surface-variant/55",
                      )}
                    >
                      {theme.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </SettingsCard>

        <section>
          <SettingsSectionHeading>Album pages</SettingsSectionHeading>
          <SettingsCard>
            <SettingRow
              label="Album details panel"
              description="Show the score spread, notes and record details."
            >
              <Switch
                checked={showAlbumDetails}
                onChange={onShowAlbumDetailsChange}
                label="Show album details panel"
              />
            </SettingRow>
          </SettingsCard>
        </section>
      </div>
    );
  }

  if (id === "playback") {
    return (
      <div className="space-y-6">
        <SettingsCard>
          <SettingRow
            label="Animate score reveal"
            description="Count a saved album score up from 1.0 when you open it."
          >
            <Switch
              checked={!reduceMotion}
              onChange={(value) => onReduceMotionChange(!value)}
              label="Animate score reveal"
            />
          </SettingRow>
          <SettingRow
            label="Rating scale"
            description="Album and song scores run from 1.0 to 10.0."
          >
            <SettingsValuePill>1.0 – 10.0</SettingsValuePill>
          </SettingRow>
        </SettingsCard>
      </div>
    );
  }

  if (id === "library") {
    return (
      <div className="space-y-6">
        <SettingsCard>
          <SettingRow
            label="On this device"
            description={`${plural(albums.length, "album")} · ${plural(songCount, "song")}`}
          >
            <Button
              variant="tonal"
              size="sm"
              icon={<Download size={14} />}
              onClick={onExport}
              disabled={albums.length === 0}
            >
              Export
            </Button>
          </SettingRow>
          <SettingRow
            label="Import library"
            description="Load albums from a wax-library.json export. Replaces what is on this device."
          >
            <Button
              variant="ghost"
              size="sm"
              icon={<Upload size={14} />}
              onClick={() => fileInput.current?.click()}
              disabled={importing}
            >
              {importing ? "Importing…" : "Import"}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) onImport(file);
              }}
            />
          </SettingRow>
        </SettingsCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SettingsCard>
        <SettingRow label="Theme">
          <SettingsValueText>
            {systemColors ? "Material You" : activeTheme.name}
          </SettingsValueText>
        </SettingRow>
        <SettingRow label="Rating scale">
          <SettingsValueText className="tabular-nums">1.0 – 10.0</SettingsValueText>
        </SettingRow>
        <SettingRow label="Version">
          <SettingsValueText className="tabular-nums">0.1.0</SettingsValueText>
        </SettingRow>
      </SettingsCard>
    </div>
  );
}

export function SettingsSearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative">
      <Search
        size={14}
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant/45"
      />
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 w-full rounded-full border border-transparent bg-surface-container-high pl-9 pr-9 text-[12.5px] text-on-surface outline-none transition-all placeholder:text-on-surface-variant/40 hover:bg-surface-container-highest focus:border-primary/40 focus:bg-surface-container-highest focus:ring-4 focus:ring-primary/10"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear settings search"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-on-surface-variant/50 transition-colors hover:bg-white/8 hover:text-on-surface"
        >
          <X size={12} />
        </button>
      ) : null}
    </div>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[24px] bg-surface-container-high">
      {children}
    </div>
  );
}

export function SettingsSectionHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-2.5 px-0.5 text-[12px] font-semibold text-on-surface-variant/65">
      {children}
    </h3>
  );
}

export function SettingRow({
  label,
  description,
  children,
  stackOnMobile = false,
}: {
  label: string;
  description?: string;
  children: ReactNode;
  stackOnMobile?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex gap-4 px-4 py-3.5 sm:px-5",
        stackOnMobile
          ? "flex-col items-start sm:flex-row sm:items-center sm:justify-between"
          : "items-center justify-between",
      )}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-on-surface">{label}</p>
        {description ? (
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-on-surface-variant/55">
            {description}
          </p>
        ) : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsValuePill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-7 items-center rounded-full bg-white/6 px-2.5 text-[11px] font-medium tabular-nums text-on-surface-variant">
      {children}
    </span>
  );
}

export function SettingsValueText({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("text-[12px] font-medium text-on-surface", className)}>
      {children}
    </span>
  );
}
