import { useEffect, useRef, useState, type RefObject } from "react";
import { cn, scoreTone } from "../lib/utils";

function clampScore(value: number) {
  return Math.min(10, Math.max(1, Math.round(value * 10) / 10));
}

function parseScore(raw: string) {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return clampScore(parsed);
}

/**
 * Scroll wheel over a score field nudges the value by a tenth.
 * The listener is attached natively so the page does not scroll too.
 */
function useScoreWheel(
  ref: RefObject<HTMLElement | null>,
  value: number,
  onChange: (value: number) => void,
  setDraft: (value: number) => void,
) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();

      const step = event.deltaY < 0 ? 0.1 : -0.1;
      const next = value > 0 ? clampScore(value + step) : step > 0 ? 1 : 0;
      // Skip writes at the ends of the scale so holding the wheel does not
      // fire a save (and a toast) for every tick.
      if (next > 0 && next !== value) {
        onChange(next);
        setDraft(next);
      }
    };

    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, [ref, value, onChange, setDraft]);
}

interface ScoreInputProps {
  value: number;
  onChange: (value: number) => void;
  size?: "xs" | "sm" | "md";
  label?: string;
  className?: string;
}

/**
 * Compact one-decimal score entry for track rows and tables.
 * An empty field means "not rated".
 */
export function ScoreInput({
  value,
  onChange,
  size = "sm",
  label = "Score out of 10",
  className,
}: ScoreInputProps) {
  const [draft, setDraft] = useState(value > 0 ? value.toFixed(1) : "");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldRef = useRef<HTMLLabelElement>(null);
  const skipBlurCommit = useRef(false);
  const tone = scoreTone(value);

  useScoreWheel(fieldRef, value, onChange, (next) =>
    setDraft(next > 0 ? next.toFixed(1) : ""),
  );

  useEffect(() => {
    if (!focused) setDraft(value > 0 ? value.toFixed(1) : "");
  }, [value, focused]);

  const commit = (raw: string) => {
    const next = parseScore(raw);
    setDraft(next > 0 ? next.toFixed(1) : "");
    if (next !== value) onChange(next);
  };

  return (
    <label
      ref={fieldRef}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full transition-colors",
        size === "xs" && "h-7 gap-0.5 px-1.5",
        size === "sm" && "h-8 gap-1 px-2",
        size === "md" && "h-10 gap-1.5 px-2.5",
        value > 0
          ? ""
          : "bg-white/[0.03] text-on-surface-variant/70 hover:bg-white/[0.06]",
        focused && "ring-2 ring-white/15",
        className,
      )}
      style={
        tone
          ? {
              backgroundColor: tone.background,
              boxShadow: tone.halo,
              color: tone.text,
            }
          : undefined
      }
      title={label}
    >
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        maxLength={4}
        value={draft}
        aria-label={label}
        placeholder="—"
        onFocus={(event) => {
          setFocused(true);
          event.currentTarget.select();
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          setFocused(false);
          if (skipBlurCommit.current) {
            skipBlurCommit.current = false;
            return;
          }
          commit(draft);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            skipBlurCommit.current = true;
            commit(draft);
            inputRef.current?.blur();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            skipBlurCommit.current = true;
            setDraft(value > 0 ? value.toFixed(1) : "");
            inputRef.current?.blur();
          }
        }}
        className={cn(
          "bg-transparent text-center font-bold tabular-nums outline-none placeholder:text-on-surface-variant/45",
          size === "xs" && "w-8 text-[10px]",
          size === "sm" && "w-9 text-[11px]",
          size === "md" && "w-11 text-[13px]",
        )}
        style={tone ? { color: tone.text, textShadow: tone.glow } : undefined}
      />
      <span
        className={cn(
          "font-medium tabular-nums",
          tone ? "" : "text-on-surface-variant/50",
          size === "xs" ? "text-[8px]" : size === "sm" ? "text-[9px]" : "text-[10px]",
        )}
        style={tone ? { color: tone.text, opacity: 0.72 } : undefined}
      >
        /10
      </span>
    </label>
  );
}

interface ScoreControlProps {
  value: number;
  onChange: (value: number) => void;
  label?: string;
  className?: string;
  compact?: boolean;
  /** Count the displayed number up from 1.0 when the control appears. */
  animateIn?: boolean;
  /** Render the small caption beneath the number. */
  showCaption?: boolean;
}

/**
 * Large album score control: one decimal, 1.0–10.0, typed or dragged.
 */
export function ScoreControl({
  value,
  onChange,
  label = "Album score",
  className,
  compact = false,
  animateIn = false,
  showCaption = true,
}: ScoreControlProps) {
  const [draft, setDraft] = useState(value > 0 ? value.toFixed(1) : "");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const initialValue = useRef(value);
  const skipBlurCommit = useRef(false);
  const tone = scoreTone(value);

  useScoreWheel(fieldRef, value, onChange, (next) =>
    setDraft(next > 0 ? next.toFixed(1) : ""),
  );

  useEffect(() => {
    if (!focused) setDraft(value > 0 ? value.toFixed(1) : "");
  }, [value, focused]);

  useEffect(() => {
    const target = initialValue.current;
    if (!animateIn || target <= 0) return;

    let frame = 0;
    const duration = 620;
    const started = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / duration));
      // Ease-out quart: quick off the mark, then settle onto the score.
      const eased = 1 - (1 - progress) ** 4;
      setDraft((1 + (target - 1) * eased).toFixed(1));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animateIn]);

  const commit = (raw: string) => {
    const next = parseScore(raw);
    setDraft(next > 0 ? next.toFixed(1) : "");
    if (next !== value) onChange(next);
  };

  return (
    <div className={cn("flex flex-wrap items-end gap-x-5 gap-y-4", className)}>
      <div className="flex shrink-0 flex-col items-center">
        <div className="flex items-baseline justify-center gap-1">
          <div
            ref={fieldRef}
            className={cn(
              "inline-flex items-center rounded-2xl transition-colors",
              tone ? "px-2.5 py-1" : "py-1",
            )}
            style={
              tone
                ? {
                    backgroundColor: tone.background,
                    boxShadow: tone.halo,
                  }
                : undefined
            }
          >
            <input
              ref={inputRef}
              type="text"
              inputMode="decimal"
              maxLength={4}
              value={draft}
              aria-label={label}
              placeholder="—"
              onFocus={(event) => {
                setFocused(true);
                event.currentTarget.select();
              }}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => {
                setFocused(false);
                if (skipBlurCommit.current) {
                  skipBlurCommit.current = false;
                  return;
                }
                commit(draft);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  skipBlurCommit.current = true;
                  commit(draft);
                  inputRef.current?.blur();
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  skipBlurCommit.current = true;
                  setDraft(value > 0 ? value.toFixed(1) : "");
                  inputRef.current?.blur();
                }
              }}
              className={cn(
                "bg-transparent text-center font-display font-bold leading-none tracking-[-0.04em] text-on-surface outline-none tabular-nums placeholder:text-on-surface-variant/45",
                compact ? "w-[78px] text-[30px]" : "w-[100px] text-[42px]",
              )}
              style={tone ? { color: tone.text, textShadow: tone.glow } : undefined}
            />
          </div>
          <span className="text-[11px] font-medium text-on-surface-variant/60">/ 10</span>
        </div>
        {showCaption ? (
          <p className="mt-1.5 text-center text-[10px] text-on-surface-variant/65">{label}</p>
        ) : null}
      </div>
    </div>
  );
}

export function ScoreBadge({
  value,
  className,
  showSuffix = false,
}: {
  value: number;
  className?: string;
  showSuffix?: boolean;
}) {
  if (value <= 0) return null;
  const tone = scoreTone(value);
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-0.5 rounded-full px-2.5 font-display text-[13px] font-bold leading-none tabular-nums",
        className,
      )}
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
      {value.toFixed(1)}
      {showSuffix ? <span className="text-[8px] font-medium opacity-70">/10</span> : null}
    </span>
  );
}
