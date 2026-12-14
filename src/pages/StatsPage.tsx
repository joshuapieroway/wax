import { useState } from "react";
import {
  BarChart3,
  ChevronDown,
  Disc3,
  Gauge,
  ListMusic,
  Plus,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { Album } from "../types";
import {
  albumScore,
  cn,
  formatDate,
  plural,
  ratingLabel,
  scoreDistribution,
} from "../lib/utils";
import { AlbumCover } from "../components/AlbumCover";
import { Button } from "../components/ui";

interface StatsPageProps {
  albums: Album[];
  onOpenAlbum: (albumId: string) => void;
  onAdd: () => void;
}

export function StatsPage({ albums, onOpenAlbum, onAdd }: StatsPageProps) {
  const [openBucket, setOpenBucket] = useState<string | null>(null);

  if (albums.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1500px] px-4 pb-[calc(6rem+var(--safe-bottom))] pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-9">
        <h1 className="font-display text-[34px] font-bold leading-none tracking-[-0.04em] sm:text-[40px]">
          Insights
        </h1>
        <p className="mt-3 text-[13px] text-on-surface-variant/65">
          Your taste, in numbers, once there is something to measure.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center rounded-[28px] bg-surface-container-low py-20 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-primary-container text-on-primary-container">
            <BarChart3 size={23} />
          </span>
          <h2 className="mt-4 font-display text-lg font-bold text-on-surface">
            Nothing to measure yet
          </h2>
          <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-on-surface-variant/60">
            Add a few albums and rate their songs. Your averages and rating spread will
            appear here.
          </p>
          <Button variant="filled" size="sm" className="mt-5" icon={<Plus size={15} />} onClick={onAdd}>
            Add an album
          </Button>
        </div>
      </div>
    );
  }

  const allSongs = albums.flatMap((album) => album.tracks);
  const ratedSongs = allSongs.filter((track) => track.rating > 0);
  const ratedAlbums = albums.filter((album) => album.rating > 0);
  const albumAverage =
    ratedAlbums.length > 0
      ? ratedAlbums.reduce((sum, album) => sum + album.rating, 0) / ratedAlbums.length
      : 0;
  const songAverage =
    ratedSongs.length > 0
      ? ratedSongs.reduce((sum, track) => sum + track.rating, 0) / ratedSongs.length
      : 0;
  const coverage = allSongs.length > 0 ? ratedSongs.length / allSongs.length : 0;

  const distribution = scoreDistribution(albums.map((album) => album.rating));
  const maxAlbums = Math.max(1, ...distribution.map((item) => item.count));
  const openItem =
    distribution.find((item) => item.label === openBucket) ?? null;
  const openAlbums = openItem
    ? albums.filter(
        (album) => album.rating >= openItem.min && album.rating < openItem.max,
      )
    : [];

  const topAlbums = [...albums]
    .filter((album) => albumScore(album) > 0)
    .sort((a, b) => albumScore(b) - albumScore(a))
    .slice(0, 5);

  const genreMap = new Map<string, { count: number; total: number }>();
  albums.forEach((album) => {
    const keys = album.genres.length > 0 ? album.genres : ["Uncategorized"];
    keys.forEach((key) => {
      const current = genreMap.get(key) ?? { count: 0, total: 0 };
      current.count += 1;
      current.total += albumScore(album);
      genreMap.set(key, current);
    });
  });
  const genres = [...genreMap.entries()]
    .map(([name, value]) => ({
      name,
      count: value.count,
      average: value.count > 0 ? value.total / value.count : 0,
    }))
    .sort((a, b) => b.count - a.count || b.average - a.average)
    .slice(0, 5);
  const maxGenreCount = Math.max(1, ...genres.map((genre) => genre.count));

  const recent = [...albums]
    .sort(
      (a, b) =>
        (new Date(b.addedAt).getTime() || 0) - (new Date(a.addedAt).getTime() || 0),
    )
    .slice(0, 4);

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 pb-[calc(6rem+var(--safe-bottom))] pt-8 sm:px-6 lg:px-8">
      <div className="fade-up flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[34px] font-bold leading-none tracking-[-0.04em] sm:text-[40px]">
            Insights
          </h1>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-primary-container px-3.5 py-2 text-[10px] font-medium text-on-primary-container">
          <Sparkles size={13} />
          {ratedSongs.length > 0
            ? `${ratedSongs.length} songs rated so far`
            : "Rate your first song to start"}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          icon={<Disc3 size={17} />}
          label="Albums"
          value={String(albums.length)}
          detail={`${ratedAlbums.length} rated`}
        />
        <MetricCard
          icon={<ListMusic size={17} />}
          label="Songs"
          value={String(allSongs.length)}
          detail={`${ratedSongs.length} rated`}
        />
        <MetricCard
          icon={<Gauge size={17} />}
          label="Album average"
          value={albumAverage > 0 ? albumAverage.toFixed(1) : "—"}
          detail={albumAverage > 0 ? ratingLabel(albumAverage) : "No scores"}
        />
        <MetricCard
          icon={<TrendingUp size={17} />}
          label="Song average"
          value={songAverage > 0 ? songAverage.toFixed(1) : "—"}
          detail={`${Math.round(coverage * 100)}% rated`}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="min-w-0 rounded-[26px] bg-surface-container p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-[18px] font-bold tracking-tight">
                How your ratings land
              </h2>
              <p className="mt-1 text-[10.5px] text-on-surface-variant/45">
                Tap a range to see those albums.
              </p>
            </div>
            <span className="rounded-lg bg-primary-container px-2.5 py-1.5 text-[10px] tabular-nums text-on-primary-container">
              {ratedAlbums.length} rated
            </span>
          </div>
          <div className="mt-6 space-y-3">
            {distribution.map((item) => {
              const isOpen = openItem?.label === item.label;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    setOpenBucket((current) =>
                      current === item.label ? null : item.label,
                    )
                  }
                  disabled={item.count === 0}
                  aria-expanded={isOpen}
                  aria-controls="rating-bucket-albums"
                  className={cn(
                    "flex w-full items-center gap-3.5 rounded-full py-1 text-left transition-colors",
                    "-mx-2 px-2",
                    item.count > 0
                      ? "hover:bg-white/5"
                      : "cursor-default opacity-45",
                    isOpen && "bg-white/5",
                  )}
                >
                  <span className="w-11 text-[10px] tabular-nums text-on-surface-variant/50">
                    {item.label}
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-primary/10">
                    <span
                      className="block h-full rounded-full bg-primary/65 transition-all duration-700"
                      style={{ width: `${(item.count / maxAlbums) * 100}%` }}
                    />
                  </span>
                  <span className="w-5 text-right text-[10px] tabular-nums text-on-surface-variant/40">
                    {item.count}
                  </span>
                  <ChevronDown
                    size={13}
                    className={cn(
                      "shrink-0 text-on-surface-variant/35 transition-transform duration-200",
                      isOpen && "rotate-180",
                      item.count === 0 && "opacity-0",
                    )}
                  />
                </button>
              );
            })}
          </div>

          {openItem && openAlbums.length > 0 ? (
            <div
              id="rating-bucket-albums"
              className="mt-5 border-t border-white/5 pt-4"
            >
              <p className="px-1 pb-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-on-surface-variant/35">
                {openItem.label} · {plural(openAlbums.length, "album")}
              </p>
              <div className="space-y-0.5">
                {openAlbums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    onClick={() => onOpenAlbum(album.id)}
                    className="group flex w-full items-center gap-3 rounded-2xl px-1.5 py-1.5 text-left transition-colors hover:bg-white/4"
                  >
                    <AlbumCover
                      title={album.title}
                      artist={album.artist}
                      cover={album.cover}
                      accent={album.accent}
                      className="h-9 w-9 shrink-0"
                      rounded="rounded-[12px]"
                      iconSize={12}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-on-surface/90">
                        {album.title}
                      </p>
                      <p className="truncate text-[9.5px] text-on-surface-variant/40">
                        {album.artist}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold tabular-nums text-on-surface-variant/70">
                      {album.rating.toFixed(1)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-7 grid grid-cols-3 gap-3 pt-5">
            <div>
              <p className="font-display text-lg font-bold text-on-surface">
                {ratedAlbums.length}
              </p>
              <p className="text-[9px] text-on-surface-variant/40">
                scored
              </p>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-on-surface">
                {albums.length - ratedAlbums.length}
              </p>
              <p className="text-[9px] text-on-surface-variant/40">
                unrated
              </p>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-on-surface">
                {distribution[0].count}
              </p>
              <p className="text-[9px] text-on-surface-variant/40">
                9+ records
              </p>
            </div>
          </div>
        </section>

        <section className="min-w-0 rounded-[26px] bg-surface-container p-5 sm:p-6">
          <h2 className="font-display text-[18px] font-bold tracking-tight">
            Every track, scored
          </h2>
          <div className="mt-6 flex items-center gap-6">
            <div
              className="relative grid h-[132px] w-[132px] shrink-0 place-items-center rounded-full"
              style={{
                background: `conic-gradient(var(--color-primary) ${coverage * 360}deg, color-mix(in srgb, var(--color-primary) 14%, transparent) 0deg)`,
              }}
            >
              <div className="grid h-[102px] w-[102px] place-items-center rounded-full bg-surface-container-low">
                <div className="text-center">
                  <p className="font-display text-2xl font-bold leading-none">
                    {Math.round(coverage * 100)}%
                  </p>
                  <p className="mt-1 text-[8px] text-on-surface-variant/40">
                    rated
                  </p>
                </div>
              </div>
            </div>
            <div className="min-w-0 space-y-3">
              <div>
                <p className="text-[10px] text-on-surface-variant/45">Rated songs</p>
                <p className="font-display text-[17px] font-bold">{ratedSongs.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-on-surface-variant/45">Still unrated</p>
                <p className="font-display text-[17px] font-bold">
                  {allSongs.length - ratedSongs.length}
                </p>
              </div>
              <p className="text-[10px] leading-relaxed text-on-surface-variant/45">
                {coverage === 1
                  ? "Your whole shelf is rated. Impressive."
                  : "A few scores here and there make the numbers more useful."}
              </p>
            </div>
          </div>
        </section>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="min-w-0 rounded-[26px] bg-surface-container p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-[18px] font-bold tracking-tight">
                Highest rated albums
              </h2>
            </div>
            <Gauge size={15} className="text-primary/70" />
          </div>
          {topAlbums.length === 0 ? (
            <p className="mt-6 text-[12px] text-on-surface-variant/45">
              Rate an album to see it here.
            </p>
          ) : (
            <div className="mt-4 space-y-1">
              {topAlbums.map((album, index) => (
                <button
                  key={album.id}
                  type="button"
                  onClick={() => onOpenAlbum(album.id)}
                  className="group flex w-full items-center gap-3 rounded-full px-2 py-2 text-left transition-colors hover:bg-white/4"
                >
                  <span className="w-4 text-center font-display text-[11px] font-bold text-primary/70">
                    {index + 1}
                  </span>
                  <AlbumCover
                    title={album.title}
                    artist={album.artist}
                    cover={album.cover}
                    accent={album.accent}
                    className="h-10 w-10 shrink-0"
                    rounded="rounded-[12px]"
                    iconSize={12}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-on-surface/90">
                      {album.title}
                    </p>
                    <p className="truncate text-[9.5px] text-on-surface-variant/40">
                      {album.artist}
                    </p>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-[11px] font-semibold tabular-nums text-on-surface-variant/70">
                      {albumScore(album).toFixed(1)}
                    </span>
                    <span className="text-[8px] font-medium text-on-surface-variant/35">
                      /10
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-[26px] bg-surface-container p-5 sm:p-6">
          <h2 className="font-display text-[18px] font-bold tracking-tight">
            What you reach for
          </h2>
          <div className="mt-5 space-y-4">
            {genres.map((genre) => (
              <div key={genre.name}>
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-[11px] font-medium text-on-surface-variant/75">
                    {genre.name}
                  </span>
                  <span className="text-[9px] tabular-nums text-on-surface-variant/35">
                    {plural(genre.count, "album")}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-primary/10">
                  <div
                    className="h-full rounded-full bg-primary/50"
                    style={{ width: `${(genre.count / maxGenreCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="mt-4 min-w-0 rounded-[26px] bg-surface-container p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-tight">
              Recently added
            </h2>
          </div>
          <span className="text-[10px] text-on-surface-variant/35">Latest four</span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {recent.map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => onOpenAlbum(album.id)}
              className="group flex items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-white/3"
            >
              <AlbumCover
                title={album.title}
                artist={album.artist}
                cover={album.cover}
                accent={album.accent}
                className="h-11 w-11 shrink-0"
                rounded="rounded-[13px]"
                iconSize={13}
              />
              <div className="min-w-0">
                <p className="truncate text-[11.5px] font-semibold text-on-surface/90">
                  {album.title}
                </p>
                <p className="truncate text-[9.5px] text-on-surface-variant/40">
                  {formatDate(album.addedAt)
                    ? `Added ${formatDate(album.addedAt)}`
                    : "No date"}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
}

function MetricCard({ icon, label, value, detail }: MetricCardProps) {
  return (
    <div className="rounded-[24px] bg-surface-container p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-primary-container text-on-primary-container">
          {icon}
        </span>
        <span className="text-[9px] text-on-surface-variant/35">
          {detail}
        </span>
      </div>
      <p className="mt-4 font-display text-[28px] font-bold leading-none tracking-[-0.03em] text-on-surface">
        {value}
      </p>
      <p className="mt-1.5 text-[10px] text-on-surface-variant/50">{label}</p>
    </div>
  );
}
