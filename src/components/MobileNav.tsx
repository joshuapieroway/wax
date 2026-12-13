import {
  ChartNoAxesColumnIncreasing,
  LibraryBig,
  ListMusic,
  Settings,
} from "lucide-react";
import type { View } from "../types";
import { cn } from "../lib/utils";

interface MobileNavProps {
  view: View["name"];
  onNavigate: (view: View) => void;
}

const items = [
  { id: "library", label: "Library", icon: LibraryBig },
  { id: "songs", label: "Songs", icon: ListMusic },
  { id: "stats", label: "Insights", icon: ChartNoAxesColumnIncreasing },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

interface DockTabProps {
  label: string;
  icon: typeof LibraryBig;
  selected?: boolean;
  onClick: () => void;
}

/**
 * An M3 Expressive destination: a circular icon-only pill at rest that grows
 * into a saturated pill with its label once selected.
 */
function DockTab({ label, icon: Icon, selected = false, onClick }: DockTabProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={selected ? "page" : undefined}
      aria-label={label}
      className={cn(
        "press flex h-12 shrink-0 items-center justify-center overflow-hidden rounded-full transition-[width] duration-300 ease-[var(--ease-emphasized)]",
        selected
          ? "dock-pill w-[108px] gap-2 px-3.5"
          : "dock-tab w-12 gap-0",
      )}
    >
      <Icon size={20} strokeWidth={selected ? 2.35 : 2} className="shrink-0" />
      <span
        className={cn(
          "overflow-hidden whitespace-nowrap font-display text-[11.5px] font-bold leading-none tracking-[-0.01em] transition-[max-width,opacity] duration-300 ease-[var(--ease-emphasized)]",
          selected ? "max-w-[64px] opacity-100" : "max-w-0 opacity-0",
        )}
      >
        {label}
      </span>
    </button>
  );
}

export function MobileNav({ view, onNavigate }: MobileNavProps) {
  const activeView = view;
  const isLibrary =
    activeView === "library" ||
    activeView === "album" ||
    activeView === "edit" ||
    activeView === "create";

  const isSelected = (id: (typeof items)[number]["id"]) => {
    if (id === "settings") return activeView === "settings";
    if (id === "library") return isLibrary;
    if (id === "songs") return activeView === "songs";
    return activeView === "stats";
  };

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-[60] px-3 pb-[calc(0.125rem+var(--safe-bottom))] lg:hidden"
    >
      <div className="pill-dock mx-auto flex h-[76px] w-fit max-w-[430px] items-center gap-2 rounded-[38px] px-3">
        {items.map((item) => (
          <DockTab
            key={item.id}
            label={item.label}
            icon={item.icon}
            selected={isSelected(item.id)}
            onClick={() => onNavigate({ name: item.id })}
          />
        ))}
      </div>
    </nav>
  );
}
