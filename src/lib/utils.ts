import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import type { Album, Track } from "../types";

// tailwind-merge must know the M3 type scale, otherwise it classifies
// `text-label-large` as a color and drops a real color class beside it.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "display-large",
        "display-medium",
        "display-small",
        "headline-large",
        "headline-medium",
        "headline-small",
        "title-large",
        "title-medium",
        "title-small",
        "body-large",
        "body-medium",
        "body-small",
        "label-large",
        "label-medium",
        "label-small",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix = "id") {
  const value =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${value}`;
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

export function parseDuration(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const parts = trimmed.split(":").map((part) => Number(part));
  if (parts.some((part) => !Number.isFinite(part) || part < 0)) return 0;
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  if (parts.length === 3) {
    return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  return 0;
}

export function formatTotalDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return minutes > 0 ? `${hours} hr ${minutes} min` : `${hours} hr`;
  return `${minutes} min`;
}

/** Compact runtime for stat tiles: "48 min", "1h 12m", "10h 2m". */
export function formatCompactDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

export function formatDate(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function scoreTone(score: number) {
  if (!Number.isFinite(score) || score <= 0) return null;
  const amount = Math.min(1, Math.max(0, (score - 1) / 9));
  const hue = Math.round(amount * 330);
  const saturation = 62 + amount * 14;
  const lightness = 15 + amount * 12;
  return {
    background: `hsl(${hue} ${saturation}% ${lightness}%)`,
    text: `hsl(${hue} 92% 80%)`,
    accent: `hsl(${hue} 88% 76%)`,
    glow: `0 0 10px hsl(${hue} 90% 68% / 0.55)`,
    halo: `0 0 18px hsl(${hue} 88% 58% / 0.38), 0 0 4px hsl(${hue} 88% 62% / 0.45)`,
    hue,
  };
}

export function averageTrackRating(tracks: Track[]) {
  const rated = tracks.filter((track) => track.rating > 0);
  if (rated.length === 0) return 0;
  return rated.reduce((sum, track) => sum + track.rating, 0) / rated.length;
}

export function ratingLabel(rating: number) {
  if (!Number.isFinite(rating) || rating <= 0) return "Not rated";
  if (rating < 4) return "Rough";
  if (rating < 6) return "Not for me";
  if (rating < 7.5) return "Decent";
  if (rating < 9) return "Really good";
  return "Essential";
}

export function formatScore(score: number) {
  if (!Number.isFinite(score) || score <= 0) return "—";
  return score.toFixed(1);
}

export const scoreBuckets = [
  { label: "9–10", min: 9, max: 10.01 },
  { label: "7–8.9", min: 7, max: 9 },
  { label: "5–6.9", min: 5, max: 7 },
  { label: "3–4.9", min: 3, max: 5 },
  { label: "1–2.9", min: 1, max: 3 },
];

export function scoreDistribution(scores: number[]) {
  return scoreBuckets.map((bucket) => ({
    ...bucket,
    count: scores.filter(
      (score) => score >= bucket.min && score < bucket.max,
    ).length,
  }));
}

export function albumScore(album: Album) {
  if (album.rating > 0) return album.rating;
  return averageTrackRating(album.tracks);
}

export function albumTrackSeconds(album: Album) {
  return album.tracks.reduce((total, track) => total + track.duration, 0);
}

export function initials(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export function albumAccent(album: Pick<Album, "accent">) {
  return album.accent || "#f2a878";
}

export function plural(count: number, singular: string, pluralForm?: string) {
  return `${count} ${count === 1 ? singular : (pluralForm ?? `${singular}s`)}`;
}

function tidyGenre(value: string) {
  if (value !== value.toLowerCase()) return value;
  return value.replace(/(^|&)([a-z])/g, (_, lead: string, letter: string) => {
    return `${lead}${letter.toUpperCase()}`;
  });
}

export function normalizeGenres(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const genres: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const genre = value.trim();
    if (!genre) continue;
    const key = genre.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    genres.push(tidyGenre(genre));
  }
  return genres;
}

export function isImageFile(file: File) {
  return file.type.startsWith("image/");
}

export async function imageUrlToDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not download that artwork.");
  const blob = await response.blob();
  if (!blob.type.startsWith("image/")) {
    throw new Error("That artwork is not an image.");
  }
  const file = new File([blob], "artwork", { type: blob.type });
  return imageFileToDataUrl(file);
}

export async function imageFileToDataUrl(file: File): Promise<string> {
  const source = await readFile(file);
  const image = await loadImage(source);
  const maxSide = 1200;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not process the artwork.");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/webp", 0.86);
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("That file is not a valid image."));
    image.src = source;
  });
}

export function isTauriRuntime() {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)
  );
}
