"use client";

import React, { useState } from "react";
import { Eye, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { sampleTerrainSafe } from "@/src/lib/workspace/cesiumHelpers";
import {
  buildViewshedGridCoordinates,
  computeViewshedSectors,
} from "@/src/lib/workspace/visibilityMath";

const FEATURE_KEY = "viewshed";

export default function ViewshedPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [center, setCenter] = useState<[number, number] | null>(null);
  const [obsHeightM, setObsHeightM] = useState(25);
  const [radiusKm, setRadiusKm] = useState(10);
  const [busy, setBusy] = useState(false);
  const [visiblePct, setVisiblePct] = useState<number | null>(null);

  const pickLocation = () => {
    setActiveInteraction({
      toolId: "viewshed",
      hint: "Viewshed: Click globe to pick observer location",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        setCenter([pt.lon, pt.lat]);
        clearFeatureEntities(FEATURE_KEY);
        viewer.entities.add({
          id: "viewshed-center",
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          point: { pixelSize: 12, color: Cesium.Color.CYAN, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 },
        });
        registerEntities(FEATURE_KEY, ["viewshed-center"]);
        viewer.scene.requestRender();
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const handleSubmit = async () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || !center) return;

    setBusy(true);
    try {
      const { azimuths, distancesM, samplePoints } = buildViewshedGridCoordinates(
        center,
        radiusKm,
        36,
        8
      );
      const elevs = await sampleTerrainSafe(viewer, Cesium, samplePoints);
      const { sectors, visibleRatio } = computeViewshedSectors(
        center,
        elevs[0] ?? 0,
        obsHeightM,
        azimuths,
        distancesM,
        elevs
      );

      clearFeatureEntities(FEATURE_KEY);
      const ids: string[] = ["viewshed-center"];
      viewer.entities.add({
        id: "viewshed-center",
        position: Cesium.Cartesian3.fromDegrees(center[0], center[1]),
        point: { pixelSize: 12, color: Cesium.Color.CYAN, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 },
      });

      const visColor = Cesium.Color.fromCssColorString("#22c55e").withAlpha(0.45);
      const hidColor = Cesium.Color.fromCssColorString("#ef4444").withAlpha(0.42);

      sectors.forEach((sec, i) => {
        const id = `viewshed-sec-${i}`;
        ids.push(id);
        viewer.entities.add({
          id,
          polygon: {
            hierarchy: sec.polygonRing
              .slice(0, -1)
              .map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
            material: sec.visible ? visColor : hidColor,
          },
        });
      });

      registerEntities(FEATURE_KEY, ids);
      addLayer({
        id: FEATURE_KEY,
        groupId: "analysis",
        name: `360° Viewshed (${radiusKm} km)`,
        kind: "analysis",
        visible: true,
        opacity: 1,
        entityIds: ids,
      });
      setVisiblePct(Math.round(visibleRatio * 100));
      viewer.scene.requestRender();
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    setCenter(null);
    setVisiblePct(null);
  };

  return (
    <FeatureCardShell
      title="VIEWSHED CONTROL"
      subtitle="360° visible vs non-visible area analysis"
      icon={<Eye className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Viewshed"
    >
      <button
        type="button"
        onClick={pickLocation}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 py-2 font-semibold text-cyan-800 hover:bg-cyan-100"
      >
        <Crosshair className="h-3.5 w-3.5" />
        {center ? `Location: ${center[1].toFixed(3)}°, ${center[0].toFixed(3)}°` : "Pick Location on Map"}
      </button>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Observer Height (m)</span>
          <input
            type="number"
            min={1}
            max={1000}
            value={obsHeightM}
            onChange={(e) => setObsHeightM(Math.max(1, Number(e.target.value)))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>

        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Radius (km)</span>
          <input
            type="number"
            min={1}
            max={100}
            value={radiusKm}
            onChange={(e) => setRadiusKm(Math.min(100, Math.max(1, Number(e.target.value))))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={!center || busy}
        onClick={handleSubmit}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-600 py-2.5 font-bold text-white transition hover:bg-cyan-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" />
        {busy ? "Computing 360° Viewshed..." : "Generate 360° Viewshed"}
      </button>

      {/* Legend */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
        <span className="block text-[10px] font-bold uppercase text-slate-500">
          Viewshed Legend
        </span>
        <div className="flex items-center gap-4 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-green-500" /> Visible
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-red-500" /> Non-Visible
          </span>
        </div>
        {visiblePct !== null && (
          <p className="text-[11px] text-slate-600">
            Visible coverage: <strong>{visiblePct}%</strong> of 360° circle
          </p>
        )}
      </div>
    </FeatureCardShell>
  );
}
