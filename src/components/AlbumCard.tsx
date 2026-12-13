import { ArrowUpRight } from "lucide-react";
import type { Album } from "../types";
import { albumScore, scoreTone } from "../lib/utils";
import { AlbumCover } from "./AlbumCover";

interface AlbumCardProps {
  album: Album;
  onOpen: () => void;
  index?: number;
}

export function AlbumCard({ album, onOpen, index = 0 }: AlbumCardProps) {
  const score = albumScore(album);
  const hasScore = score > 0;
  const tone = hasScore ? scoreTone(score) : null;

  return (
    <article
      className="fade-up group min-w-0"
      style={{ animationDelay: `${Math.min(index * 45, 360)}ms` }}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${album.title} by ${album.artist}`}
        className="block w-full text-left"
      >
        <div className="relative">
          <AlbumCover
            title={album.title}
            artist={album.artist}
            cover={album.cover}
            accent={album.accent}
            rounded="rounded-[20px]"
            className="cover-shadow transition-all duration-500 ease-out group-hover:-translate-y-1 group-hover:brightness-110 group-hover:shadow-[0_20px_45px_-16px_rgba(0,0,0,.9)]"
          />
          <div className="pointer-events-none absolute inset-0 rounded-[20px] bg-gradient-to-t from-black/45 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 grid h-9 w-9 translate-y-2 place-items-center rounded-full bg-on-surface text-surface opacity-0 shadow-lg transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
            <ArrowUpRight size={17} strokeWidth={2.2} />
          </span>
          {hasScore ? (
            <span
              className="pointer-events-none absolute right-2.5 top-2.5 flex h-7 items-center gap-0.5 rounded-full px-2.5 text-[11px] font-semibold backdrop-blur-md"
              style={
                tone
                  ? {
                      backgroundColor: tone.background,
                      boxShadow: tone.halo,
                      color: tone.text,
                      textShadow: tone.glow,
                    }
                  : undefined
              }
            >
              {score.toFixed(1)}
              <span className="text-[8px] font-medium opacity-70">/10</span>
            </span>
          ) : (
            <span className="pointer-events-none absolute right-2.5 top-2.5 flex h-7 items-center rounded-full bg-black/50 px-2.5 text-[9px] font-semibold text-white/65 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
              Unrated
            </span>
          )}
        </div>
        <div className="mt-3 px-0.5">
          <h3 className="truncate text-[13.5px] font-semibold leading-snug text-on-surface">
            {album.title}
          </h3>
          <p className="mt-0.5 truncate text-[11.5px] text-on-surface-variant/65">
            {album.artist}, {album.year}
          </p>
        </div>
      </button>
    </article>
  );
}
