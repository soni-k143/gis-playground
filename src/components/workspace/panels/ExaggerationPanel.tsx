"use client";

import React from "react";
import { Mountain } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { useWorkspace } from "../WorkspaceContext";

export default function ExaggerationPanel() {
  const { toggleTerrain } = useWorkspace();
  const exaggeration = useWorkspaceStore((s) => s.exaggeration);
  const setExaggeration = useWorkspaceStore((s) => s.setExaggeration);
  const terrainEnabled = useWorkspaceStore((s) => s.terrainEnabled);
  const terrainLoading = useWorkspaceStore((s) => s.terrainLoading);

  const clampVal = (v: number) => Math.min(10, Math.max(1, Number.isFinite(v) ? v : 1));

  return (
    <FeatureCardShell
      title="TERRAIN EXAGGERATION"
      subtitle="Vertical relief scale (3D Mode)"
      icon={<Mountain className="h-4 w-4" />}
      onReset={() => setExaggeration(1)}
      resetLabel="Reset (1.0x)"
    >
      {/* Terrain toggle - always visible */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
        <span className="font-semibold text-slate-700">World Terrain</span>
        <button
          type="button"
          disabled={terrainLoading}
          onClick={toggleTerrain}
          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
            terrainEnabled 
              ? "bg-emerald-600 text-white hover:bg-emerald-700" 
              : "bg-amber-600 text-white hover:bg-amber-700"
          }`}
        >
          {terrainLoading ? "Loading..." : terrainEnabled ? "Disable" : "Enable"}
        </button>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-slate-700">Scale Factor</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={10}
              step={0.1}
              value={exaggeration}
              onChange={(e) => setExaggeration(clampVal(parseFloat(e.target.value)))}
              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right font-bold text-slate-900"
            />
            <span className="font-semibold text-slate-500">x</span>
          </div>
        </div>

        <input
          type="range"
          min={1}
          max={10}
          step={0.1}
          value={exaggeration}
          onChange={(e) => setExaggeration(clampVal(parseFloat(e.target.value)))}
          className="w-full accent-cyan-600"
        />

        <div className="grid grid-cols-5 gap-1.5 pt-1">
          {[1, 2, 3, 5, 8].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setExaggeration(preset)}
              className={`rounded-lg border py-1 font-bold transition ${
                Math.abs(exaggeration - preset) < 0.05
                  ? "border-cyan-500 bg-cyan-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {preset}x
            </button>
          ))}
        </div>
      </div>
    </FeatureCardShell>
  );
}
