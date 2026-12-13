import { useMemo } from "react";
import {
  Gauge,
  ListMusic,
  Music2,
  Plus,
  SearchX,
} from "lucide-react";
import type { Album, Track } from "../types";
import {
  averageTrackRating,
  cn,
  formatCompactDuration,
  formatDuration,
  plural,
} from "../lib/utils";
import { AlbumCover } from "../components/AlbumCover";
import { ScoreInput } from "../components/ScoreRating";
import {
  FilterSortMenu,
  type FilterSortOption,
} from "../components/FilterSortMenu";
import { Button } from "../components/ui";
import { usePersistedState } from "../lib/usePersistedState";

interface SongRow {
  track: Track;
  album: Album;
}

type SongFilter = "all" | "rated" | "unrated";
type SongSort = "album" | "title" | "rating" | "duration";

const songFilters: FilterSortOption<SongFilter>[] = [
  { value: "all", label: "All songs" },
  { value: "rated", label: "Rated" },
  { value: "unrated", label: "Unrated" },
];

const songSorts: FilterSortOption<SongSort>[] = [
  { value: "album", label: "Album order" },
  { value: "title", label: "Title A–Z" },
  { value: "rating", label: "Highest rated" },
  { value: "duration", label: "Shortest first" },
];

const songFilterValues = songFilters.map((option) => option.value);
const songSortValues = songSorts.map((option) => option.value);

interface SongsPageProps {
  albums: Album[];
  search: string;
  onOpenAlbum: (albumId: string) => void;
  onRateTrack: (albumId: string, trackId: string, rating: number) => void;
  onAdd: () => void;
}

export function SongsPage({
  albums,
  search,
  onOpenAlbum,
  onRateTrack,
  onAdd,
}: SongsPageProps) {
  const [filter, setFilter] = usePersistedState<SongFilter>(
    "wax.songs.filter",
    "all",
    songFilterValues,
  );
  const [sort, setSort] = usePersistedState<SongSort>(
    "wax.songs.sort",
    "album",
    songSortValues,
  );
  const query = search.trim().toLowerCase();

  const allSongs = useMemo<SongRow[]>(
    () =>
      albums.flatMap((album) => album.tracks.map((track) => ({ track, album }))),
    [albums],
  );

  const visible = useMemo(() => {
    const filtered = allSongs.filter(({ track, album }) => {
      const matchesQuery =
        !query ||
        track.title.toLowerCase().includes(query) ||
        album.title.toLowerCase().includes(query) ||
        album.artist.toLowerCase().includes(query);
      if (!matchesQuery) return false;
      if (filter === "rated") return track.rating > 0;
      if (filter === "unrated") return track.rating === 0;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sort === "title") return a.track.title.localeCompare(b.track.title);
      if (sort === "rating") return b.track.rating - a.track.rating;
      if (sort === "duration") return a.track.duration - b.track.duration;
      return (
        a.album.title.localeCompare(b.album.title) ||
        a.album.tracks.indexOf(a.track) - b.album.tracks.indexOf(b.track)
      );
    });
  }, [allSongs, filter, query, sort]);

  const rated = allSongs.filter(({ track }) => track.rating > 0);
  const average =
    rated.length > 0
      ? rated.reduce((sum, { track }) => sum + track.rating, 0) / rated.length
      : 0;
  const albumAverages = albums
    .map((album) => averageTrackRating(album.tracks))
    .filter((value) => value > 0);
  const totalSeconds = allSongs.reduce((sum, { track }) => sum + track.duration, 0);

  if (albums.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1500px] px-4 pb-[calc(6rem+var(--safe-bottom))] pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-9">
        <h1 className="font-display text-[34px] font-bold leading-none tracking-[-0.04em] sm:text-[40px]">
          Songs
        </h1>
        <p className="mt-3 text-[13px] text-on-surface-variant/65">
          Add an album first, then its tracklist will show up here.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center rounded-[28px] bg-surface-container-low py-20 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-container-high text-on-surface-variant/55">
            <Music2 size={23} />
          </span>
          <h2 className="mt-4 font-display text-lg font-bold text-on-surface">
            No songs on the shelf
          </h2>
          <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-on-surface-variant/60">
            Add your first album and build its tracklist to start rating individual songs.
          </p>
          <Button variant="filled" size="sm" className="mt-5" icon={<Plus size={15} />} onClick={onAdd}>
            Add an album
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 pb-[calc(6rem+var(--safe-bottom))] pt-8 sm:px-6 lg:px-8">
      <div className="fade-up flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[34px] font-bold leading-none tracking-[-0.04em] sm:text-[40px]">
            Songs
          </h1>
          <p className="mt-3 text-[13px] text-on-surface-variant/65">
            {plural(allSongs.length, "song")}, {rated.length} rated,{" "}
            {plural(albumAverages.length, "album")} with song scores
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5 rounded-2xl bg-surface-container px-3.5 py-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white/6 text-on-surface-variant">
              <Gauge size={15} />
            </span>
            <div>
              <p className="text-[9px] font-medium text-on-surface-variant/50">
                Song average
              </p>
              <p className="font-display text-[14px] font-bold leading-tight">
                {average > 0 ? average.toFixed(1) : "—"}
                <span className="ml-0.5 text-[10px] font-medium text-on-surface-variant/40">/ 10</span>
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-2.5 rounded-2xl bg-surface-container px-3.5 py-2.5 sm:flex">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white/6 text-on-surface-variant">
              <ListMusic size={15} />
            </span>
            <div>
              <p className="text-[9px] font-medium text-on-surface-variant/50">
                Runtime
              </p>
              <p className="font-display text-[14px] font-bold leading-tight">
                {formatCompactDuration(totalSeconds)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="-mx-4 mt-4 px-4 py-2 sm:-mx-6 sm:mt-8 sm:px-6 sm:py-3 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden text-[10px] tabular-nums text-on-surface-variant/35 sm:inline">
            {visible.length} shown
          </span>

          <FilterSortMenu
            className="ml-auto w-full sm:w-[218px]"
            filter={filter}
            filterOptions={songFilters}
            onFilterChange={setFilter}
            sort={sort}
            sortOptions={songSorts}
            onSortChange={setSort}
            label="Filter and sort songs"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="mt-16 flex flex-col items-center justify-center rounded-[28px] bg-surface-container-low py-20 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-container-high text-on-surface-variant/60">
            <SearchX size={23} />
          </span>
          <h2 className="mt-4 font-display text-lg font-bold text-on-surface">
            No songs match that view
          </h2>
          <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-on-surface-variant/60">
            {query ? "Try a different search term." : "Switch the filter to see more songs."}
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-[24px] bg-surface-container">
          <div className="grid grid-cols-[minmax(0,1fr)_92px_44px] items-center gap-3 px-4 py-2.5 text-[9px] font-semibold text-on-surface-variant/40 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_176px_56px] sm:gap-4 sm:px-5">
            <span>Song</span>
            <span className="hidden sm:block">Album</span>
            <span>Score</span>
            <span className="text-right">Time</span>
          </div>
          {visible.map(({ track, album }) => (
            <div
              key={`${album.id}-${track.id}`}
              className="group grid grid-cols-[minmax(0,1fr)_92px_44px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.025] sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_176px_56px] sm:gap-4 sm:px-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAlbum(album.id)}
                  aria-label={`Open ${album.title}`}
                  className="shrink-0"
                >
                  <AlbumCover
                    title={album.title}
                    artist={album.artist}
                    cover={album.cover}
                    accent={album.accent}
                    className="h-9 w-9 transition-transform group-hover:scale-105"
                    rounded="rounded-[14px]"
                    iconSize={13}
                  />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-on-surface">
                    {track.title}
                  </p>
                  <p className="mt-0.5 truncate text-[9.5px] text-on-surface-variant/40 sm:hidden">
                    {album.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenAlbum(album.id)}
                className="hidden min-w-0 text-left text-[11px] text-on-surface-variant/55 transition-colors hover:text-on-surface sm:block"
              >
                <span className="block truncate">{album.title}</span>
                <span className="mt-0.5 block truncate text-[9px] text-on-surface-variant/30">
                  {album.artist}
                </span>
              </button>
              <div className="flex justify-start">
                <ScoreInput
                  value={track.rating}
                  onChange={(rating) => onRateTrack(album.id, track.id, rating)}
                  size="sm"
                  label={`Score ${track.title}`}
                />
              </div>
              <span className="text-right text-[10px] tabular-nums text-on-surface-variant/40">
                {formatDuration(track.duration)}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 flex items-center justify-center gap-2 text-[10px] text-on-surface-variant/30">
        <Music2 size={12} />
        <span>{cn(plural(allSongs.length, "song"), "across", plural(albums.length, "album"))}</span>
      </div>
    </div>
  );
}
