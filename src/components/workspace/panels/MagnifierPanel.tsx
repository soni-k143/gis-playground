"use client";

import React from "react";
import { Search, Circle, Square } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

const ZOOM_PRESETS = [1.5, 2.0, 3.0, 4.0, 5.0];

export default function MagnifierPanel() {
  const active = useWorkspaceStore((s) => s.magnifierActive);
  const zoom = useWorkspaceStore((s) => s.magnifierZoom);
  const radius = useWorkspaceStore((s) => s.magnifierRadius);
  const shape = useWorkspaceStore((s) => s.magnifierShape);
  const setMagnifierConfig = useWorkspaceStore((s) => s.setMagnifierConfig);

  const handleReset = () => {
    setMagnifierConfig({
      active: false,
      zoom: 2.0,
      radius: 90,
      shape: "circle",
    });
  };

  return (
    <FeatureCardShell
      title="MAGNIFIER"
      subtitle="Interactive cursor zoom lens"
      icon={<Search className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Lens"
    >
      {/* Quick Set Magnification */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-bold uppercase text-slate-500">
          Quick Set Magnification
        </span>
        <div className="grid grid-cols-5 gap-1.5">
          {ZOOM_PRESETS.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setMagnifierConfig({ zoom: z })}
              className={`rounded-lg border py-1.5 font-bold transition ${
                zoom === z
                  ? "border-cyan-500 bg-cyan-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {z.toFixed(1)}x
            </button>
          ))}
        </div>
      </div>

      {/* Lens Radius */}
      <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex justify-between">
          <span className="font-semibold text-slate-700">Lens Radius</span>
          <span className="font-bold text-cyan-700">{radius} px</span>
        </div>
        <input
          type="range"
          min={50}
          max={180}
          step={5}
          value={radius}
          onChange={(e) => setMagnifierConfig({ radius: Number(e.target.value) })}
          className="w-full accent-cyan-600"
        />
      </div>

      {/* Lens Shape */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-bold uppercase text-slate-500">Lens Shape</span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMagnifierConfig({ shape: "circle" })}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition ${
              shape === "circle"
                ? "border-cyan-500 bg-cyan-600 text-white"
                : "border-slate-200 bg-white text-slate-700"
            }`}
          >
            <Circle className="h-3.5 w-3.5" /> Circle
          </button>
          <button
            type="button"
            onClick={() => setMagnifierConfig({ shape: "square" })}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition ${
              shape === "square"
                ? "border-cyan-500 bg-cyan-600 text-white"
                : "border-slate-200 bg-white text-slate-700"
            }`}
          >
            <Square className="h-3.5 w-3.5" /> Square
          </button>
        </div>
      </div>

      {/* Start / Stop Lens */}
      <button
        type="button"
        onClick={() => setMagnifierConfig({ active: !active })}
        className={`w-full rounded-xl py-2.5 text-xs font-bold text-white transition ${
          active ? "bg-amber-600 hover:bg-amber-700" : "bg-cyan-600 hover:bg-cyan-700"
        }`}
      >
        {active ? "Stop Lens" : "Start Lens"}
      </button>
    </FeatureCardShell>
  );
}
