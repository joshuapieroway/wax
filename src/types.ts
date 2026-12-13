export type AlbumFormat = "Vinyl" | "CD" | "Cassette" | "Digital";

export interface Track {
  id: string;
  title: string;
  duration: number;
  rating: number;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  year: number;
  genres: string[];
  format: AlbumFormat;
  label: string;
  cover: string;
  accent: string;
  rating: number;
  notes: string;
  addedAt: string;
  tracks: Track[];
}

export type View =
  | { name: "library" }
  | { name: "albums" }
  | { name: "album"; albumId: string; highlightTrackId?: string }
  | { name: "songs" }
  | { name: "artists" }
  | { name: "stats" }
  | { name: "settings" }
  | { name: "create" }
  | { name: "edit"; albumId: string };

export type LibraryFilter = "all" | "rated" | "unrated";

export interface Toast {
  id: number;
  message: string;
  action?: {
    label: string;
    run: () => void;
  };
}
