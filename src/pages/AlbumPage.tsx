import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Clock3,
  Disc3,
  FileText,
  Gauge,
  ListMusic,
  Pencil,
  Tag,
  Trash2,
} from "lucide-react";
import type { Album } from "../types";
import {
  albumTrackSeconds,
  averageTrackRating,
  cn,
  formatDate,
  formatDuration,
  formatTotalDuration,
  plural,
  ratingLabel,
  scoreDistribution,
  scoreTone,
} from "../lib/utils";
import { AlbumCover } from "../components/AlbumCover";
import { ScoreControl, ScoreInput } from "../components/ScoreRating";
import { Button, Dialog, IconButton, SectionLabel, Select } from "../components/ui";

interface AlbumPageProps {
  album: Album;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRateAlbum: (rating: number) => void;
  onRateTrack: (trackId: string, rating: number) => void;
  /** Track to scroll to and flash after a search result opens the album. */
  highlightTrackId?: string;
  animateScore?: boolean;
  showDetails?: boolean;
}

type TrackSort = "number" | "title" | "duration" | "score";

const TRACK_SORTS: { value: TrackSort; label: string }[] = [
  { value: "number", label: "Track number" },
  { value: "title", label: "Title" },
  { value: "duration", label: "Duration" },
  { value: "score", label: "Score" },
];

const TRACK_SORT_ASCENDING: Record<TrackSort, boolean> = {
  number: true,
  title: true,
  duration: true,
  score: false,
};

export function AlbumPage({
  album,
  onBack,
  onEdit,
  onDelete,
  onRateAlbum,
  onRateTrack,
  highlightTrackId,
  animateScore = true,
  showDetails = true,
}: AlbumPageProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [trackSort, setTrackSort] = useState<TrackSort>("number");
  const [sortAscending, setSortAscending] = useState(true);
  const [flashTrackId, setFlashTrackId] = useState<string | null>(null);
  const highlightRowRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const [coverSize, setCoverSize] = useState<number | null>(null);
  const average = averageTrackRating(album.tracks);
  const totalSeconds = albumTrackSeconds(album);
  const rankedTracks = useMemo(
    () =>
      album.tracks
        .filter((track) => track.rating > 0)
        .sort((a, b) => b.rating - a.rating),
    [album.tracks],
  );
  const bestTrack = rankedTracks[0] ?? null;
  const worstTrack = rankedTracks.length > 1 ? rankedTracks[rankedTracks.length - 1] : null;
  const bestTone = bestTrack ? scoreTone(bestTrack.rating) : null;
  const worstTone = worstTrack ? scoreTone(worstTrack.rating) : null;
  const distribution = useMemo(
    () => scoreDistribution(album.tracks.map((track) => track.rating)),
    [album.tracks],
  );
  const maxCount = Math.max(1, ...distribution.map((item) => item.count));

  const trackNumbers = useMemo(
    () => new Map(album.tracks.map((track, index) => [track.id, index + 1])),
    [album.tracks],
  );

  const sortedTracks = useMemo(() => {
    const direction = sortAscending ? 1 : -1;
    const list = [...album.tracks];
    switch (trackSort) {
      case "title":
        return list.sort(
          (a, b) =>
            direction *
            a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
        );
      case "duration":
        return list.sort(
          (a, b) =>
            direction * (a.duration - b.duration) ||
            a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
        );
      case "score":
        return list.sort(
          (a, b) =>
            direction * (a.rating - b.rating) ||
            a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
        );
      default:
        return list.sort(
          (a, b) =>
            direction *
            ((trackNumbers.get(a.id) ?? 0) - (trackNumbers.get(b.id) ?? 0)),
        );
    }
  }, [album.tracks, sortAscending, trackNumbers, trackSort]);

  useEffect(() => {
    if (!highlightTrackId) return;
    setFlashTrackId(highlightTrackId);
    // Let the page settle after navigation, then bring the song into view.
    const scrollTimer = window.setTimeout(() => {
      highlightRowRef.current?.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    }, 80);
    const clearTimer = window.setTimeout(() => setFlashTrackId(null), 2600);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightTrackId, album.id]);

  // On wide layouts, grow the square cover with the info column so an album
  // with a long title or lots of detail still lines up at the top.
  useLayoutEffect(() => {
    const row = headerRef.current;
    const info = infoRef.current;
    if (!row || !info) return;

    let frame = 0;
    const apply = () => {
      if (!window.matchMedia("(min-width: 640px)").matches) {
        setCoverSize(null);
        return;
      }
      const base = window.matchMedia("(min-width: 1024px)").matches ? 248 : 220;
      const cap = Math.round(row.clientWidth * 0.44);
      const next = Math.round(
        Math.min(Math.max(base, info.clientHeight), Math.max(base, cap)),
      );
      setCoverSize(next);
    };

    apply();
    frame = window.requestAnimationFrame(apply);

    const onResize = () => {
      window.cancelAnimationFrame(frame);
      apply();
      frame = window.requestAnimationFrame(apply);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [album.id]);

  const handleTrackSort = (value: TrackSort) => {
    setTrackSort(value);
    setSortAscending(TRACK_SORT_ASCENDING[value]);
  };

  return (
    <div className="page-enter relative isolate pb-[calc(6rem+var(--safe-bottom))]">
      <div className="relative">
        <div className="relative mx-auto w-full max-w-[1500px] px-4 pb-6 pt-2 sm:px-6 sm:pb-9 sm:pt-5 lg:px-8">
          <Button
            variant="ghost"
            size="sm"
            icon={<ArrowLeft size={15} />}
            onClick={onBack}
            className="-ml-2"
          >
            Back to library
          </Button>

          <div
            ref={headerRef}
            className="mt-3 flex flex-col gap-4 sm:mt-7 sm:flex-row sm:items-start sm:gap-7 lg:gap-10"
          >
            <AlbumCover
              title={album.title}
              artist={album.artist}
              cover={album.cover}
              accent={album.accent}
              className="cover-shadow w-full shrink-0 rounded-[24px] sm:w-[220px] lg:w-[248px]"
              style={
                coverSize != null
                  ? { width: coverSize, height: coverSize }
                  : undefined
              }
              rounded="rounded-[24px]"
            />

            <div ref={infoRef} className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/8 px-2.5 py-1 text-[10px] font-semibold tracking-[0.02em] text-on-surface-variant">
                  {album.format}
                </span>
                <span className="text-[11px] text-on-surface-variant/50">{album.year}</span>
                {album.genres.length ? (
                  <span className="text-[11px] text-on-surface-variant/50">
                    {album.genres.join(", ")}
                  </span>
                ) : null}
              </div>

              <h1 className="mt-2 max-w-[900px] text-balance font-display text-[clamp(2rem,4.7vw,4.1rem)] font-bold leading-[0.97] tracking-[-0.05em] text-on-surface text-shadow-sm sm:mt-3">
                {album.title}
              </h1>
              <p className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-on-surface-variant/85 sm:mt-3">
                {album.artist}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-on-surface-variant/55 sm:mt-5">
                <span className="flex items-center gap-1.5">
                  <Disc3 size={13} />
                  {plural(album.tracks.length, "song")}
                </span>
                {totalSeconds > 0 ? (
                  <span className="flex items-center gap-1.5">
                    <Clock3 size={13} />
                    {formatTotalDuration(totalSeconds)}
                  </span>
                ) : null}
                <span className="flex items-center gap-1.5">
                  <CalendarDays size={13} />
                  {formatDate(album.addedAt)
                    ? `Added ${formatDate(album.addedAt)}`
                    : "Added"}
                </span>
              </div>

              <div className="mt-4 grid gap-5 sm:mt-7 sm:grid-cols-[0fr_auto_1fr] sm:items-end">
                <div className="hidden sm:block" />
                <div className="flex flex-wrap items-end justify-center gap-x-7 gap-y-5">
                  <ScoreControl
                    value={album.rating}
                    onChange={onRateAlbum}
                    animateIn={animateScore}
                    showCaption
                    label={
                      album.rating > 0
                        ? `${ratingLabel(album.rating)} album score`
                        : "Rate this album"
                    }
                  />
                  {bestTrack ? (
                    <div className="mb-0.5 hidden w-[196px] shrink-0 space-y-2 pl-5 sm:block">
                      <div>
                        <p className="text-[9px] text-on-surface-variant/45">
                          Best song
                        </p>
                        <p className="mt-0.5 flex items-baseline gap-2">
                          <span
                            className="min-w-0 truncate text-[13px] font-semibold text-on-surface"
                            title={bestTrack.title}
                          >
                            {bestTrack.title}
                          </span>
                          <span
                            className="ml-auto shrink-0 font-display text-[13px] font-bold tabular-nums"
                            style={bestTone ? { color: bestTone.text } : undefined}
                          >
                            {bestTrack.rating.toFixed(1)}
                          </span>
                        </p>
                      </div>
                      {worstTrack ? (
                        <div>
                          <p className="text-[9px] text-on-surface-variant/45">
                            Worst song
                          </p>
                          <p className="mt-0.5 flex items-baseline gap-2">
                            <span
                              className="min-w-0 truncate text-[13px] font-semibold text-on-surface"
                              title={worstTrack.title}
                            >
                              {worstTrack.title}
                            </span>
                            <span
                              className="ml-auto shrink-0 font-display text-[13px] font-bold tabular-nums"
                              style={worstTone ? { color: worstTone.text } : undefined}
                            >
                              {worstTrack.rating.toFixed(1)}
                            </span>
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <div className="hidden items-center gap-2 sm:flex sm:justify-end">
                  <Button
                    variant="tonal"
                    size="sm"
                    icon={<Pencil size={14} />}
                    onClick={onEdit}
                  >
                    Edit album
                  </Button>
                  <IconButton
                    label="Delete album"
                    variant="ghost"
                    onClick={() => setConfirmDelete(true)}
                    className="hover:bg-error/10 hover:text-error"
                  >
                    <Trash2 size={17} />
                  </IconButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        className={cn(
          "mx-auto mt-4 grid w-full max-w-[1500px] gap-8 px-4 sm:mt-8 sm:px-6 lg:px-8",
          showDetails && "lg:grid-cols-[minmax(0,1fr)_310px]",
        )}
      >
        <section>
          <div className="overflow-hidden rounded-[24px] bg-surface-container">
            {album.tracks.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-surface-container-high text-on-surface-variant/50">
                  <FileText size={20} />
                </span>
                <h3 className="mt-4 font-display text-base font-bold text-on-surface">
                  No songs yet
                </h3>
                <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-on-surface-variant/60">
                  Edit this album to add the tracklist, then give each song its own rating.
                </p>
                <Button
                  variant="tonal"
                  size="sm"
                  className="mt-5"
                  icon={<Pencil size={14} />}
                  onClick={onEdit}
                >
                  Add songs
                </Button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-2.5 sm:px-5">
                  <div className="flex min-w-0 items-center gap-2">
                    <ListMusic
                      size={14}
                      className="shrink-0 text-on-surface-variant/45"
                    />
                    <h3 className="text-[12px] font-semibold text-on-surface">
                      Tracks
                    </h3>
                    <span className="text-[11px] tabular-nums text-on-surface-variant/40">
                      {album.tracks.length}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Select
                      value={trackSort}
                      options={TRACK_SORTS}
                      onChange={handleTrackSort}
                      label="Sort tracks"
                      icon={<ArrowUpDown size={13} />}
                      className="w-[148px]"
                      align="end"
                    />
                    <IconButton
                      label={
                        sortAscending ? "Sort descending" : "Sort ascending"
                      }
                      size="sm"
                      onClick={() => setSortAscending((value) => !value)}
                    >
                      {sortAscending ? (
                        <ArrowUp size={14} />
                      ) : (
                        <ArrowDown size={14} />
                      )}
                    </IconButton>
                  </div>
                </div>
                {sortedTracks.map((track) => (
                  <div
                    key={track.id}
                    ref={track.id === highlightTrackId ? highlightRowRef : undefined}
                    className={cn(
                      "group grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.025] sm:grid-cols-[36px_minmax(0,1fr)_auto] sm:px-5",
                      flashTrackId === track.id && "track-highlight",
                    )}
                  >
                    <span className="text-center text-[13px] font-medium tabular-nums text-on-surface-variant/55 transition-colors group-hover:text-on-surface">
                      {String(trackNumbers.get(track.id) ?? 0).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-bold text-on-surface">
                        {track.title}
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-2.5">
                      <span className="text-[11px] tabular-nums text-on-surface-variant/45">
                        {formatDuration(track.duration)}
                      </span>
                      <ScoreInput
                        value={track.rating}
                        onChange={(rating) => onRateTrack(track.id, rating)}
                        size="sm"
                        label={`Score ${track.title}`}
                      />
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>

        {showDetails ? (
          <aside className="space-y-4">
            <div className="rounded-[24px] bg-surface-container p-5">
              <div className="flex items-center gap-2">
                <Gauge size={14} className="text-on-surface-variant/60" />
                <SectionLabel>Score spread</SectionLabel>
              </div>
              <div className="mt-4 space-y-2.5">
                {distribution.map((item) => (
                  <div key={item.label} className="flex items-center gap-3">
                    <span className="w-11 text-[10px] tabular-nums text-on-surface-variant/45">
                      {item.label}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/6">
                      <div
                        className="h-full rounded-full bg-white/30 transition-all duration-500"
                        style={{ width: `${(item.count / maxCount) * 100}%` }}
                      />
                    </div>
                    <span className="w-4 text-right text-[9px] tabular-nums text-on-surface-variant/35">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[24px] bg-surface-container p-5">
              <div className="flex items-center gap-2">
                <FileText size={14} className="text-on-surface-variant/60" />
                <SectionLabel>Notes</SectionLabel>
              </div>
              {album.notes ? (
                <p className="mt-3 whitespace-pre-wrap text-[12px] leading-relaxed text-on-surface-variant/75">
                  {album.notes}
                </p>
              ) : (
                <p className="mt-3 text-[12px] leading-relaxed text-on-surface-variant/40">
                  No notes yet. Add a thought or memory when you edit this album.
                </p>
              )}
              <Button
                variant="text"
                size="sm"
                className="-ml-2 mt-2"
                icon={<Pencil size={12} />}
                onClick={onEdit}
              >
                {album.notes ? "Edit notes" : "Add notes"}
              </Button>
            </div>

            <div className="rounded-[24px] bg-surface-container p-5">
              <SectionLabel>Record details</SectionLabel>
              <dl className="mt-3 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-[10px] text-on-surface-variant/45">
                    <Tag size={11} />
                    Label
                  </dt>
                  <dd className="truncate text-[10px] font-medium text-on-surface-variant/75">
                    {album.label || "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-[10px] text-on-surface-variant/45">
                    <Disc3 size={11} />
                    Format
                  </dt>
                  <dd className="text-[10px] font-medium text-on-surface-variant/75">
                    {album.format}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-[10px] text-on-surface-variant/45">
                    <CalendarDays size={11} />
                    Released
                  </dt>
                  <dd className="text-[10px] font-medium text-on-surface-variant/75">
                    {album.year}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-[10px] text-on-surface-variant/45">
                    <Clock3 size={11} />
                    Runtime
                  </dt>
                  <dd className="text-[10px] font-medium text-on-surface-variant/75">
                    {totalSeconds > 0 ? formatTotalDuration(totalSeconds) : "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-[10px] text-on-surface-variant/45">
                    <Gauge size={11} />
                    Song average
                  </dt>
                  <dd className="text-[10px] font-medium tabular-nums text-on-surface-variant/75">
                    {average > 0 ? average.toFixed(1) : "—"}
                    {average > 0 ? (
                      <span className="ml-0.5 text-on-surface-variant/40">/10</span>
                    ) : null}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
        ) : null}
      </div>

      {/* Mobile: album actions live at the bottom so the tracklist stays high. */}
      <div className="mx-auto mt-5 flex w-full max-w-[1500px] items-center gap-2 px-4 sm:hidden">
        <Button
          variant="tonal"
          size="sm"
          icon={<Pencil size={14} />}
          onClick={onEdit}
          className="flex-1"
        >
          Edit album
        </Button>
        <IconButton
          label="Delete album"
          variant="ghost"
          onClick={() => setConfirmDelete(true)}
          className="hover:bg-error/10 hover:text-error"
        >
          <Trash2 size={17} />
        </IconButton>
      </div>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this album?"
        description={`"${album.title}" and all of its song ratings will be removed from your shelf. This cannot be undone.`}
        footer={
          <>
            <Button variant="text" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                setConfirmDelete(false);
                onDelete();
              }}
            >
              Delete album
            </Button>
          </>
        }
      >
        <div className="rounded-2xl border border-error/15 bg-error/5 p-4 text-[12px] leading-relaxed text-on-surface-variant/70">
          Consider exporting your library first if you want to keep a copy of these
          ratings.
        </div>
      </Dialog>
    </div>
  );
}
