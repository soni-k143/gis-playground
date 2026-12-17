"use client";

import React, { useState } from "react";
import * as turf from "@turf/turf";
import { TrendingUp, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import {
  createClampedLabel,
  createPinBillboard,
  sampleTerrainSafe,
} from "@/src/lib/workspace/cesiumHelpers";
import {
  buildElevationSlopeSummary,
  DEFAULT_K_FACTOR,
  type ElevationSlopeSummary,
} from "@/src/lib/workspace/terrainMath";

const FEATURE_KEY = "elevation-slope";

export default function ElevationSlopePanel() {
  const {
    viewerRef,
    cesiumRef,
    registerEntities,
    clearFeatureEntities,
    toggleTerrain,
  } = useWorkspace();

  const terrainEnabled = useWorkspaceStore((s) => s.terrainEnabled);
  const terrainLoading = useWorkspaceStore((s) => s.terrainLoading);
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [startPt, setStartPt] = useState<[number, number] | null>(null);
  const [endPt, setEndPt] = useState<[number, number] | null>(null);
  const [kFactor, setKFactor] = useState(DEFAULT_K_FACTOR);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<ElevationSlopeSummary | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const drawMarkers = (s: [number, number] | null, e: [number, number] | null) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;
    clearFeatureEntities(FEATURE_KEY);
    const ids: string[] = [];

    if (s) {
      const id = "elev-start";
      ids.push(id);
      viewer.entities.add({
        id,
        position: Cesium.Cartesian3.fromDegrees(s[0], s[1]),
        billboard: createPinBillboard(Cesium, "#22c55e", "S"),
        label: createClampedLabel(Cesium, "Start"),
      });
    }
    if (e) {
      const id = "elev-end";
      ids.push(id);
      viewer.entities.add({
        id,
        position: Cesium.Cartesian3.fromDegrees(e[0], e[1]),
        billboard: createPinBillboard(Cesium, "#f97316", "E"),
        label: createClampedLabel(Cesium, "End"),
      });
    }
    if (s && e) {
      const id = "elev-line";
      ids.push(id);
      viewer.entities.add({
        id,
        polyline: {
          positions: [
            Cesium.Cartesian3.fromDegrees(s[0], s[1]),
            Cesium.Cartesian3.fromDegrees(e[0], e[1]),
          ],
          width: 3,
          material: Cesium.Color.fromCssColorString("#10b981"),
          clampToGround: true,
        },
      });
    }
    registerEntities(FEATURE_KEY, ids);
    viewer.scene.requestRender();
  };

  const pickPoint = (which: "start" | "end") => {
    setActiveInteraction({
      toolId: "elevation-slope",
      hint: `Elevation & Slope: Click globe to set ${which.toUpperCase()} point`,
      onLeftClick: (pt) => {
        const coord: [number, number] = [pt.lon, pt.lat];
        if (which === "start") {
          setStartPt(coord);
          drawMarkers(coord, endPt);
        } else {
          setEndPt(coord);
          drawMarkers(startPt, coord);
        }
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const handleSubmit = async () => {
    if (!startPt || !endPt || !viewerRef.current || !cesiumRef.current) return;
    setBusy(true);
    try {
      const STEPS = 60;
      const line = turf.lineString([startPt, endPt]);
      const totalKm = Math.max(turf.length(line, { units: "kilometers" }), 0.01);
      const coords: [number, number][] = [];
      for (let i = 0; i <= STEPS; i++) {
        const along = turf.along(line, (totalKm * i) / STEPS, { units: "kilometers" });
        coords.push(along.geometry.coordinates as [number, number]);
      }

      const elevs = await sampleTerrainSafe(viewerRef.current, cesiumRef.current, coords);
      const points = coords.map(([lon, lat], i) => ({
        lon,
        lat,
        elevationM: elevs[i] ?? 0,
      }));

      const result = buildElevationSlopeSummary(points, kFactor);
      setSummary(result);
      addLayer({
        id: FEATURE_KEY,
        groupId: "analysis",
        name: "Elevation & Slope Profile",
        kind: "analysis",
        visible: true,
        opacity: 1,
        entityIds: ["elev-start", "elev-end", "elev-line"],
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    setStartPt(null);
    setEndPt(null);
    setKFactor(DEFAULT_K_FACTOR);
    setSummary(null);
    setHoverIdx(null);
  };

  // Build SVG polyline path for graph
  const graphW = 310;
  const graphH = 120;
  const chartPaths = (() => {
    if (!summary || summary.samples.length < 2) return null;
    const minE = summary.minElevM;
    const maxE = Math.max(summary.maxElevM, minE + 1);
    const totalD = Math.max(summary.totalDistanceM, 1);

    const pts = summary.samples.map((s) => {
      const x = (s.distanceM / totalD) * graphW;
      const y = graphH - ((s.elevationM - minE) / (maxE - minE)) * (graphH - 16) - 8;
      const yAdj = graphH - ((s.adjustedElevationM - minE) / (maxE - minE)) * (graphH - 16) - 8;
      return { x, y, yAdj, s };
    });

    const terrainLine = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const adjLine = pts.map((p) => `${p.x.toFixed(1)},${p.yAdj.toFixed(1)}`).join(" ");
    const areaPoly = `0,${graphH} ${terrainLine} ${graphW},${graphH}`;
    return { pts, terrainLine, adjLine, areaPoly };
  })();

  return (
    <FeatureCardShell
      title="ELEVATION & SLOPE"
      subtitle="3D terrain profile with k-factor refraction"
      icon={<TrendingUp className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Profile"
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

      {/* Start & End pickers */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => pickPoint("start")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 py-2 font-semibold text-emerald-800 hover:bg-emerald-100"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {startPt ? "Re-pick Start" : "Pick Start"}
        </button>

        <button
          type="button"
          onClick={() => pickPoint("end")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 py-2 font-semibold text-orange-800 hover:bg-orange-100"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {endPt ? "Re-pick End" : "Pick End"}
        </button>
      </div>

      {/* Coordinates summary + K-factor */}
      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex justify-between text-[11px] text-slate-600">
          <span>Start:</span>
          <span className="font-mono">
            {startPt ? `${startPt[1].toFixed(4)}°, ${startPt[0].toFixed(4)}°` : "Not set"}
          </span>
        </div>
        <div className="flex justify-between text-[11px] text-slate-600">
          <span>End:</span>
          <span className="font-mono">
            {endPt ? `${endPt[1].toFixed(4)}°, ${endPt[0].toFixed(4)}°` : "Not set"}
          </span>
        </div>
        <label className="flex items-center justify-between pt-1">
          <span className="font-semibold text-slate-700">K-Factor (Refraction)</span>
          <input
            type="number"
            step={0.0001}
            min={0.5}
            max={3}
            value={kFactor}
            onChange={(e) => setKFactor(Number(e.target.value) || DEFAULT_K_FACTOR)}
            className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right font-mono font-bold"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={!startPt || !endPt || busy}
        onClick={handleSubmit}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" />
        {busy ? "Sampling Terrain..." : "Submit Analysis"}
      </button>

      {/* Graph & Stats */}
      {summary && chartPaths && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-950 p-3 text-slate-100">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-emerald-400">Elevation & Slope Graph</span>
            <span className="text-slate-400">k = {summary.kFactor.toFixed(4)}</span>
          </div>

          <svg
            viewBox={`0 0 ${graphW} ${graphH}`}
            className="w-full rounded-lg bg-slate-900"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
              setHoverIdx(Math.round(frac * (summary.samples.length - 1)));
            }}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <polygon points={chartPaths.areaPoly} fill="rgba(16, 185, 129, 0.22)" />
            <polyline
              points={chartPaths.terrainLine}
              fill="none"
              stroke="#10b981"
              strokeWidth={2}
            />
            <polyline
              points={chartPaths.adjLine}
              fill="none"
              stroke="#38bdf8"
              strokeDasharray="4 3"
              strokeWidth={1.3}
            />
            {hoverIdx !== null && chartPaths.pts[hoverIdx] && (
              <circle
                cx={chartPaths.pts[hoverIdx].x}
                cy={chartPaths.pts[hoverIdx].y}
                r={4}
                fill="#f59e0b"
              />
            )}
          </svg>

          {hoverIdx !== null && summary.samples[hoverIdx] && (
            <div className="flex justify-between rounded bg-slate-900 px-2 py-1 text-[11px] text-amber-300">
              <span>Dist: {(summary.samples[hoverIdx].distanceM / 1000).toFixed(2)} km</span>
              <span>Elev: {summary.samples[hoverIdx].elevationM.toFixed(1)} m</span>
              <span>Slope: {summary.samples[hoverIdx].slopePct.toFixed(1)}%</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="rounded bg-slate-900 px-2 py-1">
              Distance: <strong>{(summary.totalDistanceM / 1000).toFixed(2)} km</strong>
            </div>
            <div className="rounded bg-slate-900 px-2 py-1">
              Max Slope: <strong>{summary.maxSlopeDeg.toFixed(1)}° ({summary.maxSlopePct.toFixed(1)}%)</strong>
            </div>
            <div className="rounded bg-slate-900 px-2 py-1">
              Min / Max: <strong>{summary.minElevM.toFixed(0)} / {summary.maxElevM.toFixed(0)} m</strong>
            </div>
            <div className="rounded bg-slate-900 px-2 py-1">
              Gain / Loss: <strong>+{summary.gainM.toFixed(0)} / -{summary.lossM.toFixed(0)} m</strong>
            </div>
          </div>
        </div>
      )}
    </FeatureCardShell>
  );
}
