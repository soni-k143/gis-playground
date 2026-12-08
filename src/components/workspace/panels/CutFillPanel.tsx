"use client";

import React, { useRef, useState } from "react";
import { Combine, Pentagon, Square, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { sampleTerrainSafe } from "@/src/lib/workspace/cesiumHelpers";
import {
  computeCutFillFromSamples,
  generateGridInsidePolygon,
  type CutFillResult,
} from "@/src/lib/workspace/terrainMath";

const FEATURE_KEY = "cut-fill";

export default function CutFillPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [aoiRing, setAoiRing] = useState<[number, number][]>([]);
  const [observerPt, setObserverPt] = useState<[number, number] | null>(null);
  const [observerElev, setObserverElev] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CutFillResult | null>(null);

  const polyPtsRef = useRef<[number, number][]>([]);

  const drawAoi = (mode: "polygon" | "rectangle") => {
    clearFeatureEntities(FEATURE_KEY);
    polyPtsRef.current = [];
    setAoiRing([]);
    setResult(null);

    setActiveInteraction({
      toolId: "cut-fill",
      hint:
        mode === "rectangle"
          ? "Cut & Fill: Click two opposite corners for rectangle"
          : "Cut & Fill: Click polygon vertices, double-click to finish",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;

        const next = [...polyPtsRef.current, [pt.lon, pt.lat] as [number, number]];
        polyPtsRef.current = next;

        if (mode === "rectangle" && next.length === 2) {
          const [a, b] = next;
          const ring: [number, number][] = [
            [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
            [Math.max(a[0], b[0]), Math.min(a[1], b[1])],
            [Math.max(a[0], b[0]), Math.max(a[1], b[1])],
            [Math.min(a[0], b[0]), Math.max(a[1], b[1])],
          ];
          setAoiRing(ring);
          const id = "cutfill-aoi";
          viewer.entities.add({
            id,
            polygon: {
              hierarchy: ring.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
              material: Cesium.Color.CYAN.withAlpha(0.18),
              outline: true,
              outlineColor: Cesium.Color.CYAN,
            },
          });
          registerEntities(FEATURE_KEY, [id]);
          viewer.scene.requestRender();
          setActiveInteraction(null);
        }
      },
      onDoubleClick: () => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (mode === "polygon" && viewer && Cesium && polyPtsRef.current.length >= 3) {
          const ring = [...polyPtsRef.current];
          setAoiRing(ring);
          const id = "cutfill-aoi";
          viewer.entities.add({
            id,
            polygon: {
              hierarchy: ring.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
              material: Cesium.Color.CYAN.withAlpha(0.18),
              outline: true,
              outlineColor: Cesium.Color.CYAN,
            },
          });
          registerEntities(FEATURE_KEY, [id]);
          viewer.scene.requestRender();
          setActiveInteraction(null);
        }
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const pickObserver = () => {
    setActiveInteraction({
      toolId: "cut-fill",
      hint: "Cut & Fill: Click reference / observer point on map",
      onLeftClick: async (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        setObserverPt([pt.lon, pt.lat]);
        const [elev] = await sampleTerrainSafe(viewer, Cesium, [[pt.lon, pt.lat]]);
        setObserverElev(elev ?? pt.height);

        viewer.entities.removeById("cutfill-observer");
        viewer.entities.add({
          id: "cutfill-observer",
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          point: {
            pixelSize: 12,
            color: Cesium.Color.YELLOW,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
          },
          label: {
            text: `Ref ${(elev ?? 0).toFixed(1)}m`,
            font: "11px sans-serif",
            pixelOffset: new Cesium.Cartesian2(0, -16),
          },
        });
        registerEntities(FEATURE_KEY, ["cutfill-observer"]);
        viewer.scene.requestRender();
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const handleSubmit = async () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || aoiRing.length < 3 || observerElev === null) return;

    setBusy(true);
    try {
      const { points, cellWidthDeg, cellHeightDeg, cellAreaM2 } = generateGridInsidePolygon(
        aoiRing,
        14
      );
      if (points.length === 0) return;

      const elevs = await sampleTerrainSafe(viewer, Cesium, points);
      const samples = points.map(([lon, lat], i) => ({
        lon,
        lat,
        elevationM: elevs[i] ?? 0,
      }));
      const res = computeCutFillFromSamples(samples, observerElev, cellAreaM2);
      setResult(res);

      // Render colored Cut/Fill grid cells
      const ids: string[] = [];
      res.cells.forEach((cell, i) => {
        const id = `cutfill-cell-${i}`;
        ids.push(id);
        const isCut = cell.deltaM >= 0;
        const col = isCut
          ? Cesium.Color.fromCssColorString("#ef4444").withAlpha(0.55)
          : Cesium.Color.fromCssColorString("#3b82f6").withAlpha(0.55);
        viewer.entities.add({
          id,
          rectangle: {
            coordinates: Cesium.Rectangle.fromDegrees(
              cell.lon - cellWidthDeg * 0.45,
              cell.lat - cellHeightDeg * 0.45,
              cell.lon + cellWidthDeg * 0.45,
              cell.lat + cellHeightDeg * 0.45
            ),
            material: col,
          },
        });
      });
      registerEntities(FEATURE_KEY, ids);
      addLayer({
        id: FEATURE_KEY,
        groupId: "analysis",
        name: "Cut & Fill Volume Grid",
        kind: "analysis",
        visible: true,
        opacity: 1,
        entityIds: ["cutfill-aoi", "cutfill-observer", ...ids],
      });
      viewer.scene.requestRender();
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    polyPtsRef.current = [];
    setAoiRing([]);
    setObserverPt(null);
    setObserverElev(null);
    setResult(null);
  };

  return (
    <FeatureCardShell
      title="CUT & FILL ANALYSIS"
      subtitle="Earthwork volume estimation against reference elevation"
      icon={<Combine className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Cut & Fill"
    >
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => drawAoi("polygon")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 font-semibold text-slate-700 hover:border-cyan-300 hover:bg-cyan-50"
        >
          <Pentagon className="h-3.5 w-3.5" /> Draw Polygon
        </button>
        <button
          type="button"
          onClick={() => drawAoi("rectangle")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 font-semibold text-slate-700 hover:border-cyan-300 hover:bg-cyan-50"
        >
          <Square className="h-3.5 w-3.5" /> Draw Rectangle
        </button>
      </div>

      <button
        type="button"
        onClick={pickObserver}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 py-2 font-semibold text-amber-900 hover:bg-amber-100"
      >
        <Crosshair className="h-3.5 w-3.5" />
        {observerPt ? "Re-pick Observer Point" : "Pick Observer Point on Map"}
      </button>

      {observerElev !== null && (
        <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <span className="font-semibold text-slate-700">Target Grade (m)</span>
          <input
            type="number"
            value={Number(observerElev.toFixed(2))}
            onChange={(e) => setObserverElev(Number(e.target.value))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
      )}

      <button
        type="button"
        disabled={aoiRing.length < 3 || observerElev === null || busy}
        onClick={handleSubmit}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" />
        {busy ? "Computing Volumes..." : "Submit Cut & Fill"}
      </button>

      {/* Legend & Volumes */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
        <span className="block text-[10px] font-bold uppercase text-slate-500">
          Cut & Fill Legend
        </span>
        <div className="flex items-center gap-4 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-red-500" /> Cut (Excavate)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-blue-500" /> Fill (Embank)
          </span>
        </div>

        {result && (
          <div className="space-y-1 border-t border-slate-200 pt-2 text-[11px]">
            <div className="flex justify-between">
              <span>Cut Volume:</span>
              <strong className="text-red-700">
                {result.cutVolumeM3.toLocaleString(undefined, { maximumFractionDigits: 0 })} m³
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Fill Volume:</span>
              <strong className="text-blue-700">
                {result.fillVolumeM3.toLocaleString(undefined, { maximumFractionDigits: 0 })} m³
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Net Balance:</span>
              <strong>
                {result.netVolumeM3.toLocaleString(undefined, { maximumFractionDigits: 0 })} m³
              </strong>
            </div>
          </div>
        )}
      </div>
    </FeatureCardShell>
  );
}
