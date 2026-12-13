import type { Album } from "../types";

/**
 * Ambient wash pulled from the album artwork. It lives behind the app shell
 * (not just the page) so the glow carries through the top bar and the status
 * bar instead of stopping at the header's edge.
 */
export function AlbumWash({ album }: { album: Album }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[560px] overflow-hidden"
    >
      <div
        className="absolute inset-x-0 top-0 h-[540px] overflow-hidden"
        style={{
          maskImage:
            "linear-gradient(to bottom, black 0%, black 18%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, black 0%, black 18%, transparent 100%)",
        }}
      >
        {album.cover ? (
          <div
            className="absolute -inset-x-24 top-0 h-[500px] opacity-70 blur-[150px] saturate-200 brightness-110"
            style={{
              backgroundImage: `url(${album.cover})`,
              backgroundSize: "cover",
              backgroundPosition: "center 20%",
            }}
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(180deg, color-mix(in srgb, ${album.accent} 42%, transparent) 0%, transparent 90%)`,
            }}
          />
        )}
      </div>
    </div>
  );
}
