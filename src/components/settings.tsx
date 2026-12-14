import { useCallback, useEffect, useState, type ReactNode, type RefObject } from "react";
import {
  Check,
  Download,
  HardDrive,
  Info,
  Laptop,
  Loader2,
  Palette,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Upload,
  X,
} from "lucide-react";
import type { Album } from "../types";
import { cn, plural } from "../lib/utils";
import { WAX_THEMES, type WaxThemeId } from "../lib/theme";
import {
  discoverHosts,
  ensureLocalNetworkPermission,
  hostStatus,
  isAndroidApp,
  pairHost,
  readPeers,
  startHost,
  stopHost,
  syncNow,
  writePeers,
  type DiscoveredHost,
  type HostStatus,
  type PairedPeer,
} from "../lib/sync";
import { isTauriRuntime } from "../lib/utils";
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
    id: "sync",
    label: "Sync",
    description: "Keep this library in step with another device.",
    group: "Library",
    icon: RefreshCw,
    keywords: [
      "sync",
      "pair",
      "pairing",
      "phone",
      "computer",
      "pc",
      "wifi",
      "wi-fi",
      "lan",
      "network",
      "device",
      "transfer",
      "host",
      "mirror",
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

            <div className="mt-3 grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-8">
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
            description="Load albums from a wax-library.json export. Newer copies win."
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

  if (id === "sync") {
    return (
      <div className="space-y-6">
        {!isTauriRuntime() ? (
          <SettingsCard>
            <SettingRow
              label="Sync needs the app"
              description="Pairing and transfers run in the desktop and Android builds of Wax."
            >
              <SettingsValuePill>Desktop / Android</SettingsValuePill>
            </SettingRow>
          </SettingsCard>
        ) : isAndroidApp() ? (
          <PhoneSyncPanel />
        ) : (
          <HostSyncPanel />
        )}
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

function formatSyncTime(value: string | null) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function errorText(reason: unknown) {
  if (typeof reason === "string") return reason;
  if (reason instanceof Error) return reason.message;
  return "Something went wrong.";
}

/** Desktop: host the library on the local network for the phone to pair with. */
function HostSyncPanel() {
  const [status, setStatus] = useState<HostStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setStatus(await hostStatus());
    } catch {
      // The section is only rendered inside the desktop app.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const toggle = async (next: boolean) => {
    setBusy(true);
    setError("");
    try {
      if (next) {
        setStatus(await startHost());
      } else {
        await stopHost();
        await refresh();
      }
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const running = Boolean(status?.running);
  const address = status?.address ? `${status.address}:${status.port}` : "No network";
  const code = status?.code
    ? status.code.replace(/(\d{3})(\d{3})/, "$1 $2")
    : "—";

  return (
    <SettingsCard>
      <SettingRow
        label="Share this library"
        description="Host it on your Wi-Fi so your phone can pair with a code."
      >
        <Switch
          checked={running}
          onChange={(value) => void toggle(value)}
          label="Host this library"
        />
      </SettingRow>

      {running ? (
        <div className="border-t border-white/5 px-4 pb-4 pt-3.5 sm:px-5">
          {status?.code ? (
            <div className="rounded-2xl bg-surface-container-highest/70 px-4 py-3 text-center">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-on-surface-variant/45">
                Pairing code
              </p>
              <p className="mt-1 font-display text-[28px] font-bold leading-none tracking-[0.16em] text-on-surface tabular-nums">
                {code}
              </p>
              <p className="mt-1.5 text-[10.5px] text-on-surface-variant/50">
                New code in {status.codeExpiresIn}s
              </p>
            </div>
          ) : null}

          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] text-on-surface-variant/60">Wi-Fi address</span>
              <span className="truncate font-mono text-[11.5px] text-on-surface tabular-nums">
                {address}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] text-on-surface-variant/60">Paired devices</span>
              <span className="text-[12px] font-medium text-on-surface tabular-nums">
                {status?.paired ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] text-on-surface-variant/60">Last sync</span>
              <span className="text-[12px] text-on-surface-variant/80">
                {formatSyncTime(status?.lastSyncAt ?? null)}
              </span>
            </div>
          </div>

          <p className="mt-3 text-[10.5px] leading-relaxed text-on-surface-variant/45">
            On the phone open Settings → Sync → Find my PC. If it isn’t listed, type
            this address there. Allow TCP 47821 and UDP 47822 through your firewall.
          </p>
        </div>
      ) : null}

      {error ? (
        <p className="border-t border-white/5 px-4 py-3 text-[11.5px] text-error sm:px-5">
          {error}
        </p>
      ) : null}

      {busy ? (
        <div className="flex items-center gap-2 border-t border-white/5 px-4 py-2.5 text-[11px] text-on-surface-variant/55 sm:px-5">
          <Loader2 size={12} className="animate-spin" />
          Working…
        </div>
      ) : null}
    </SettingsCard>
  );
}

/** Phone: find the PC on the same network, pair once, then sync on demand. */
function PhoneSyncPanel() {
  const [peers, setPeers] = useState<PairedPeer[]>(readPeers);
  const [hosts, setHosts] = useState<DiscoveredHost[]>([]);
  const [selected, setSelected] = useState<DiscoveredHost | null>(null);
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [finding, setFinding] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [networkAllowed, setNetworkAllowed] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const remember = (next: PairedPeer[]) => {
    setPeers(next);
    writePeers(next);
  };

  const allowNetwork = async () => {
    const allowed = await ensureLocalNetworkPermission();
    setNetworkAllowed(allowed);
    return allowed;
  };

  useEffect(() => {
    let cancelled = false;
    void ensureLocalNetworkPermission()
      .then((allowed) => {
        if (!cancelled) setNetworkAllowed(allowed);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const target = (selected?.address ?? address.trim()).replace(/\s+/g, "");

  const find = async () => {
    setFinding(true);
    setError("");
    setMessage("");
    try {
      if (!(await allowNetwork())) {
        setError(
          "Allow nearby devices when Android asks, then tap Find my PC again.",
        );
        return;
      }
      const found = await discoverHosts();
      setHosts(found);
      if (found.length === 0) {
        setError(
          "No PC found. Make sure Wax is hosting on the same Wi-Fi, or type its address below.",
        );
      } else if (found.length === 1) {
        setSelected(found[0]);
        setAddress(found[0].address);
      }
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setFinding(false);
    }
  };

  const pair = async () => {
    if (!target) {
      setError("Find your PC or type its address first.");
      return;
    }
    const clean = code.replace(/\s+/g, "");
    if (clean.length !== 6) {
      setError("Enter the 6-digit code shown on the PC.");
      return;
    }
    setPairing(true);
    setError("");
    setMessage("");
    try {
      if (!(await allowNetwork())) {
        setError("Allow nearby devices when Android asks, then tap Pair again.");
        return;
      }
      const paired = await pairHost(target, clean);
      const peer: PairedPeer = {
        name: paired.host || selected?.name || "Computer",
        address: target,
        token: paired.token,
        cursor: 0,
        lastSyncAt: null,
      };
      remember([...peers.filter((entry) => entry.address !== peer.address), peer]);
      setCode("");
      setSelected(null);
      setAddress("");
      setHosts([]);
      setMessage(`Paired with ${peer.name}.`);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setPairing(false);
    }
  };

  const sync = async (peer: PairedPeer) => {
    setSyncing(peer.address);
    setError("");
    setMessage("");
    try {
      if (!(await allowNetwork())) {
        setError("Allow nearby devices when Android asks, then tap Sync now again.");
        return;
      }
      const report = await syncNow(peer.address, peer.token, peer.cursor);
      const stamp = new Date().toISOString();
      remember(
        peers.map((entry) =>
          entry.address === peer.address
            ? { ...entry, lastSyncAt: stamp, cursor: report.cursor }
            : entry,
        ),
      );
      setMessage(
        `Synced — ${plural(report.pulled, "album")} in, ${plural(report.pushed, "album")} out${
          report.deleted ? `, ${plural(report.deleted, "deletion")}` : ""
        }.`,
      );
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSyncing(null);
    }
  };

  return (
    <div className="space-y-6">
      <SettingsCard>
        <SettingRow
          label="Sync with your PC"
          description="Find the computer hosting Wax on this Wi-Fi."
        >
          <Button
            variant="tonal"
            size="sm"
            icon={
              finding ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )
            }
            onClick={() => void find()}
            disabled={finding}
          >
            {finding ? "Searching…" : "Find my PC"}
          </Button>
        </SettingRow>

        {!networkAllowed ? (
          <p className="border-t border-white/5 px-4 py-3 text-[11.5px] leading-relaxed text-on-surface-variant/70 sm:px-5">
            Android needs nearby-device access to reach your PC. Allow it when
            prompted, then tap again. If no prompt appears, enable Nearby devices
            for Wax in Settings → Apps.
          </p>
        ) : null}

        <div className="border-t border-white/5 px-4 pb-4 pt-3.5 sm:px-5">
          {hosts.length > 0 ? (
            <div className="mb-3 space-y-1.5">
              {hosts.map((host) => (
                <button
                  key={host.address}
                  type="button"
                  onClick={() => {
                    setSelected(host);
                    setAddress(host.address);
                    setError("");
                  }}
                  className={cn(
                    "press flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                    target === host.address
                      ? "bg-primary/15 ring-1 ring-primary/35"
                      : "bg-surface-container-highest/60 hover:bg-surface-container-highest",
                  )}
                >
                  <Laptop size={16} className="shrink-0 text-on-surface-variant/60" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-on-surface">
                      {host.name}
                    </span>
                    <span className="block truncate font-mono text-[10.5px] text-on-surface-variant/50">
                      {host.address}
                    </span>
                  </span>
                  {target === host.address ? (
                    <Check size={14} className="text-primary" />
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          <label
            htmlFor="pc-address"
            className="text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant/45"
          >
            PC address
          </label>
          <input
            id="pc-address"
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={address}
            onChange={(event) => {
              setAddress(event.target.value);
              setSelected(null);
            }}
            placeholder="192.168.1.108"
            className="mt-1.5 h-10 w-full rounded-xl border border-white/10 bg-surface-container-highest px-3 font-mono text-[13px] text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/25 focus:border-primary/45 focus:ring-4 focus:ring-primary/12"
          />
          <p className="mt-1 text-[10.5px] leading-relaxed text-on-surface-variant/45">
            Shown on the PC. Use it if your Wi-Fi hides the discovery broadcast.
          </p>

          <div className="mt-3 flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="000000"
              aria-label="Six digit pairing code"
              className="h-10 w-[124px] rounded-xl border border-white/10 bg-surface-container-highest px-3 text-center font-mono text-[15px] tracking-[0.18em] text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/25 focus:border-primary/45 focus:ring-4 focus:ring-primary/12"
            />
            <Button
              variant="filled"
              size="sm"
              onClick={() => void pair()}
              disabled={pairing || code.length !== 6 || target.length === 0}
              icon={
                pairing ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Smartphone size={14} />
                )
              }
            >
              {pairing ? "Pairing…" : "Pair"}
            </Button>
          </div>
        </div>

        {error ? (
          <p className="border-t border-white/5 px-4 py-3 text-[11.5px] leading-relaxed text-error sm:px-5">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="border-t border-white/5 px-4 py-3 text-[11.5px] leading-relaxed text-on-surface-variant/70 sm:px-5">
            {message}
          </p>
        ) : null}
      </SettingsCard>

      <SettingsCard>
        <div className="px-4 py-3.5 sm:px-5">
          <p className="text-[13px] font-medium text-on-surface">Paired PCs</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-on-surface-variant/55">
            Each PC pairs once. Sync sends only what changed since the last run.
          </p>
        </div>

        {peers.length === 0 ? (
          <p className="border-t border-white/5 px-4 py-3.5 text-[11.5px] text-on-surface-variant/45 sm:px-5">
            No PCs paired yet.
          </p>
        ) : (
          peers.map((peer) => (
            <div
              key={peer.address}
              className="flex items-center gap-3 border-t border-white/5 px-4 py-3 sm:px-5"
            >
              <Laptop size={16} className="shrink-0 text-on-surface-variant/55" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-on-surface">
                  {peer.name}
                </p>
                <p className="truncate text-[10.5px] text-on-surface-variant/50">
                  {peer.address} · Last sync {formatSyncTime(peer.lastSyncAt)}
                </p>
              </div>
              <Button
                variant="tonal"
                size="sm"
                onClick={() => void sync(peer)}
                disabled={syncing !== null}
                icon={
                  syncing === peer.address ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <RefreshCw size={14} />
                  )
                }
              >
                {syncing === peer.address ? "Syncing…" : "Sync now"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  remember(peers.filter((entry) => entry.address !== peer.address))
                }
                disabled={syncing !== null}
                aria-label={`Forget ${peer.name}`}
              >
                Forget
              </Button>
            </div>
          ))
        )}
      </SettingsCard>
    </div>
  );
}
