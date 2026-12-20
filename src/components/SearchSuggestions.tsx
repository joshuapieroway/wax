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
  "press state-layer flex min-h-12 w-full items-center gap-2.5 rounded-full px-3 py-2 text-left focus-visible:outline-none";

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
      className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-outline-variant bg-surface-container p-2 shadow-m3-2 sm:left-auto sm:mt-2 sm:w-[calc(100vw-8.5rem)] sm:max-w-[360px]"
    >
      <div className="max-h-[min(60vh,420px)] overflow-y-auto overscroll-contain">
        {empty ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <SearchX size={20} className="text-on-surface-variant" />
            <p className="text-body-medium text-on-surface-variant">
              No albums or songs match “{q}”.
            </p>
          </div>
        ) : null}

        {albumHits.length > 0 ? (
          <div>
            <p className="px-2 pb-1 pt-1.5 text-label-medium uppercase tracking-[0.08em] text-on-surface-variant">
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
                  className="h-10 w-10 shrink-0"
                  rounded="rounded-sm"
                  iconSize={14}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-title-small text-on-surface">
                    {album.title}
                  </span>
                  <span className="block truncate text-body-small text-on-surface-variant">
                    {album.artist} · {album.year}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {songHits.length > 0 ? (
          <div>
            <p className="px-2 pb-1 pt-2 text-label-medium uppercase tracking-[0.08em] text-on-surface-variant">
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
                  className="h-10 w-10 shrink-0"
                  rounded="rounded-sm"
                  iconSize={14}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-medium font-medium text-on-surface">
                    {track.title}
                  </span>
                  <span className="block truncate text-body-small text-on-surface-variant">
                    {album.title} · {album.artist}
                  </span>
                </span>
                <Music2
                  size={16}
                  className="shrink-0 text-on-surface-variant"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
