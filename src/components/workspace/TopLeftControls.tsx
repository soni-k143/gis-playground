"use client";

import { Navigation, Plus, Minus, Trash2 } from "lucide-react";
import { useWorkspace } from "./WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

export default function TopLeftControls() {
  const { goNorth, zoomIn, zoomOut, clearAllMap, ready } = useWorkspace();
  const headingDeg = useWorkspaceStore((s) => s.cameraHeadingDeg);

  return (
    <div className="pointer-events-auto absolute left-4 top-4 z-30 flex flex-col gap-1.5">
      <button
        type="button"
        onClick={goNorth}
        disabled={!ready}
        title={`Head to North (current ${headingDeg.toFixed(0)}°)`}
        className="group flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/30 bg-[#081222]/90 text-slate-100 shadow-lg backdrop-blur-md transition hover:border-cyan-400 hover:bg-[#0d1d35] disabled:opacity-40"
      >
        <Navigation
          className="h-4 w-4 text-cyan-400 transition-transform duration-200"
          style={{ transform: `rotate(${-headingDeg - 45}deg)` }}
        />
      </button>

      <button
        type="button"
        onClick={zoomIn}
        disabled={!ready}
        title="Zoom In"
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/30 bg-[#081222]/90 text-slate-100 shadow-lg backdrop-blur-md transition hover:border-cyan-400 hover:bg-[#0d1d35] disabled:opacity-40"
      >
        <Plus className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={zoomOut}
        disabled={!ready}
        title="Zoom Out"
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/30 bg-[#081222]/90 text-slate-100 shadow-lg backdrop-blur-md transition hover:border-cyan-400 hover:bg-[#0d1d35] disabled:opacity-40"
      >
        <Minus className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={clearAllMap}
        disabled={!ready}
        title="Clear All (remove everything on map)"
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-500/40 bg-[#081222]/90 text-red-400 shadow-lg backdrop-blur-md transition hover:border-red-400 hover:bg-red-950/70 disabled:opacity-40"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}
