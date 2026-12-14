import { invoke } from "@tauri-apps/api/core";
import { ALBUM_FORMATS, type Album, type Track } from "../types";
import { isTauriRuntime, normalizeGenres } from "./utils";

const STORAGE_KEY = "wax.library.v1";

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function rating(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(10, Math.round(parsed * 10) / 10);
}

function normalizeTrack(raw: unknown, albumIndex: number, trackIndex: number): Track | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const title = text(source.title);
  if (!title) return null;
  const duration = Number(source.duration);
  return {
    // Older exports could omit ids; the index keeps them stable per load.
    id: text(source.id) || `track_${albumIndex}_${trackIndex}`,
    title,
    duration: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0,
    rating: rating(source.rating),
  };
}

function normalizeAlbum(raw: unknown, albumIndex = 0): Album {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown> & {
    genre?: unknown;
  };
  const genres = Array.isArray(source.genres)
    ? normalizeGenres(source.genres)
    : typeof source.genre === "string"
      ? normalizeGenres([source.genre])
      : [];
  const tracks = Array.isArray(source.tracks)
    ? source.tracks
        .map((track, index) => normalizeTrack(track, albumIndex, index))
        .filter((track): track is Track => track !== null)
    : [];
  const year = Number(source.year);
  return {
    id: text(source.id) || `album_${albumIndex}`,
    title: text(source.title),
    artist: text(source.artist),
    year: Number.isFinite(year) ? Math.trunc(year) : 0,
    genres,
    format: ALBUM_FORMATS.find((format) => format === source.format) ?? "Vinyl",
    label: text(source.label),
    cover: text(source.cover),
    accent: text(source.accent),
    rating: rating(source.rating),
    notes: text(source.notes),
    addedAt: text(source.addedAt),
    updatedAt: text(source.updatedAt) || undefined,
    tracks,
  };
}

function readLocal(): Album[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed
          .map((entry, index) => normalizeAlbum(entry, index))
          .filter((album) => album.title)
      : [];
  } catch {
    return [];
  }
}

function writeLocal(albums: Album[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(albums));
}

export async function loadAlbums(): Promise<Album[]> {
  if (isTauriRuntime()) {
    const albums = await invoke<Album[]>("get_albums");
    return albums.map(normalizeAlbum);
  }
  return readLocal();
}

export async function saveAlbum(album: Album): Promise<Album> {
  if (isTauriRuntime()) {
    return invoke<Album>("save_album", { album });
  }
  const stamped = { ...album, updatedAt: new Date().toISOString() };
  const albums = readLocal();
  const index = albums.findIndex((entry) => entry.id === album.id);
  if (index >= 0) albums[index] = stamped;
  else albums.unshift(stamped);
  writeLocal(albums);
  return stamped;
}

export async function deleteAlbum(albumId: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("delete_album", { albumId });
    return;
  }
  writeLocal(readLocal().filter((album) => album.id !== albumId));
}

/**
 * Parse an exported library file. Accepts the `{ app, version, albums }`
 * envelope written by `exportLibrary` as well as a bare album array.
 */
export function parseLibrary(text: string): Album[] {
  const parsed = JSON.parse(text) as unknown;
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { albums?: unknown }).albums)
      ? (parsed as { albums: unknown[] }).albums
      : null;
  if (!list) {
    throw new Error("not-a-library");
  }
  const albums = list.map((entry, index) => normalizeAlbum(entry, index));
  // Reject files that merely contain an array: every record needs a title or
  // the library would be filled with blank, unusable albums.
  if (albums.some((album) => !album.title)) {
    throw new Error("not-a-library");
  }
  return albums;
}

/** Merge the supplied albums into the stored library, newest copy wins. */
export async function importLibrary(albums: Album[]): Promise<Album[]> {
  if (isTauriRuntime()) {
    return invoke<Album[]>("import_library", { albums });
  }

  const merged = readLocal();
  for (const incoming of albums) {
    const album = incoming.updatedAt
      ? incoming
      : { ...incoming, updatedAt: new Date().toISOString() };
    const index = merged.findIndex((entry) => entry.id === album.id);
    if (index < 0) {
      merged.unshift(album);
      continue;
    }
    const current = merged[index];
    if ((album.updatedAt ?? "") >= (current.updatedAt ?? "")) merged[index] = album;
  }
  merged.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  writeLocal(merged);
  return merged;
}

export async function exportLibrary(albums: Album[]): Promise<string | null> {
  const contents = JSON.stringify({ app: "wax", version: 1, albums }, null, 2);
  if (isTauriRuntime()) {
    return invoke<string>("export_library", { contents });
  }

  const blob = new Blob([contents], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "wax-library.json";
  anchor.click();
  URL.revokeObjectURL(url);
  return "wax-library.json";
}
