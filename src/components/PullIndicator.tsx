import { useEffect, useRef } from "react";
import { cn } from "../lib/utils";
import {
  LOADING_SHAPES,
  morphPath,
  type ShapePoint,
} from "../lib/loadingShapes";

interface PullIndicatorProps {
  /** A pull is in progress; the indicator is on screen. */
  active: boolean;
  /** A refresh is running; keep the loop going until it settles. */
  refreshing: boolean;
  /** Reduced-motion setting: keep the shape, drop the motion. */
  reduced: boolean;
}

/** Material 3 Expressive morph timing (androidx LoadingIndicator). */
const MORPH_SECONDS = 0.65;
const ROTATION_SECONDS = 4.666;
/** Spring the morph uses (dampingRatio 0.6, stiffness 200). */
const SPRING = { damping: 0.6, stiffness: 200 };

/** Spring progress for a morph, evaluated at an elapsed time in seconds. */
function spring(t: number): number {
  const omega = Math.sqrt(SPRING.stiffness);
  const zeta = SPRING.damping;
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  const decay = Math.exp(-zeta * omega * t);
  return 1 - decay * (Math.cos(damped * t) + ((zeta * omega) / damped) * Math.sin(damped * t));
}

function staticPath(shape: ShapePoint[]): string {
  return morphPath(shape, shape, 0);
}

/**
 * Contained Material 3 Expressive loading indicator for pull-to-refresh.
 * The circular container and inner shape are colored by the theme's
 * primary-container / on-primary-container roles.
 *
 * The pull slides the container in; while it is visible the inner shape
 * runs the indeterminate morph-and-rotate loop, so a held pull and a
 * refresh both stay in motion.
 */
export function PullIndicator({
  active,
  refreshing,
  reduced,
}: PullIndicatorProps) {
  const pathRef = useRef<SVGPathElement>(null);
  const groupRef = useRef<SVGGElement>(null);
  const visible = active || refreshing;

  useEffect(() => {
    if (!visible) return;

    const paint = (d: string, rotation: number) => {
      pathRef.current?.setAttribute("d", d);
      groupRef.current?.setAttribute(
        "transform",
        `rotate(${rotation.toFixed(2)} 50 50)`,
      );
    };

    if (reduced) {
      paint(staticPath(LOADING_SHAPES[0]), 0);
      return;
    }

    const count = LOADING_SHAPES.length;
    const started = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const elapsed = (now - started) / 1000;
      const index = Math.floor(elapsed / MORPH_SECONDS);
      const local = spring(elapsed % MORPH_SECONDS);
      const from = LOADING_SHAPES[index % count];
      const to = LOADING_SHAPES[(index + 1) % count];
      const rotation =
        (index + local) * 90 +
        (elapsed / ROTATION_SECONDS) * 360;

      paint(morphPath(from, to, local), rotation);
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, reduced]);

  return (
    <div
      aria-hidden="true"
      className={cn("pull-indicator", refreshing && "is-refreshing")}
    >
      <svg className="pull-shape" viewBox="0 0 100 100" focusable="false">
        <g ref={groupRef}>
          <path ref={pathRef} d={staticPath(LOADING_SHAPES[0])} />
        </g>
      </svg>
    </div>
  );
}
