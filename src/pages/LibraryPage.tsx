import { useMemo } from "react";
import { Disc3, Gauge, SearchX, Sparkles } from "lucide-react";
import type { Album, LibraryFilter } from "../types";
import { albumScore, averageTrackRating, plural } from "../lib/utils";
import { AlbumCard } from "../components/AlbumCard";
import { EmptyLibrary } from "../components/EmptyLibrary";
import {
  FilterSortMenu,
  type FilterSortOption,
} from "../components/FilterSortMenu";
import { usePersistedState } from "../lib/usePersistedState";

type Sort = "recent" | "title" | "rating" | "artist";

interface LibraryPageProps {
  albums: Album[];
  search: string;
  onOpenAlbum: (albumId: string) => void;
  onAdd: () => void;
  mode?: "library" | "albums";
}

const filters: FilterSortOption<LibraryFilter>[] = [
  { value: "all", label: "All" },
  { value: "rated", label: "Rated" },
  { value: "unrated", label: "Unrated" },
];

const sortOptions: FilterSortOption<Sort>[] = [
  { value: "recent", label: "Recently added" },
  { value: "title", label: "Title A–Z" },
  { value: "artist", label: "Artist A–Z" },
  { value: "rating", label: "Highest rated" },
];

const filterValues = filters.map((option) => option.value);
const sortValues = sortOptions.map((option) => option.value);

export function LibraryPage({
  albums,
  search,
  onOpenAlbum,
  onAdd,
  mode = "library",
}: LibraryPageProps) {
  const [filter, setFilter] = usePersistedState<LibraryFilter>(
    "wax.library.filter",
    "all",
    filterValues,
  );
  const [sort, setSort] = usePersistedState<Sort>(
    "wax.library.sort",
    "recent",
    sortValues,
  );
  const query = search.trim().toLowerCase();

  const visible = useMemo(() => {
    const filtered = albums.filter((album) => {
      const matchesQuery =
        !query ||
        album.title.toLowerCase().includes(query) ||
        album.artist.toLowerCase().includes(query) ||
        album.genres.some((genre) => genre.toLowerCase().includes(query)) ||
        album.tracks.some((track) => track.title.toLowerCase().includes(query));
      if (!matchesQuery) return false;
      // Cards show albumScore(), which falls back to the song average, so the
      // filter must use the same score or an album can look rated but filter
      // as unrated.
      if (filter === "rated") return albumScore(album) > 0;
      if (filter === "unrated") return albumScore(album) === 0;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "artist") return a.artist.localeCompare(b.artist);
      if (sort === "rating") return albumScore(b) - albumScore(a);
      // Missing or malformed dates sort last instead of turning the comparator
      // into NaN and scrambling the grid.
      return (
        (new Date(b.addedAt).getTime() || 0) - (new Date(a.addedAt).getTime() || 0)
      );
    });
  }, [albums, filter, query, sort]);

  const totalSongs = albums.reduce((total, album) => total + album.tracks.length, 0);
  const ratedAlbums = albums.filter((album) => albumScore(album) > 0);
  const explicitlyScored = albums.filter((album) => album.rating > 0);
  const average =
    explicitlyScored.length > 0
      ? explicitlyScored.reduce((total, album) => total + album.rating, 0) /
        explicitlyScored.length
      : 0;
  const albumsWithSongRatings = albums.filter((album) =>
    album.tracks.some((track) => track.rating > 0),
  );
  const songAverage =
    albumsWithSongRatings.length > 0
      ? albumsWithSongRatings.reduce(
          (total, album) => total + averageTrackRating(album.tracks),
          0,
        ) / albumsWithSongRatings.length
      : 0;

  if (albums.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1680px] px-4 pb-[calc(6rem+var(--safe-bottom))] pt-7 sm:px-6 lg:px-8 lg:pt-9">
        <div className="mb-8 flex items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-headline-medium text-on-surface sm:text-headline-large">
              {mode === "albums" ? "Albums" : "Library"}
            </h1>
          </div>
        </div>
        <EmptyLibrary onAdd={onAdd} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1680px] px-4 pb-[calc(6rem+var(--safe-bottom))] pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-9">
      <div className="fade-up flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
        <div>
          <h1 className="font-display text-headline-medium text-on-surface sm:text-headline-large">
            {mode === "albums" ? "Albums" : "Library"}
          </h1>
          <p className="mt-2 text-body-medium text-on-surface-variant sm:mt-3">
            {plural(albums.length, "album")} ·{" "}
            {ratedAlbums.length === albums.length
              ? "all rated"
              : `${albums.length - ratedAlbums.length} unrated`}
          </p>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <div className="flex items-center gap-3 rounded-md bg-surface-container px-4 py-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-container-high text-on-surface-variant">
              <Gauge size={20} />
            </span>
            <div>
              <p className="text-label-medium text-on-surface-variant">
                Album average
              </p>
              <p className="font-display text-title-medium text-on-surface">
                {average > 0 ? average.toFixed(1) : "—"}
                <span className="ml-0.5 text-label-small text-on-surface-variant">/ 10</span>
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-3 rounded-md bg-surface-container px-4 py-3 sm:flex">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-container-high text-on-surface-variant">
              <Sparkles size={20} />
            </span>
            <div>
              <p className="text-label-medium text-on-surface-variant">
                Song average
              </p>
              <p className="font-display text-title-medium text-on-surface">
                {songAverage > 0 ? songAverage.toFixed(1) : "—"}
                <span className="ml-0.5 text-label-small text-on-surface-variant">/ 10</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="-mx-4 mt-4 px-4 py-2 sm:-mx-6 sm:mt-8 sm:px-6 sm:py-3 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden text-label-medium tabular-nums text-on-surface-variant sm:inline">
            {visible.length} shown
          </span>

          <FilterSortMenu
            className="ml-auto w-full sm:w-[218px]"
            filter={filter}
            filterOptions={filters}
            onFilterChange={setFilter}
            sort={sort}
            sortOptions={sortOptions}
            onSortChange={setSort}
            label="Filter and sort albums"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="mt-16 flex flex-col items-center justify-center rounded-lg bg-surface-container-low py-20 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-container-high text-on-surface-variant">
            <SearchX size={24} />
          </span>
          <h2 className="mt-4 font-display text-title-large text-on-surface">
            {query ? "No records match that search" : "Nothing in this view yet"}
          </h2>
          <p className="mt-1.5 max-w-xs text-body-medium text-on-surface-variant">
            {query
              ? "Try a different title, artist, genre, or song name."
              : "Add another album or switch back to all records."}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-8 sm:mt-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {visible.map((album, index) => (
            <AlbumCard
              key={album.id}
              album={album}
              index={index}
              onOpen={() => onOpenAlbum(album.id)}
            />
          ))}
        </div>
      )}

      {albums.length > 0 ? (
        <div className="mt-14 flex items-center justify-center gap-2 text-body-small text-on-surface-variant">
          <Disc3 size={14} />
          <span>
            {plural(totalSongs, "track")} on the shelf
            {songAverage > 0 ? `, ${songAverage.toFixed(1)} average song score` : ""}
          </span>
        </div>
      ) : null}
    </div>
  );
}
