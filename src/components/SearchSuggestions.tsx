import { useMemo } from "react";
import { Music2, SearchX } from "lucide-react";
import type { Album, Track } from "../types";
import { AlbumCover } from "./AlbumCover";

interface SearchSuggestionsProps {
  albums: Album[];
  query: string;
  onPickAlbum: (albumId: string) => void;
  onPickTrack: (albumId: string, trackId: string) => void;
}

interface TrackHit {
  album: Album;
  track: Track;
}

const rowClass =
  "flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/6 focus-visible:bg-white/6 focus-visible:outline-none";

/** Album and song matches shown under the search field while typing. */
export function SearchSuggestions({
  albums,
  query,
  onPickAlbum,
  onPickTrack,
}: SearchSuggestionsProps) {
  const q = query.trim().toLowerCase();

  const albumHits = useMemo(
    () =>
      albums
        .filter(
          (album) =>
            album.title.toLowerCase().includes(q) ||
            album.artist.toLowerCase().includes(q) ||
            album.genres.some((genre) => genre.toLowerCase().includes(q)),
        )
        .slice(0, 4),
    [albums, q],
  );

  const songHits = useMemo<TrackHit[]>(
    () =>
      albums
        .flatMap((album) =>
          album.tracks
            .filter((track) => track.title.toLowerCase().includes(q))
            .map((track) => ({ album, track })),
        )
        .slice(0, 5),
    [albums, q],
  );

  const empty = albumHits.length === 0 && songHits.length === 0;

  return (
    <div
      role="region"
      aria-label="Search suggestions"
      className="absolute right-0 top-full z-50 mt-2 w-[calc(100vw-8.5rem)] max-w-[340px] overflow-hidden rounded-[20px] border border-white/8 bg-surface-container-high/95 p-1.5 shadow-m3-3 backdrop-blur-2xl max-sm:fixed max-sm:left-3 max-sm:right-3 max-sm:top-[calc(var(--safe-top)+72px)] max-sm:mt-1 max-sm:w-auto max-sm:max-w-none"
    >
      <div className="max-h-[min(60vh,420px)] overflow-y-auto overscroll-contain">
        {empty ? (
          <div className="flex flex-col items-center gap-1.5 px-4 py-6 text-center">
            <SearchX size={17} className="text-on-surface-variant/40" />
            <p className="text-[11.5px] font-medium text-on-surface-variant/70">
              No albums or songs match “{q}”.
            </p>
          </div>
        ) : null}

        {albumHits.length > 0 ? (
          <div>
            <p className="px-2.5 pb-1 pt-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-on-surface-variant/40">
              Albums
            </p>
            {albumHits.map((album) => (
              <button
                key={album.id}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onPickAlbum(album.id)}
                className={rowClass}
              >
                <AlbumCover
                  title={album.title}
                  artist={album.artist}
                  cover={album.cover}
                  accent={album.accent}
                  className="h-8 w-8 shrink-0"
                  rounded="rounded-[9px]"
                  iconSize={11}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-on-surface">
                    {album.title}
                  </span>
                  <span className="block truncate text-[10px] text-on-surface-variant/50">
                    {album.artist} · {album.year}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {songHits.length > 0 ? (
          <div>
            <p className="px-2.5 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.12em] text-on-surface-variant/40">
              Songs
            </p>
            {songHits.map(({ album, track }) => (
              <button
                key={`${album.id}-${track.id}`}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onPickTrack(album.id, track.id)}
                className={rowClass}
              >
                <AlbumCover
                  title={album.title}
                  artist={album.artist}
                  cover={album.cover}
                  accent={album.accent}
                  className="h-8 w-8 shrink-0"
                  rounded="rounded-[9px]"
                  iconSize={11}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-on-surface">
                    {track.title}
                  </span>
                  <span className="block truncate text-[10px] text-on-surface-variant/50">
                    {album.title} · {album.artist}
                  </span>
                </span>
                <Music2
                  size={12}
                  className="shrink-0 text-on-surface-variant/35"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
