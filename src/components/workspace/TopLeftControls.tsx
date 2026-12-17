"use client";

import { Navigation, Plus, Minus, Trash2 } from "lucide-react";
import { useWorkspace } from "./WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

export default function TopLeftControls() {
  const { goNorth, zoomIn, zoomOut, clearAllMap, ready } = useWorkspace();
  const headingDeg = useWorkspaceStore((s) => s.cameraHeadingDeg);
  const theme = useWorkspaceStore((s) => s.theme);
  const themeColor = useWorkspaceStore((s) => s.themeColor);

  const isDark = theme === "dark";
  const btnClass = isDark
    ? "bg-[#081222]/90 text-slate-100 hover:bg-[#0d1d35]"
    : "bg-white/95 text-slate-800 hover:bg-slate-100";

  return (
    <div className="pointer-events-auto flex flex-col gap-1.5">
      <button
        type="button"
        onClick={goNorth}
        disabled={!ready}
        title={`Head to North (current ${headingDeg.toFixed(0)}°)`}
        className={`group flex h-10 w-10 items-center justify-center rounded-lg border shadow-lg backdrop-blur-md transition disabled:opacity-40 ${btnClass}`}
        style={{ borderColor: `${themeColor}60` }}
      >
        <Navigation
          className="h-4 w-4 transition-transform duration-200"
          style={{
            color: themeColor,
            transform: `rotate(${-headingDeg - 45}deg)`,
          }}
        />
      </button>

      <button
        type="button"
        onClick={zoomIn}
        disabled={!ready}
        title="Zoom In"
        className={`flex h-10 w-10 items-center justify-center rounded-lg border shadow-lg backdrop-blur-md transition disabled:opacity-40 ${btnClass}`}
        style={{ borderColor: `${themeColor}60` }}
      >
        <Plus className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={zoomOut}
        disabled={!ready}
        title="Zoom Out"
        className={`flex h-10 w-10 items-center justify-center rounded-lg border shadow-lg backdrop-blur-md transition disabled:opacity-40 ${btnClass}`}
        style={{ borderColor: `${themeColor}60` }}
      >
        <Minus className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={clearAllMap}
        disabled={!ready}
        title="Clear All (remove everything on map)"
        className={`flex h-10 w-10 items-center justify-center rounded-lg border shadow-lg backdrop-blur-md transition disabled:opacity-40 ${
          isDark
            ? "border-red-500/40 bg-[#081222]/90 text-red-400 hover:border-red-400 hover:bg-red-950/70"
            : "border-red-300 bg-white/95 text-red-600 hover:border-red-400 hover:bg-red-50"
        }`}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}
