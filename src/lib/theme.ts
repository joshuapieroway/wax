const DEFAULT_ACCENT = "#a9f5d0";

/** A curated accent palette, applied through the same roles as Material You. */
export interface WaxTheme {
  id: string;
  name: string;
  accent: string;
  secondary: string;
  tertiary: string;
}

export const WAX_THEMES = [
  { id: "mint", name: "Mint", accent: "#a9f5d0", secondary: "#b5b5bd", tertiary: "#c2f7e0" },
  { id: "sky", name: "Sky", accent: "#a8c7fa", secondary: "#b9c7e4", tertiary: "#c8c0f0" },
  { id: "violet", name: "Violet", accent: "#cda6ff", secondary: "#c9bce8", tertiary: "#f0b6d4" },
  { id: "rose", name: "Rose", accent: "#ffb3c0", secondary: "#e7bcc4", tertiary: "#f3c3a2" },
  { id: "amber", name: "Amber", accent: "#f3c77e", secondary: "#d9c5a7", tertiary: "#c5e2a9" },
  { id: "lagoon", name: "Lagoon", accent: "#8bd5e8", secondary: "#a6c8ce", tertiary: "#b4c7f5" },
  { id: "coral", name: "Coral", accent: "#ffb4a2", secondary: "#e9b8b0", tertiary: "#f0c7a6" },
  { id: "graphite", name: "Graphite", accent: "#d4d4dc", secondary: "#b7b7c0", tertiary: "#e8e8ee" },
] as const satisfies readonly WaxTheme[];

export type WaxThemeId = (typeof WAX_THEMES)[number]["id"];
export type WaxThemeChoice = "system" | WaxThemeId;

export const WAX_THEME_IDS = WAX_THEMES.map((theme) => theme.id) as WaxThemeId[];
export const COLOR_MODE_KEY = "wax.color-mode";
export const COLOR_THEME_KEY = "wax.color-theme";

/** The saved appearance choice, read before React boots to avoid a flash. */
export function readWaxThemeChoice(): WaxThemeChoice {
  try {
    if (localStorage.getItem(COLOR_MODE_KEY) === "custom") {
      const stored = localStorage.getItem(COLOR_THEME_KEY);
      const theme = WAX_THEMES.find((entry) => entry.id === stored);
      return theme?.id ?? WAX_THEMES[0].id;
    }
  } catch {
    // Fall through to system colors.
  }
  return "system";
}

/** The Material You role colors the Android shell reads from the wallpaper. */
export interface WaxPalette {
  accent: string;
  secondary?: string;
  tertiary?: string;
  surface?: string;
  surfaceDim?: string;
  surfaceBright?: string;
  surfaceContainerLowest?: string;
  surfaceContainerLow?: string;
  surfaceContainer?: string;
  surfaceContainerHigh?: string;
  surfaceContainerHighest?: string;
  onSurface?: string;
  onSurfaceVariant?: string;
  inverseSurface?: string;
  inverseOnSurface?: string;
  outline?: string;
  outlineVariant?: string;
}

let systemPalette: WaxPalette | null = null;

interface SystemThemeWindow extends Window {
  __waxSystemPalette?: WaxPalette;
  __waxSystemAccent?: string;
  __waxSystemAccent2?: string;
  __waxSystemAccent3?: string;
  applyWaxSystemTheme?: (
    palette: WaxPalette | string,
    secondary?: string,
    tertiary?: string,
  ) => void;
}

function adoptPalette(
  value: WaxPalette | string | null | undefined,
  secondary?: string,
  tertiary?: string,
): boolean {
  let palette: WaxPalette | null = null;
  if (typeof value === "string") {
    const accent = normalizeAccent(value);
    if (!accent) return false;
    palette = { accent, secondary, tertiary };
  } else if (value && normalizeAccent(value.accent)) {
    palette = value;
  }
  if (!palette) return false;
  systemPalette = palette;
  return true;
}

/**
 * Installs the bridge the Android shell calls with the Material You palette.
 * Safe to call more than once; the native side may inject before or after the
 * React bundle boots.
 */
export function installSystemThemeBridge() {
  if (typeof window === "undefined") return;
  const bridge = window as SystemThemeWindow;

  adoptPalette(bridge.__waxSystemPalette);
  if (!systemPalette && bridge.__waxSystemAccent) {
    adoptPalette(
      bridge.__waxSystemAccent,
      bridge.__waxSystemAccent2,
      bridge.__waxSystemAccent3,
    );
  }

  bridge.applyWaxSystemTheme = (palette, secondary, tertiary) => {
    if (!adoptPalette(palette, secondary, tertiary)) return;
    window.dispatchEvent(new CustomEvent("wax:system-colors"));
  };
}

/**
 * The Wax canvas: a low-chroma surface stack. On Android the stack is the
 * wallpaper's Material You neutral palette; elsewhere it falls back to a
 * near-black canvas tinted by the accent.
 */
const base = {
  surface: "#0a0a0b",
  surfaceDim: "#070708",
  panel: "#111113",
  raised: "#17171a",
  hover: "#202024",
  line: "#2b2b30",
  lineSoft: "#1d1d21",
  ink: "#f5f5f6",
  inkSecondary: "#b5b5bd",
  inkMuted: "#77777f",
  error: "#ff8f8f",
  errorBright: "#ffd4d4",
} as const;

function normalizeAccent(value: string | null | undefined): string | null {
  if (!value) return null;
  const hex = value.trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const value = hex.trim().replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function luminance(hex: string) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mix(color: string, baseColor: string, amount: number) {
  return `color-mix(in srgb, ${color} ${amount}%, ${baseColor})`;
}

function lighten(color: string, amount: number) {
  return mix("#ffffff", color, amount);
}

/** Rotates a hex colour's hue, giving the palette an expressive second hue. */
function rotateHue(hex: string, degrees: number) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const [r, g, b] = rgb.map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        h = ((g - b) / d) % 6;
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
    }
    h *= 60;
  }
  const hue = (h + degrees + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r2, g2, b2] =
    hue < 60
      ? [c, x, 0]
      : hue < 120
        ? [x, c, 0]
        : hue < 180
          ? [0, c, x]
          : hue < 240
            ? [0, x, c]
            : hue < 300
              ? [x, 0, c]
              : [c, 0, x];
  const toHex = (channel: number) =>
    Math.round((channel + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r2)}${toHex(g2)}${toHex(b2)}`;
}

/**
 * Text that sits on a filled accent. Light accents get a deep tint of their own
 * hue instead of flat black, so the controls keep their contrast.
 */
function onColor(hex: string) {
  // Contrast parity: dark text wins above the luminance where white and black
  // reach the same ratio (~0.18), matching M3's tone-20-on-tone-80 pairs.
  return luminance(hex) > 0.18 ? mix(hex, "#05080a", 14) : "#f5faf8";
}

function applyPalette(palette?: WaxPalette | null) {
  const root = document.documentElement;
  const set = (name: string, value: string) => root.style.setProperty(name, value);
  const accent = normalizeAccent(palette?.accent) ?? DEFAULT_ACCENT;
  const accentBright = lighten(accent, 34);
  // Expressive palettes stay tonal: fallback neutrals pick up a trace of the
  // accent so every surface feels part of the same family.
  const tint = (baseColor: string, amount: number) => mix(accent, baseColor, amount);
  const resolve = (value: string | undefined, fallback: string) =>
    normalizeAccent(value) ?? fallback;

  const surface = resolve(palette?.surface, base.surface);
  const surfaceDim = resolve(palette?.surfaceDim, base.surfaceDim);
  const surfaceContainerLowest = resolve(
    palette?.surfaceContainerLowest,
    tint(base.surfaceDim, 3),
  );
  const surfaceContainerLow = resolve(
    palette?.surfaceContainerLow,
    tint(mix(base.panel, base.surfaceDim, 55), 5),
  );
  const surfaceContainer = resolve(palette?.surfaceContainer, tint(base.panel, 6));
  const surfaceContainerHigh = resolve(
    palette?.surfaceContainerHigh,
    tint(base.raised, 8),
  );
  const surfaceContainerHighest = resolve(
    palette?.surfaceContainerHighest,
    tint(base.hover, 11),
  );
  const surfaceBright = resolve(
    palette?.surfaceBright,
    tint(mix(base.ink, base.surface, 16), 9),
  );
  const onSurface = resolve(palette?.onSurface, base.ink);
  const onSurfaceVariant = resolve(palette?.onSurfaceVariant, base.inkSecondary);
  const inverseSurface = resolve(palette?.inverseSurface, base.ink);
  const inverseOnSurface = resolve(palette?.inverseOnSurface, surface);
  // Pixel's accent2/accent3 become the secondary and tertiary roles; on the
  // web we derive a harmonious third hue from the accent instead.
  const secondary = normalizeAccent(palette?.secondary) ?? base.inkSecondary;
  const tertiary = normalizeAccent(palette?.tertiary) ?? rotateHue(accent, 46);
  // Outline boundaries need 3:1 against the surface; outline-variant stays a
  // quiet divider color on the same tonal family.
  const outline = resolve(palette?.outline, mix(secondary, surface, 42));
  const outlineVariant = resolve(palette?.outlineVariant, mix(secondary, surface, 16));

  set("--color-surface", surface);
  set("--color-surface-dim", surfaceDim);
  set("--color-surface-container-lowest", surfaceContainerLowest);
  set("--color-surface-container-low", surfaceContainerLow);
  set("--color-surface-container", surfaceContainer);
  set("--color-surface-container-high", surfaceContainerHigh);
  set("--color-surface-container-highest", surfaceContainerHighest);
  set("--color-surface-bright", surfaceBright);

  set("--color-on-surface", onSurface);
  set("--color-on-surface-variant", onSurfaceVariant);
  set("--color-inverse-surface", inverseSurface);
  set("--color-inverse-on-surface", inverseOnSurface);

  set("--color-outline", outline);
  set("--color-outline-variant", outlineVariant);

  set("--color-primary", accent);
  set("--color-on-primary", onColor(accent));
  set("--color-primary-container", mix(accent, surface, 22));
  set("--color-on-primary-container", accentBright);
  set("--color-primary-fixed", accentBright);
  set("--color-primary-fixed-dim", accent);
  set("--color-inverse-primary", mix(accent, "#000000", 45));

  set("--color-secondary", secondary);
  set("--color-on-secondary", onColor(secondary));
  // Selected chips and navigation indicators need to read as a container
  // against the surface, not disappear into it.
  set("--color-secondary-container", mix(secondary, surface, 28));
  set("--color-on-secondary-container", lighten(secondary, 30));

  set("--color-tertiary", tertiary);
  set("--color-on-tertiary", onColor(tertiary));
  set("--color-tertiary-container", mix(tertiary, surface, 22));
  set("--color-on-tertiary-container", lighten(tertiary, 26));

  set("--color-error", base.error);
  set("--color-on-error", onColor(base.error));
  set("--color-error-container", mix(base.error, surface, 20));
  set("--color-on-error-container", base.errorBright);
  set("--color-success", base.inkMuted);

  set("--wax-accent", accent);
  set("--wax-accent-bright", accentBright);

  root.dataset.theme = "dark";
  root.dataset.waxTheme = "wave";

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = surface;

  // Keep the chrome in step with the palette even before the CSS lands.
  root.style.backgroundColor = surface;
  document.body.style.backgroundColor = surface;
  document.body.style.color = onSurface;
  root.style.colorScheme = "dark";
}

/**
 * Applies the saved palette across the app. System mode follows the phone's
 * Material You wallpaper palette; a preset overrides it with a curated hue.
 * Album pages keep their own per-album accent on top of either.
 */
export function applyWaxTheme(choice: WaxThemeChoice = readWaxThemeChoice()) {
  const theme =
    choice === "system"
      ? null
      : WAX_THEMES.find((entry) => entry.id === choice) ?? null;
  const palette: WaxPalette | null = theme
    ? {
        accent: theme.accent,
        secondary: theme.secondary,
        tertiary: theme.tertiary,
      }
    : systemPalette;

  applyPalette(palette);
  document.documentElement.dataset.waxAccent = theme?.id ?? "system";
}
