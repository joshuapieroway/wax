import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Disc3, RefreshCw } from "lucide-react";
import { listen } from "@tauri-apps/api/event";
import type { Album, Toast, View } from "./types";
import { plural, isTauriRuntime } from "./lib/utils";
import {
  deleteAlbum,
  exportLibrary,
  importLibrary,
  loadAlbums,
  parseLibrary,
  saveAlbum,
} from "./lib/api";
import { applyWaxTheme, WAX_THEME_IDS, type WaxThemeId } from "./lib/theme";
import { usePersistedState } from "./lib/usePersistedState";
import { MobileNav } from "./components/MobileNav";
import { AlbumWash } from "./components/AlbumWash";
import { SettingsDialog } from "./components/SettingsDialog";
import { TopBar } from "./components/TopBar";
import { PullIndicator } from "./components/PullIndicator";
import { ToastStack } from "./components/Toast";
import { Button } from "./components/ui";
import { useElasticScroll } from "./lib/useElasticScroll";
import { LibraryPage } from "./pages/LibraryPage";
import { AlbumPage } from "./pages/AlbumPage";
import { SongsPage } from "./pages/SongsPage";
import { StatsPage } from "./pages/StatsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { CreateAlbumPage } from "./pages/CreateAlbumPage";

const MOTION_KEY = "wax.reduce-motion";
const DETAILS_KEY = "wax.show-album-details";

interface WaxHistoryState {
  wax: true;
  view: View;
  settingsOpen: boolean;
}

function sameView(a: View, b: View) {
  if (a.name !== b.name) return false;
  if ("albumId" in a && "albumId" in b) return a.albumId === b.albumId;
  return true;
}

function readReduceMotion() {
  try {
    const stored = localStorage.getItem(MOTION_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch {
    // Fall through to the system preference.
  }
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function readShowAlbumDetails() {
  try {
    const stored = localStorage.getItem(DETAILS_KEY);
    if (stored === "0") return false;
    if (stored === "1") return true;
  } catch {
    // Fall through to the default.
  }
  return true;
}

export default function App() {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [view, setView] = useState<View>({ name: "library" });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [importing, setImporting] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(readReduceMotion);
  const [showAlbumDetails, setShowAlbumDetails] = useState(readShowAlbumDetails);
  const [colorMode, setColorMode] = usePersistedState<"system" | "custom">(
    "wax.color-mode",
    "system",
    ["system", "custom"],
  );
  const [themeId, setThemeId] = usePersistedState<WaxThemeId>(
    "wax.color-theme",
    WAX_THEME_IDS[0],
    WAX_THEME_IDS,
  );
  const isFormView = view.name === "create" || view.name === "edit";
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const toastId = useRef(0);
  const timers = useRef<number[]>([]);
  const historyReady = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const stored = await loadAlbums();
      setAlbums(stored);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Could not open your local library.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Another device pushed changes through the sync host: refresh in place.
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listen("library-changed", () => void load())
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [load]);

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    if (view.name === "album" && view.highlightTrackId) return;
    scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);

  useEffect(() => {
    const title =
      view.name === "create"
        ? "New album"
        : view.name === "edit"
          ? "Edit album"
          : view.name === "library"
            ? "Library"
            : view.name === "songs"
              ? "Songs"
              : view.name === "stats"
                ? "Insights"
                : view.name === "settings"
                  ? "Settings"
                  : "Album";
    document.title = `${title} · Wax`;
  }, [view]);

  // Apply the chosen palette immediately, and keep following the wallpaper
  // palette while System colors is on.
  useEffect(() => {
    const choice = colorMode === "system" ? "system" : themeId;
    const sync = () => applyWaxTheme(choice);
    sync();
    if (colorMode !== "system") return;
    window.addEventListener("wax:system-colors", sync);
    return () => window.removeEventListener("wax:system-colors", sync);
  }, [colorMode, themeId]);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, action?: Toast["action"]) => {
      const id = ++toastId.current;
      setToasts((current) => [...current.slice(-2), { id, message, action }]);
      const timer = window.setTimeout(() => dismissToast(id), 3600);
      timers.current.push(timer);
    },
    [dismissToast],
  );

  // Pull-to-refresh re-reads the library without replacing it with the
  // first-load skeleton. Hold the indicator long enough for two shape
  // morphs to read, since a local read finishes in a few milliseconds.
  const refresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    const started = performance.now();
    try {
      const stored = await loadAlbums();
      setAlbums(stored);
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : "Could not refresh your library.",
      );
    } finally {
      const remaining = 1400 - (performance.now() - started);
      if (remaining > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, remaining));
      }
      setRefreshing(false);
    }
  }, [pushToast, refreshing]);

  useElasticScroll(scrollRef, pageRef, {
    enabled: !isFormView,
    onRefresh: () => void refresh(),
    onProgress: (value) => setPulling(value > 0),
  });

  const navigate = useCallback((next: View) => {
    setView(next);
    if (next.name !== "library" && next.name !== "songs") setSearch("");
  }, []);

  /** Step back one view, falling back to the library on a fresh session. */
  const goBack = useCallback(() => {
    const state = history.state as WaxHistoryState | null;
    if (state?.wax && history.length > 1) {
      history.back();
      return;
    }
    navigate({ name: "library" });
  }, [navigate]);

  const openAdd = useCallback(() => {
    setSearch("");
    setView({ name: "create" });
  }, []);

  const openAlbum = useCallback(
    (albumId: string) => {
      setSearch("");
      setView({ name: "album", albumId });
    },
    [],
  );

  /** Opens an album and briefly highlights the song found via search. */
  const openAlbumAtTrack = useCallback((albumId: string, trackId: string) => {
    setSearch("");
    setView({ name: "album", albumId, highlightTrackId: trackId });
  }, []);

  // Mirror navigation into the WebView history so Android's back gesture
  // (and the browser back button) walks through views instead of exiting.
  useEffect(() => {
    if (!historyReady.current) {
      historyReady.current = true;
      history.replaceState({ wax: true, view, settingsOpen: false }, "");
      return;
    }

    const state = { wax: true, view, settingsOpen };
    const current = history.state as WaxHistoryState | null;
    if (
      current?.wax &&
      sameView(current.view, view) &&
      Boolean(current.settingsOpen) === settingsOpen
    ) {
      return;
    }

    // Settings is a transient overlay: closing it (or navigating away from
    // it) replaces the entry rather than stacking one the back gesture would
    // reopen.
    if (current?.wax && current.settingsOpen) {
      history.replaceState({ ...state, settingsOpen: false }, "");
      return;
    }

    // Saving a form shows the album instead of the form: replace the editor
    // entry so Back returns to where the editor was opened from rather than
    // resurrecting a blank form.
    const leavingForm =
      current?.wax &&
      (current.view.name === "create" || current.view.name === "edit") &&
      view.name === "album";
    if (leavingForm) {
      history.replaceState(state, "");
      return;
    }

    history.pushState(state, "");
  }, [view, settingsOpen]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const state = event.state as WaxHistoryState | null;
      if (!state?.wax || !state.view) return;
      setView(state.view);
      setSettingsOpen(Boolean(state.settingsOpen));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (settingsOpen) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (!typing && event.key.toLowerCase() === "n" && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        openAdd();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openAdd, settingsOpen]);

  const handleSearch = useCallback(
    (value: string) => {
      setSearch(value);
      if (value && view.name !== "library" && view.name !== "songs") {
        setView({ name: "library" });
      }
    },
    [view.name],
  );

  const activeAlbum = useMemo(() => {
    if (view.name === "album" || view.name === "edit") {
      return albums.find((album) => album.id === view.albumId) ?? null;
    }
    return null;
  }, [albums, view]);

  useEffect(() => {
    if ((view.name === "album" || view.name === "edit") && !activeAlbum && !loading) {
      setView({ name: "library" });
    }
  }, [activeAlbum, loading, view.name]);

  const handleSaveAlbum = async (album: Album) => {
    const exists = albums.some((entry) => entry.id === album.id);
    try {
      await saveAlbum(album);
    } catch (error) {
      // Leave the library untouched when the write fails: showing a record
      // that was never persisted is worse than keeping the form open.
      pushToast(
        error instanceof Error ? error.message : "Could not save that album.",
      );
      throw error;
    }
    setAlbums((current) =>
      exists
        ? current.map((entry) => (entry.id === album.id ? album : entry))
        : [album, ...current],
    );
    setView({ name: "album", albumId: album.id });
    pushToast(exists ? "Album changes saved." : `"${album.title}" added to your shelf.`);
  };

  const handleRateAlbum = (albumId: string, rating: number) => {
    const album = albums.find((entry) => entry.id === albumId);
    if (!album) return;
    const updated = { ...album, rating };
    setAlbums((current) =>
      current.map((entry) => (entry.id === albumId ? updated : entry)),
    );
    void saveAlbum(updated).catch(() => {
      // Roll back only if no newer rating replaced this optimistic update.
      setAlbums((current) =>
        current.map((entry) => (entry === updated ? album : entry)),
      );
      pushToast("That rating could not be saved.");
    });
    pushToast(
      rating > 0
        ? `"${album.title}" scored ${rating.toFixed(1)} out of 10.`
        : `Rating cleared for "${album.title}".`,
    );
  };

  const handleRateTrack = (albumId: string, trackId: string, rating: number) => {
    const album = albums.find((entry) => entry.id === albumId);
    const track = album?.tracks.find((entry) => entry.id === trackId);
    if (!album || !track) return;
    const updated = {
      ...album,
      tracks: album.tracks.map((entry) =>
        entry.id === trackId ? { ...entry, rating } : entry,
      ),
    };
    setAlbums((current) =>
      current.map((entry) => (entry.id === albumId ? updated : entry)),
    );
    void saveAlbum(updated).catch(() => {
      setAlbums((current) =>
        current.map((entry) => (entry === updated ? album : entry)),
      );
      pushToast("That song rating could not be saved.");
    });
    pushToast(
      rating > 0
        ? `"${track.title}" scored ${rating.toFixed(1)} out of 10.`
        : `Rating cleared for "${track.title}".`,
    );
  };

  const handleDeleteAlbum = async (album: Album) => {
    setAlbums((current) => current.filter((entry) => entry.id !== album.id));
    setView({ name: "library" });
    try {
      await deleteAlbum(album.id);
      pushToast(`"${album.title}" removed from your shelf.`, {
        label: "Undo",
        run: () => {
          setAlbums((current) => [album, ...current.filter((entry) => entry.id !== album.id)]);
          void saveAlbum(album).catch(() => {
            setAlbums((current) => current.filter((entry) => entry.id !== album.id));
            pushToast("Could not restore that album.");
          });
        },
      });
    } catch {
      setAlbums((current) => [album, ...current.filter((entry) => entry.id !== album.id)]);
      pushToast("Could not delete that album.");
    }
  };

  const handleReduceMotionChange = useCallback((value: boolean) => {
    setReduceMotion(value);
    try {
      localStorage.setItem(MOTION_KEY, value ? "1" : "0");
    } catch {
      // The preference still applies for this session.
    }
  }, []);

  const handleShowAlbumDetailsChange = useCallback((value: boolean) => {
    setShowAlbumDetails(value);
    try {
      localStorage.setItem(DETAILS_KEY, value ? "1" : "0");
    } catch {
      // The preference still applies for this session.
    }
  }, []);

  const handleSystemColorsChange = useCallback(
    (value: boolean) => {
      setColorMode(value ? "system" : "custom");
    },
    [setColorMode],
  );

  const handleThemeChange = useCallback(
    (id: WaxThemeId) => {
      setThemeId(id);
      setColorMode("custom");
    },
    [setColorMode, setThemeId],
  );

  const handleExport = useCallback(async () => {
    if (albums.length === 0) return;
    try {
      // Read back from storage so the export carries the per-album sync stamps.
      const latest = await loadAlbums();
      const name = await exportLibrary(latest);
      pushToast(name ? `Library exported to ${name}.` : "Library exported.");
    } catch {
      pushToast("Could not export your library.");
    }
  }, [albums.length, pushToast]);

  const handleImport = useCallback(
    async (file: File) => {
      setImporting(true);
      try {
        const imported = parseLibrary(await file.text());
        const merged = await importLibrary(imported);
        setAlbums(merged);
        pushToast(
          imported.length === 0
            ? "That export had no albums."
            : `Merged ${plural(imported.length, "album")} from that file.`,
        );
      } catch (error) {
        pushToast(
          error instanceof Error && error.message === "not-a-library"
            ? "That file is not a Wax library export."
            : "Could not import that file.",
        );
      } finally {
        setImporting(false);
      }
    },
    [pushToast],
  );

  const page = (() => {
    if (loading) return <LoadingState />;

    if (loadError) {
      return (
        <div className="mx-auto flex min-h-[70vh] w-full max-w-lg flex-col items-center justify-center px-6 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-error-container text-on-error-container">
            <Disc3 size={23} />
          </span>
          <h1 className="mt-5 font-display text-headline-small text-on-surface">The shelf did not open</h1>
          <p className="mt-2 text-body-medium text-on-surface-variant">
            {loadError}
          </p>
          <Button
            variant="tonal"
            className="mt-6"
            icon={<RefreshCw size={15} />}
            onClick={() => void load()}
          >
            Try again
          </Button>
        </div>
      );
    }

    if (view.name === "create") {
      return (
        <CreateAlbumPage
          onCancel={goBack}
          onSave={handleSaveAlbum}
        />
      );
    }

    if (view.name === "edit") {
      return activeAlbum ? (
        <CreateAlbumPage
          initialAlbum={activeAlbum}
          onCancel={goBack}
          onSave={handleSaveAlbum}
        />
      ) : null;
    }

    if (view.name === "album") {
      return activeAlbum ? (
        <AlbumPage
          album={activeAlbum}
          onBack={goBack}
          onEdit={() => setView({ name: "edit", albumId: activeAlbum.id })}
          onDelete={() => void handleDeleteAlbum(activeAlbum)}
          onRateAlbum={(rating) => handleRateAlbum(activeAlbum.id, rating)}
          onRateTrack={(trackId, rating) =>
            handleRateTrack(activeAlbum.id, trackId, rating)
          }
          highlightTrackId={view.highlightTrackId}
          animateScore={!reduceMotion}
          showDetails={showAlbumDetails}
        />
      ) : null;
    }

    if (view.name === "songs") {
      return (
        <SongsPage
          albums={albums}
          search={search}
          onOpenAlbum={openAlbum}
          onRateTrack={handleRateTrack}
          onAdd={openAdd}
        />
      );
    }

    if (view.name === "stats") {
      return <StatsPage albums={albums} onOpenAlbum={openAlbum} onAdd={openAdd} />;
    }

    if (view.name === "settings") {
      return (
        <SettingsPage
          albums={albums}
          reduceMotion={reduceMotion}
          onReduceMotionChange={handleReduceMotionChange}
          showAlbumDetails={showAlbumDetails}
          onShowAlbumDetailsChange={handleShowAlbumDetailsChange}
          systemColors={colorMode === "system"}
          onSystemColorsChange={handleSystemColorsChange}
          themeId={themeId}
          onThemeChange={handleThemeChange}
          onExport={() => void handleExport()}
          onImport={(file) => void handleImport(file)}
          importing={importing}
        />
      );
    }

    return (
      <LibraryPage
        albums={albums}
        search={search}
        onOpenAlbum={openAlbum}
        onAdd={openAdd}
        mode={view.name === "albums" ? "albums" : "library"}
      />
    );
  })();

  const albumWash = view.name === "album" ? activeAlbum : null;

  return (
    <div className="relative flex h-dvh overflow-hidden bg-surface">
      {albumWash ? <AlbumWash album={albumWash} /> : null}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <main
          ref={scrollRef}
          className="relative flex-1 overflow-y-auto overscroll-y-none"
        >
          {!isFormView ? (
            <TopBar
              albums={albums}
              view={view}
              search={search}
              onSearch={handleSearch}
              onPickAlbum={openAlbum}
              onPickTrack={openAlbumAtTrack}
              onAdd={openAdd}
              onSettings={() => setSettingsOpen(true)}
              onNavigate={navigate}
              overWash={Boolean(albumWash)}
            />
          ) : null}
          <div ref={pageRef}>
            <div key={`${view.name}-${view.name === "album" || view.name === "edit" ? view.albumId : ""}`}>
              {page}
            </div>
          </div>
          {!isFormView ? (
            <PullIndicator
              active={pulling}
              refreshing={refreshing}
              reduced={reduceMotion}
            />
          ) : null}
        </main>
      </div>
      <MobileNav
        view={view.name}
        onNavigate={(next) => {
          setSettingsOpen(false);
          navigate(next);
        }}
      />
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        albums={albums}
        reduceMotion={reduceMotion}
        onReduceMotionChange={handleReduceMotionChange}
        showAlbumDetails={showAlbumDetails}
        onShowAlbumDetailsChange={handleShowAlbumDetailsChange}
        systemColors={colorMode === "system"}
        onSystemColorsChange={handleSystemColorsChange}
        themeId={themeId}
        onThemeChange={handleThemeChange}
        onExport={() => void handleExport()}
        onImport={(file) => void handleImport(file)}
        importing={importing}
      />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function LoadingState() {
  return (
    <div className="mx-auto w-full max-w-[1680px] px-4 pb-24 pt-8 sm:px-6 lg:px-8">
      <div className="h-3 w-24 animate-pulse rounded-full bg-surface-container-high" />
      <div className="mt-3 h-9 w-48 animate-pulse rounded-sm bg-surface-container-high" />
      <div className="mt-3 h-3 w-64 animate-pulse rounded-full bg-surface-container-high" />
      <div className="mt-9 flex gap-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-9 w-20 animate-pulse rounded-sm bg-surface-container-high" />
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {Array.from({ length: 12 }).map((_, index) => (
          <div key={index} className="animate-pulse">
            <div className="aspect-square rounded-md bg-surface-container-high" />
            <div className="mt-3 h-3 w-3/4 rounded-full bg-surface-container-high" />
            <div className="mt-2 h-2.5 w-1/2 rounded-full bg-surface-container" />
          </div>
        ))}
      </div>
    </div>
  );
}
