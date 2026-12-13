import { invoke } from "@tauri-apps/api/core";
import type { Album } from "../types";
import { isTauriRuntime, normalizeGenres } from "./utils";

const STORAGE_KEY = "wax.library.v1";

function normalizeAlbum(raw: unknown): Album {
  const source = (raw && typeof raw === "object" ? raw : {}) as Album & {
    genre?: string;
  };
  const { genre: legacyGenre, ...album } = source;
  const genres = Array.isArray(album.genres)
    ? album.genres
    : legacyGenre
      ? [legacyGenre]
      : [];
  return { ...album, genres: normalizeGenres(genres) };
}

function readLocal(): Album[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map(normalizeAlbum) : [];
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

export async function saveAlbum(album: Album): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("save_album", { album });
    return;
  }
  const albums = readLocal();
  const index = albums.findIndex((entry) => entry.id === album.id);
  if (index >= 0) albums[index] = album;
  else albums.unshift(album);
  writeLocal(albums);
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
  return list.map(normalizeAlbum);
}

/** Replace the stored library with the supplied albums. */
export async function importLibrary(albums: Album[]): Promise<void> {
  if (isTauriRuntime()) {
    const current = await invoke<Album[]>("get_albums");
    for (const album of current) {
      await invoke("delete_album", { albumId: album.id });
    }
    for (const album of albums) {
      await invoke("save_album", { album });
    }
    return;
  }
  writeLocal(albums);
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
