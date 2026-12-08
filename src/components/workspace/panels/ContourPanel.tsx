"use client";

import React, { useRef, useState } from "react";
import * as turf from "@turf/turf";
import { Waves, Globe, Pentagon, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { sampleTerrainSafe } from "@/src/lib/workspace/cesiumHelpers";
import { extractContoursFromGrid } from "@/src/lib/workspace/terrainMath";

const FEATURE_KEY = "contour";

export default function ContourPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [scope, setScope] = useState<"full" | "polygon">("full");
  const [intervalM, setIntervalM] = useState(100);
  const [lineColor, setLineColor] = useState("#f59e0b");
  const [polyRing, setPolyRing] = useState<[number, number][]>([]);
  const [busy, setBusy] = useState(false);
  const [segmentCount, setSegmentCount] = useState<number | null>(null);

  const ptsRef = useRef<[number, number][]>([]);

  const startDrawPolygon = () => {
    clearFeatureEntities(FEATURE_KEY);
    ptsRef.current = [];
    setPolyRing([]);
    setScope("polygon");

    setActiveInteraction({
      toolId: "contour",
      hint: "Contour AOI: Click polygon vertices, double-click to finish",
      onLeftClick: (pt) => {
        ptsRef.current = [...ptsRef.current, [pt.lon, pt.lat]];
      },
      onDoubleClick: () => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (viewer && Cesium && ptsRef.current.length >= 3) {
          const ring = [...ptsRef.current];
          setPolyRing(ring);
          viewer.entities.add({
            id: "contour-aoi",
            polygon: {
              hierarchy: ring.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
              material: Cesium.Color.fromCssColorString(lineColor).withAlpha(0.1),
              outline: true,
              outlineColor: Cesium.Color.fromCssColorString(lineColor),
            },
          });
          registerEntities(FEATURE_KEY, ["contour-aoi"]);
          viewer.scene.requestRender();
        }
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const handleSubmit = async () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    const col = Cesium.Color.fromCssColorString(lineColor);

    if (scope === "full") {
      const material = Cesium.Material.fromType("ElevationContour");
      material.uniforms.color = col;
      material.uniforms.spacing = Math.max(10, intervalM);
      material.uniforms.width = 2.0;
      viewer.scene.globe.material = material;
      viewer.scene.requestRender();
      setSegmentCount(null);
      return;
    }

    if (polyRing.length < 3) return;
    setBusy(true);
    try {
      viewer.scene.globe.material = undefined;
      const closed = [...polyRing, polyRing[0]];
      const poly = turf.polygon([closed]);
      const [minX, minY, maxX, maxY] = turf.bbox(poly);
      const GRID = 16;
      const lons = Array.from({ length: GRID }, (_, c) => minX + ((maxX - minX) * c) / (GRID - 1));
      const lats = Array.from({ length: GRID }, (_, r) => minY + ((maxY - minY) * r) / (GRID - 1));

      const coords: [number, number][] = [];
      const inside: boolean[] = [];
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const p: [number, number] = [lons[c], lats[r]];
          coords.push(p);
          inside.push(turf.booleanPointInPolygon(p, poly));
        }
      }

      const elevs = await sampleTerrainSafe(viewer, Cesium, coords);
      const elevGrid: (number | null)[][] = [];
      let idx = 0;
      for (let r = 0; r < GRID; r++) {
        const row: (number | null)[] = [];
        for (let c = 0; c < GRID; c++) {
          row.push(inside[idx] ? elevs[idx] : null);
          idx++;
        }
        elevGrid.push(row);
      }

      const segments = extractContoursFromGrid(lons, lats, elevGrid, Math.max(5, intervalM));
      const ids: string[] = [];
      segments.forEach((seg, i) => {
        const id = `contour-seg-${i}`;
        ids.push(id);
        viewer.entities.add({
          id,
          polyline: {
            positions: [
              Cesium.Cartesian3.fromDegrees(seg.coords[0][0], seg.coords[0][1]),
              Cesium.Cartesian3.fromDegrees(seg.coords[1][0], seg.coords[1][1]),
            ],
            width: 2,
            material: col,
            clampToGround: true,
          },
        });
      });

      registerEntities(FEATURE_KEY, ids);
      addLayer({
        id: FEATURE_KEY,
        groupId: "analysis",
        name: `Contours (${intervalM}m)`,
        kind: "analysis",
        visible: true,
        opacity: 1,
        entityIds: ["contour-aoi", ...ids],
      });
      setSegmentCount(segments.length);
      viewer.scene.requestRender();
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    setActiveInteraction(null);
    if (viewerRef.current) {
      viewerRef.current.scene.globe.material = undefined;
      viewerRef.current.scene.requestRender();
    }
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    ptsRef.current = [];
    setPolyRing([]);
    setSegmentCount(null);
  };

  return (
    <FeatureCardShell
      title="CONTOUR GENERATOR"
      subtitle="Elevation isolines on full DEM or polygon"
      icon={<Waves className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Contours"
    >
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setScope("full");
            setActiveInteraction(null);
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition ${
            scope === "full"
              ? "border-emerald-500 bg-emerald-600 text-white"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Globe className="h-3.5 w-3.5" /> Full DEM
        </button>

        <button
          type="button"
          onClick={startDrawPolygon}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition ${
            scope === "polygon"
              ? "border-emerald-500 bg-emerald-600 text-white"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Pentagon className="h-3.5 w-3.5" /> Polygon Area
        </button>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Interval (m)</span>
          <input
            type="number"
            min={5}
            max={2000}
            step={10}
            value={intervalM}
            onChange={(e) => setIntervalM(Math.max(5, Number(e.target.value)))}
            className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>

        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Line Color</span>
          <input
            type="color"
            value={lineColor}
            onChange={(e) => setLineColor(e.target.value)}
            className="h-6 w-10 cursor-pointer rounded border border-slate-300"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={busy || (scope === "polygon" && polyRing.length < 3)}
        onClick={handleSubmit}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" />
        {busy ? "Generating Contours..." : "Submit Contours"}
      </button>

      {segmentCount !== null && (
        <p className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
          Generated {segmentCount} contour line segments in polygon.
        </p>
      )}
    </FeatureCardShell>
  );
}
