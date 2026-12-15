import { invoke } from "@tauri-apps/api/core";
import {
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Clock3,
  Disc3,
  ImagePlus,
  Music2,
  Plus,
  Save,
  Sparkles,
  Gauge,
  Trash2,
  UploadCloud,
  X,
  Link,
  LoaderCircle,
} from "lucide-react";
import { ALBUM_FORMATS, type Album, type AlbumFormat, type Track } from "../types";
import {
  cn,
  formatDuration,
  formatTotalDuration,
  imageFileToDataUrl,
  imageUrlToDataUrl,
  isImageFile,
  isTauriRuntime,
  normalizeGenres,
  parseDuration,
  plural,
  ratingLabel,
  uid,
} from "../lib/utils";
import { fetchSpotifyAlbum, type SpotifyAlbumData } from "../lib/spotify";
import { AlbumCover } from "../components/AlbumCover";
import { GenreCombobox } from "../components/GenreCombobox";
import { ScoreBadge, ScoreControl, ScoreInput } from "../components/ScoreRating";
import {
  Button,
  Chip,
  FormField,
  IconButton,
  SectionLabel,
  inputClassName,
  textareaClassName,
} from "../components/ui";

interface TrackDraft {
  id: string;
  title: string;
  duration: string;
  rating: number;
}

interface CreateAlbumPageProps {
  initialAlbum?: Album;
  onCancel: () => void;
  onSave: (album: Album) => Promise<void>;
}

const accents = [
  "#f2a878",
  "#ffcf9e",
  "#e8c58d",
  "#d8b26e",
  "#8fb8ff",
  "#c6a9f2",
  "#cda6ff",
  "#f2a3ba",
  "#b9c8f2",
  "#9aa8a5",
];

const currentYear = new Date().getFullYear();

function trackToDraft(track: Track): TrackDraft {
  return {
    id: track.id,
    title: track.title,
    duration: track.duration > 0 ? formatDuration(track.duration) : "",
    rating: track.rating,
  };
}

function newTrackDraft(): TrackDraft {
  return { id: uid("track"), title: "", duration: "", rating: 0 };
}

export function CreateAlbumPage({
  initialAlbum,
  onCancel,
  onSave,
}: CreateAlbumPageProps) {
  const editing = Boolean(initialAlbum);
  const fileInput = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(initialAlbum?.title ?? "");
  const [artist, setArtist] = useState(initialAlbum?.artist ?? "");
  const [year, setYear] = useState(String(initialAlbum?.year ?? currentYear));
  const [genres, setGenres] = useState<string[]>(initialAlbum?.genres ?? []);
  const [format, setFormat] = useState<AlbumFormat>(initialAlbum?.format ?? "Vinyl");
  const [label, setLabel] = useState(initialAlbum?.label ?? "");
  const [notes, setNotes] = useState(initialAlbum?.notes ?? "");
  const [cover, setCover] = useState(initialAlbum?.cover ?? "");
  const [accent, setAccent] = useState(initialAlbum?.accent ?? accents[0]);
  const [rating, setRating] = useState(initialAlbum?.rating ?? 0);
  const [tracks, setTracks] = useState<TrackDraft[]>(
    initialAlbum?.tracks.length
      ? initialAlbum.tracks.map(trackToDraft)
      : Array.from({ length: 3 }, newTrackDraft),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [artworkError, setArtworkError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [spotifyUrl, setSpotifyUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");

  const handleImport = async () => {
    if (!spotifyUrl.trim()) return;
    const match = spotifyUrl.match(/album\/([a-zA-Z0-9]{22})/);
    const id = match
      ? match[1]
      : spotifyUrl.match(/spotify:album:([a-zA-Z0-9]{22})/)?.[1] ||
        (spotifyUrl.trim().length === 22 ? spotifyUrl.trim() : null);

    if (!id) {
      setImportError("Please enter a valid Spotify album link or ID.");
      return;
    }

    setImporting(true);
    setImportError("");

    try {
      const data = isTauriRuntime()
        ? ((await invoke("import_spotify_album", { albumId: id })) as SpotifyAlbumData)
        : await fetchSpotifyAlbum(id);

      if (data.title) setTitle(data.title);
      if (data.artist) setArtist(data.artist);
      if (data.year > 0) setYear(String(data.year));
      if (data.genres.length) setGenres(data.genres);
      if (data.accent) setAccent(data.accent);

      if (data.cover) {
        try {
          setCover(await imageUrlToDataUrl(data.cover));
        } catch {
          setCover(data.cover);
        }
      }

      if (data.tracks.length) {
        setTracks(
          data.tracks.map((track) => ({
            id: uid("track"),
            title: track.title,
            duration: track.duration > 0 ? formatDuration(track.duration) : "",
            rating: 0,
          })),
        );
      }

      setErrors({});
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : "Failed to import album from Spotify.",
      );
    } finally {
      setImporting(false);
    }
  };

  const runtime = useMemo(
    () =>
      tracks.reduce((total, track) => total + parseDuration(track.duration), 0),
    [tracks],
  );
  const filledTracks = tracks.filter((track) => track.title.trim()).length;

  const updateTrack = (id: string, patch: Partial<TrackDraft>) => {
    setTracks((current) =>
      current.map((track) => (track.id === id ? { ...track, ...patch } : track)),
    );
  };

  const removeTrack = (id: string) => {
    setTracks((current) => {
      const next = current.filter((track) => track.id !== id);
      return next.length ? next : [newTrackDraft()];
    });
  };

  const moveTrack = (index: number, direction: -1 | 1) => {
    setTracks((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const processFile = async (file: File) => {
    setArtworkError("");
    if (!isImageFile(file)) {
      setArtworkError("Choose an image file (JPG, PNG, WebP, or GIF).");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setArtworkError("That image is larger than 15 MB. Try a smaller file.");
      return;
    }
    try {
      setCover(await imageFileToDataUrl(file));
    } catch (error) {
      setArtworkError(
        error instanceof Error ? error.message : "Could not process that image.",
      );
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void processFile(file);
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = "Give the album a title.";
    if (!artist.trim()) next.artist = "Who made it?";
    const parsedYear = Number(year);
    if (
      !Number.isInteger(parsedYear) ||
      parsedYear < 1900 ||
      parsedYear > currentYear + 1
    ) {
      // The Rust record stores the year as an integer, so a decimal would make
      // the whole save fail once it reaches SQLite.
      next.year = `Enter a whole year between 1900 and ${currentYear + 1}.`;
    }
    // Duration is optional — an empty runtime is stored as zero.
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validate() || saving) return;

    const cleanTracks: Track[] = tracks
      .filter((track) => track.title.trim())
      .map((track) => ({
        id: track.id,
        title: track.title.trim(),
        duration: parseDuration(track.duration),
        rating: track.rating,
      }));

    const album: Album = {
      id: initialAlbum?.id ?? uid("album"),
      title: title.trim(),
      artist: artist.trim(),
      year: Number(year),
      genres: normalizeGenres(genres),
      format,
      label: label.trim(),
      cover,
      accent,
      rating,
      notes: notes.trim(),
      addedAt: initialAlbum?.addedAt ?? new Date().toISOString(),
      tracks: cleanTracks,
    };

    setSaving(true);
    try {
      await onSave(album);
    } catch {
      // The library layer has already surfaced the failure; keep the form
      // open with the user's input so they can try again.
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="page-enter pb-[calc(6rem+var(--safe-bottom))]">
      <div className="sticky top-0 z-20 bg-surface/90 pt-[var(--safe-top)] backdrop-blur-xl">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary/45 to-transparent"
        />
        <div className="mx-auto flex w-full max-w-[1500px] items-center gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <IconButton label="Cancel" onClick={onCancel} size="sm">
            <ArrowLeft size={18} />
          </IconButton>
          <div className="min-w-0">
            <h1 className="truncate font-display text-title-medium text-on-surface">
              {editing ? initialAlbum?.title : "Add an album"}
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="text" size="sm" onClick={onCancel} type="button" className="hidden sm:inline-flex">
              Cancel
            </Button>
            <Button
              variant="filled"
              size="sm"
              type="submit"
              icon={saving ? undefined : <Save size={14} />}
              disabled={saving}
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Add to shelf"}
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-8 grid w-full max-w-[1500px] gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_330px] lg:px-8">
        <div className="space-y-5">
          {!editing ? (
            <section className="rounded-md bg-surface-container p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-container-high text-on-surface-variant">
                  <Link size={17} />
                </span>
                <div>
                  <h2 className="font-display text-title-medium">
                    Import from Spotify
                  </h2>
                </div>
              </div>

              <div className="mt-5 flex gap-2">
                <input
                  type="text"
                  placeholder="https://open.spotify.com/album/..."
                  aria-label="Spotify album link"
                  value={spotifyUrl}
                  onChange={(e) => {
                    setSpotifyUrl(e.target.value);
                    if (importError) setImportError("");
                  }}
                  className={cn(inputClassName, "flex-1")}
                />
                <Button
                  variant="tonal"
                  onClick={handleImport}
                  disabled={importing || !spotifyUrl.trim()}
                  icon={
                    importing ? (
                      <LoaderCircle className="animate-spin" size={18} />
                    ) : (
                      <Plus size={15} />
                    )
                  }
                  className="h-11 shrink-0 px-4"
                >
                  {importing ? "Importing…" : "Import"}
                </Button>
              </div>
              {importError && (
                <p className="mt-2 text-body-small text-error">{importError}</p>
              )}
            </section>
          ) : null}

          <section className="rounded-md bg-surface-container p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-container-high text-on-surface-variant">
                <ImagePlus size={17} />
              </span>
              <div>
                <h2 className="font-display text-title-medium">
                  Artwork
                </h2>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-5 sm:flex-row">
              <div className="w-full shrink-0 sm:max-w-[190px]">
                <AlbumCover
                  title={title || "Untitled album"}
                  artist={artist || "Unknown artist"}
                  cover={cover}
                  accent={accent}
                  className="w-full"
                  rounded="rounded-lg"
                />
              </div>

              <div className="flex-1">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInput.current?.click()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      fileInput.current?.click();
                    }
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={cn(
                    "flex min-h-[124px] cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-outline px-4 py-5 text-center transition-colors",
                    dragging
                      ? "bg-on-surface/12"
                      : "bg-surface-container-high hover:bg-surface-container-highest",
                  )}
                >
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-surface-container-highest text-on-surface-variant">
                    <UploadCloud size={17} />
                  </span>
                  <p className="mt-2 text-label-large text-on-surface">
                    {cover ? "Replace cover image" : "Drop artwork here, or browse"}
                  </p>
                  <p className="mt-1 text-body-small text-on-surface-variant">
                    JPG, PNG, WebP, up to 15 MB
                  </p>
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void processFile(file);
                    event.target.value = "";
                  }}
                />

                {artworkError ? (
                  <p className="mt-2 text-body-small text-error">{artworkError}</p>
                ) : null}

                <div className="mt-4">
                  <span className="text-label-large text-on-surface-variant">Accent</span>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {accents.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Use accent ${color}`}
                        aria-pressed={accent === color}
                        onClick={() => setAccent(color)}
                        className={cn(
                          "h-6 w-6 rounded-full transition-transform hover:scale-110",
                          accent === color
                            ? "ring-2 ring-on-surface ring-offset-2 ring-offset-surface-container"
                            : "ring-1 ring-outline",
                        )}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                    <label className="relative ml-0.5 grid h-6 w-6 cursor-pointer place-items-center overflow-hidden rounded-full border border-outline">
                      <span className="text-label-small text-on-surface-variant">+</span>
                      <input
                        type="color"
                        value={accent}
                        onChange={(event) => setAccent(event.target.value)}
                        className="absolute inset-0 cursor-pointer opacity-0"
                        aria-label="Custom accent color"
                      />
                    </label>
                  </div>
                </div>
                {cover ? (
                  <button
                    type="button"
                    onClick={() => setCover("")}
                    className="press state-layer mt-3 flex min-h-10 items-center gap-1.5 rounded-full px-2 text-label-large text-on-surface-variant transition-colors hover:text-error"
                  >
                    <X size={14} />
                    Remove uploaded artwork
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          <section className="rounded-md bg-surface-container p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-container-high text-on-surface-variant">
                <Disc3 size={17} />
              </span>
              <div>
                <h2 className="font-display text-title-medium">
                  Details
                </h2>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <FormField label="Album title" required error={errors.title} className="sm:col-span-2">
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. The record you keep replaying"
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Artist" required error={errors.artist}>
                <input
                  value={artist}
                  onChange={(event) => setArtist(event.target.value)}
                  placeholder="Who made it?"
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Release year" error={errors.year}>
                <input
                  type="number"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                  min={1900}
                  max={currentYear + 1}
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Genres">
                <GenreCombobox value={genres} onChange={setGenres} />
              </FormField>
              <FormField label="Label">
                <input
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Optional"
                  className={inputClassName}
                />
              </FormField>
            </div>

            <div className="mt-4">
              <span className="mb-2 block text-label-large text-on-surface-variant">
                Format
              </span>
              <div className="flex flex-wrap gap-2">
                {ALBUM_FORMATS.map((item) => (
                  <Chip
                    key={item}
                    selected={format === item}
                    onClick={() => setFormat(item)}
                  >
                    {item}
                  </Chip>
                ))}
              </div>
            </div>

            <FormField label="Notes" className="mt-4">
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                placeholder="What did this record make you feel?"
                className={textareaClassName}
              />
            </FormField>
          </section>

          <section className="rounded-md bg-surface-container p-5 sm:p-6">
            <div className="flex flex-wrap items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary-container text-on-secondary-container">
                <Music2 size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-title-medium">
                  Tracklist
                </h2>
              </div>
              <span className="rounded-sm bg-surface-container-high px-3 py-1.5 text-label-medium tabular-nums text-on-surface-variant">
                {filledTracks} songs, {runtime > 0 ? formatTotalDuration(runtime) : "0 min"}
              </span>
            </div>

            <div className="mt-5 space-y-2">
              <div className="grid grid-cols-[20px_minmax(0,1fr)_62px_76px_28px] items-center gap-1.5 px-1 pb-2 text-label-small text-on-surface-variant sm:grid-cols-[28px_minmax(0,1fr)_96px_128px_32px] sm:gap-3">
                <span className="text-center">#</span>
                <span>Song title</span>
                <span>Length</span>
                <span>Score</span>
                <span />
              </div>
              {tracks.map((track, index) => (
                <div
                  key={track.id}
                  className="group grid grid-cols-[20px_minmax(0,1fr)_62px_76px_28px] items-center gap-1.5 rounded-sm px-1 py-1 transition-colors hover:bg-on-surface/6 sm:grid-cols-[28px_minmax(0,1fr)_96px_128px_32px] sm:gap-3"
                >
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-label-medium tabular-nums text-on-surface-variant">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <input
                    value={track.title}
                    onChange={(event) => updateTrack(track.id, { title: event.target.value })}
                    placeholder={`Track ${index + 1}`}
                    aria-label={`Track ${index + 1} title`}
                    className="h-12 w-full rounded-xs border border-transparent bg-transparent px-2.5 text-body-large font-medium text-on-surface outline-none transition-colors placeholder:text-on-surface-variant hover:border-outline hover:bg-surface-container-lowest focus:border-primary focus:bg-surface-container-lowest"
                  />
                  <input
                    value={track.duration}
                    onChange={(event) =>
                      updateTrack(track.id, { duration: event.target.value })
                    }
                    placeholder="3:45"
                    aria-label={`Track ${index + 1} length`}
                    className="h-12 w-full rounded-xs border border-transparent bg-transparent px-2 text-center text-body-medium tabular-nums text-on-surface-variant outline-none transition-colors placeholder:text-on-surface-variant hover:border-outline hover:bg-surface-container-lowest focus:border-primary focus:bg-surface-container-lowest"
                  />
                  <div className="flex justify-center">
                    <ScoreInput
                      value={track.rating}
                      onChange={(value) => updateTrack(track.id, { rating: value })}
                      size="xs"
                      label={`Score track ${index + 1}`}
                    />
                  </div>
                  <div className="flex items-center justify-center gap-0.5">
                    <div className="hidden flex-col opacity-0 transition-opacity group-hover:opacity-100 sm:flex">
                      <button
                        type="button"
                        aria-label="Move track up"
                        disabled={index === 0}
                        onClick={() => moveTrack(index, -1)}
                        className="grid h-5 w-6 place-items-center rounded-xs text-on-surface-variant hover:text-on-surface disabled:opacity-38"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        aria-label="Move track down"
                        disabled={index === tracks.length - 1}
                        onClick={() => moveTrack(index, 1)}
                        className="grid h-5 w-6 place-items-center rounded-xs text-on-surface-variant hover:text-on-surface disabled:opacity-38"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove track ${index + 1}`}
                      onClick={() => removeTrack(track.id)}
                      className="press state-layer grid h-10 w-10 place-items-center rounded-full text-on-surface-variant opacity-100 transition-colors hover:text-error sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="tonal"
                size="sm"
                icon={<Plus size={14} />}
                onClick={() => setTracks((current) => [...current, newTrackDraft()])}
              >
                Add another song
              </Button>
            </div>
          </section>

          <section className="rounded-md bg-surface-container p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-4">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-container-high text-on-surface-variant">
                <Gauge size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-title-medium">
                  Your album score
                </h2>
              </div>
              <span className="rounded-sm bg-surface-container-high px-3 py-1.5 text-label-medium text-on-surface-variant">
                {rating > 0 ? ratingLabel(rating) : "Not rated"}
              </span>
            </div>
            <ScoreControl
              className="mt-5"
              value={rating}
              onChange={setRating}
              label="Drag or type a score"
            />
          </section>

          <div className="flex items-center justify-end gap-4 rounded-md bg-surface-container-low px-5 py-4">
            <Button
              type="submit"
              variant="filled"
              size="md"
              icon={saving ? undefined : <Check size={15} />}
              disabled={saving}
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Add to shelf"}
            </Button>
          </div>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-[92px] space-y-4">
            <div className="rounded-lg bg-surface-container p-4">
              <div className="mb-3 flex items-center justify-between">
                <SectionLabel>Live preview</SectionLabel>
                <Sparkles size={18} className="text-on-surface-variant" />
              </div>
              <div className="overflow-hidden rounded-md bg-surface-container-lowest p-3">
                <AlbumCover
                  title={title || "Untitled album"}
                  artist={artist || "Unknown artist"}
                  cover={cover}
                  accent={accent}
                  className="cover-shadow w-full"
                  rounded="rounded-md"
                />
                <div className="mt-3.5 px-1">
                  <p className="truncate font-display text-title-medium text-on-surface">
                    {title || "Untitled album"}
                  </p>
                  <p className="mt-0.5 truncate text-body-small text-on-surface-variant">
                    {artist || "Unknown artist"}, {year || "—"}
                  </p>
                  <div className="mt-3 flex items-center justify-between pt-3">
                    <div className="flex items-center gap-1.5 text-label-small text-on-surface-variant">
                      <Music2 size={14} />
                      {plural(filledTracks, "song")}
                      {runtime > 0 ? (
                        <>
                          <Clock3 size={14} />
                          {formatTotalDuration(runtime)}
                        </>
                      ) : null}
                    </div>
                    {rating > 0 ? (
                      <ScoreBadge value={rating} showSuffix />
                    ) : (
                      <span className="text-label-small text-on-surface-variant">
                        Unrated
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

          </div>
        </aside>
      </div>
    </form>
  );
}
