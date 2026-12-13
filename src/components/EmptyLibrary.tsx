import { ArrowRight, Disc3, ListMusic, Plus } from "lucide-react";
import { Button } from "./ui";

interface EmptyLibraryProps {
  onAdd: () => void;
}

export function EmptyLibrary({ onAdd }: EmptyLibraryProps) {
  return (
    <div className="fade-up overflow-hidden rounded-[28px] bg-surface-container-low/60">
      <div className="relative grid min-h-[420px] items-center gap-10 overflow-hidden px-6 py-10 sm:px-10 lg:grid-cols-[1.08fr_0.92fr] lg:px-14 lg:py-14">
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              "radial-gradient(70% 100% at 90% 30%, rgba(255,255,255,.05) 0%, transparent 60%), radial-gradient(50% 70% at 0% 100%, rgba(255,255,255,.03) 0%, transparent 70%)",
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.7) 1px, transparent 1px)",
            backgroundSize: "42px 42px",
            maskImage: "radial-gradient(80% 80% at 70% 40%, black, transparent)",
          }}
        />

        <div className="relative z-10 max-w-[520px]">
          <h1 className="text-balance font-display text-[clamp(2.25rem,5vw,3.8rem)] font-bold leading-[0.98] tracking-[-0.045em] text-on-surface">
            A shelf for everything you hear.
          </h1>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button
              variant="filled"
              size="lg"
              icon={<Plus size={17} />}
              onClick={onAdd}
              className="group"
            >
              Add your first album
              <ArrowRight
                size={15}
                className="transition-transform group-hover:translate-x-0.5"
              />
            </Button>
          </div>
        </div>

        <div className="relative z-10 mx-auto hidden h-[330px] w-full max-w-[390px] lg:block">
          <div className="absolute left-[14%] top-[8%] h-[230px] w-[230px] rotate-[-8deg] rounded-[20px] bg-surface-container-high p-3 shadow-[0_30px_70px_-20px_rgba(0,0,0,.9)]">
            <div className="relative h-full overflow-hidden rounded-[13px] bg-[radial-gradient(120%_120%_at_20%_0%,rgba(255,255,255,.16)_0%,transparent_45%),linear-gradient(145deg,var(--color-surface-container-high),var(--color-surface)_70%)]">
              <div className="absolute left-1/2 top-1/2 grid aspect-square w-[66%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-[repeating-radial-gradient(circle_at_center,rgba(255,255,255,.07)_0_1px,transparent_1px_6px),radial-gradient(circle,var(--color-surface-container)_0_28%,var(--color-surface)_29%)]">
                <div className="grid h-[30%] w-[30%] place-items-center rounded-full bg-white/80 text-surface">
                  <Disc3 size={21} />
                </div>
              </div>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-4 pb-4 pt-10">
                <p className="font-display text-[17px] font-bold text-white">Your next favorite</p>
                <p className="text-[10px] text-white/55">Add artwork or use a generated cover</p>
              </div>
            </div>
          </div>

          <div className="absolute right-[2%] top-[2%] flex h-[88px] w-[88px] rotate-12 items-center justify-center rounded-2xl bg-surface-container-high shadow-m3-2">
            <div className="text-center">
              <p className="font-display text-[24px] font-bold leading-none text-on-surface">9.5</p>
              <p className="mt-1 text-[9px] font-semibold text-on-surface-variant">
                Your score
              </p>
            </div>
          </div>

          <div className="absolute bottom-[2%] right-[5%] w-[210px] rotate-[4deg] rounded-2xl bg-surface-container-high/95 p-3.5 shadow-m3-3 backdrop-blur">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/8 text-on-surface-variant">
                <ListMusic size={15} />
              </span>
              <div>
                <p className="text-[11px] font-semibold text-on-surface">Tracklist</p>
                <p className="text-[9px] text-on-surface-variant/55">12 songs, 43 min</p>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {["Opening track", "The one you replay", "Perfect closer"].map((title, index) => (
                <div key={title} className="flex items-center gap-2">
                  <span className="w-3 text-[8px] tabular-nums text-on-surface-variant/35">
                    0{index + 1}
                  </span>
                  <span className="flex-1 truncate text-[9px] text-on-surface-variant/70">
                    {title}
                  </span>
                  <span className="text-[8px] font-semibold tabular-nums text-on-surface-variant/70">
                    {["9.2", "8.7", "9.8"][index]}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="absolute -bottom-2 left-[4%] h-14 w-14 rounded-full border border-white/10 bg-[repeating-radial-gradient(circle_at_center,rgba(255,255,255,.08)_0_1px,transparent_1px_5px),var(--color-surface)] shadow-xl">
            <div className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/50" />
          </div>
        </div>
      </div>
    </div>
  );
}
