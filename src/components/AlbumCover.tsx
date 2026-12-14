import { useState, type CSSProperties } from "react";
import { Disc3 } from "lucide-react";
import { cn, initials } from "../lib/utils";

interface AlbumCoverProps {
  title: string;
  artist: string;
  cover?: string;
  accent?: string;
  className?: string;
  rounded?: string;
  iconSize?: number;
  style?: CSSProperties;
}

export function AlbumCover({
  title,
  artist,
  cover,
  accent = "var(--color-primary)",
  className,
  rounded = "rounded-sm",
  iconSize = 22,
  style,
}: AlbumCoverProps) {
  const [failedCover, setFailedCover] = useState<string | null>(null);
  // Remember which source failed so replacing the artwork retries the new one.
  const showImage = Boolean(cover) && failedCover !== cover;

  return (
    <div
      className={cn(
        "relative isolate aspect-square overflow-hidden bg-surface-container-high",
        rounded,
        className,
      )}
      style={style}
    >
      {showImage ? (
        <img
          src={cover}
          alt={`${title} by ${artist}`}
          className="h-full w-full object-cover"
          draggable={false}
          onError={() => setFailedCover(cover ?? null)}
        />
      ) : (
        <div
          className="relative h-full w-full overflow-hidden"
          style={{
            background: `radial-gradient(120% 130% at 12% 0%, color-mix(in srgb, ${accent} 68%, #ffffff 8%) 0%, transparent 52%), radial-gradient(100% 100% at 100% 100%, color-mix(in srgb, ${accent} 34%, var(--color-surface-dim)) 0%, transparent 60%), linear-gradient(145deg, var(--color-surface-container-high), var(--color-surface-dim) 74%)`,
          }}
        >
          <div
            className="absolute left-1/2 top-1/2 aspect-square w-[64%] -translate-x-1/2 -translate-y-1/2 rounded-full border"
            style={{
              borderColor: `color-mix(in srgb, ${accent} 28%, transparent)`,
              background:
                "repeating-radial-gradient(circle at center, rgba(255,255,255,.055) 0 1px, transparent 1px 5px), radial-gradient(circle, var(--color-surface-container) 0 26%, var(--color-surface-dim) 27% 100%)",
              boxShadow: "0 18px 42px rgba(0,0,0,.4)",
            }}
          >
            <div
              className="absolute left-1/2 top-1/2 flex aspect-square w-[31%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
              style={{
                background: `linear-gradient(145deg, ${accent}, color-mix(in srgb, ${accent} 46%, var(--color-surface-dim)))`,
              }}
            >
              <span className="font-display text-[clamp(10px,2.6vw,20px)] font-extrabold leading-none text-black/70">
                {initials(title) || <Disc3 size={iconSize} />}
              </span>
            </div>
            <div className="absolute left-1/2 top-1/2 h-[3%] w-[3%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60" />
          </div>
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
          <div
            className="absolute inset-0 opacity-[0.07] mix-blend-soft-light"
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.8'/%3E%3C/svg%3E\")",
            }}
          />
        </div>
      )}
    </div>
  );
}
