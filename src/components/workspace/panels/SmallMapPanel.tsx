"use client";

import React from "react";
import { Map } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

export default function SmallMapPanel() {
  const smallMapOpen = useWorkspaceStore((s) => s.smallMapOpen);
  const setSmallMapOpen = useWorkspaceStore((s) => s.setSmallMapOpen);
  const cameraCenter = useWorkspaceStore((s) => s.cameraCenter);
  const viewportBBox = useWorkspaceStore((s) => s.viewportBBox);

  return (
    <FeatureCardShell
      title="SMALL MAP (INSET VIEW)"
      subtitle="Regional overview synced with main map"
      icon={<Map className="h-4 w-4" />}
      onReset={() => setSmallMapOpen(false)}
      resetLabel="Reset Inset"
    >
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
        <div className="flex justify-between text-slate-700">
          <span>Camera Center:</span>
          <span className="font-bold">
            {cameraCenter.lat.toFixed(2)}°, {cameraCenter.lon.toFixed(2)}°
          </span>
        </div>
        <div className="flex justify-between text-slate-700">
          <span>Viewport Bounds:</span>
          <span className="font-mono text-[11px]">
            [{viewportBBox.map((n) => n.toFixed(1)).join(", ")}]
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setSmallMapOpen(!smallMapOpen)}
        className={`w-full rounded-xl py-2.5 text-xs font-bold text-white transition ${
          smallMapOpen ? "bg-amber-600 hover:bg-amber-700" : "bg-cyan-600 hover:bg-cyan-700"
        }`}
      >
        {smallMapOpen ? "Hide Inset Map" : "Show Small Map Inset"}
      </button>

      <p className="text-[11px] text-slate-500">
        Click anywhere inside the bottom-left inset map to pan the main globe to that coordinate.
      </p>
    </FeatureCardShell>
  );
}
