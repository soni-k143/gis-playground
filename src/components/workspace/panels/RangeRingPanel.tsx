"use client";

import React, { useState } from "react";
import * as turf from "@turf/turf";
import { Disc, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

const FEATURE_KEY = "range-ring";

export default function RangeRingPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [center, setCenter] = useState<[number, number] | null>(null);
  const [totalRangeKm, setTotalRangeKm] = useState(50);
  const [rangeIntervalKm, setRangeIntervalKm] = useState(10);
  const [azimuthIntervalDeg, setAzimuthIntervalDeg] = useState(45);

  const pickCenter = () => {
    setActiveInteraction({
      toolId: "range-ring",
      hint: "Range Ring: Click globe to pick center location",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        setCenter([pt.lon, pt.lat]);
        clearFeatureEntities(FEATURE_KEY);
        viewer.entities.add({
          id: "rangering-center",
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          point: { pixelSize: 11, color: Cesium.Color.CYAN, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 },
        });
        registerEntities(FEATURE_KEY, ["rangering-center"]);
        viewer.scene.requestRender();
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const handleSubmit = () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || !center) return;

    clearFeatureEntities(FEATURE_KEY);
    const ids: string[] = ["rangering-center"];
    viewer.entities.add({
      id: "rangering-center",
      position: Cesium.Cartesian3.fromDegrees(center[0], center[1]),
      point: { pixelSize: 11, color: Cesium.Color.CYAN, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 },
    });

    const ringColor = Cesium.Color.fromCssColorString("#22d3ee");
    const stepKm = Math.max(rangeIntervalKm, 0.5);
    const totalKm = Math.max(totalRangeKm, stepKm);
    const azStep = Math.max(azimuthIntervalDeg, 5);

    // Concentric rings
    for (let r = stepKm; r <= totalKm + 0.001; r += stepKm) {
      const circle = turf.circle(center, r, { units: "kilometers", steps: 72 });
      const coords = circle.geometry.coordinates[0] as [number, number][];
      const id = `rr-ring-${r}`;
      ids.push(id);
      const labelPos = turf.destination(center, r, 0, { units: "kilometers" }).geometry.coordinates;
      viewer.entities.add({
        id,
        polyline: {
          positions: coords.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
          width: 2,
          material: ringColor,
          clampToGround: true,
        },
        position: Cesium.Cartesian3.fromDegrees(labelPos[0], labelPos[1]),
        label: {
          text: `${r.toFixed(1).replace(/\.0$/, "")} km`,
          font: "11px sans-serif",
          fillColor: Cesium.Color.CYAN,
          showBackground: true,
          backgroundColor: Cesium.Color.BLACK.withAlpha(0.65),
        },
      });
    }

    // Azimuthal radial lines
    for (let az = 0; az < 360; az += azStep) {
      const edge = turf.destination(center, totalKm, az, { units: "kilometers" }).geometry
        .coordinates;
      const id = `rr-az-${az}`;
      ids.push(id);
      viewer.entities.add({
        id,
        polyline: {
          positions: [
            Cesium.Cartesian3.fromDegrees(center[0], center[1]),
            Cesium.Cartesian3.fromDegrees(edge[0], edge[1]),
          ],
          width: 1.5,
          material: new Cesium.PolylineDashMaterialProperty({
            color: ringColor.withAlpha(0.75),
          }),
          clampToGround: true,
        },
        position: Cesium.Cartesian3.fromDegrees(edge[0], edge[1]),
        label: {
          text: `${az}°`,
          font: "10px sans-serif",
          fillColor: Cesium.Color.WHITE,
          showBackground: true,
          backgroundColor: Cesium.Color.BLACK.withAlpha(0.6),
        },
      });
    }

    registerEntities(FEATURE_KEY, ids);
    addLayer({
      id: FEATURE_KEY,
      groupId: "analysis",
      name: `Range Rings (${totalKm} km)`,
      kind: "analysis",
      visible: true,
      opacity: 1,
      entityIds: ids,
    });
    viewer.scene.requestRender();
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    setCenter(null);
  };

  return (
    <FeatureCardShell
      title="RANGE RING"
      subtitle="Concentric distance & azimuthal bearing rings"
      icon={<Disc className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Rings"
    >
      <button
        type="button"
        onClick={pickCenter}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 py-2 font-semibold text-cyan-800 hover:bg-cyan-100"
      >
        <Crosshair className="h-3.5 w-3.5" />
        {center ? `Center: ${center[1].toFixed(3)}°, ${center[0].toFixed(3)}°` : "Pick Location on Map"}
      </button>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Total Range (km)</span>
          <input
            type="number"
            min={1}
            max={2000}
            value={totalRangeKm}
            onChange={(e) => setTotalRangeKm(Math.max(1, Number(e.target.value)))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>

        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Range Interval (km)</span>
          <input
            type="number"
            min={0.5}
            max={1000}
            value={rangeIntervalKm}
            onChange={(e) => setRangeIntervalKm(Math.max(0.5, Number(e.target.value)))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>

        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Azimuthal Interval (°)</span>
          <input
            type="number"
            min={5}
            max={180}
            value={azimuthIntervalDeg}
            onChange={(e) => setAzimuthIntervalDeg(Math.min(180, Math.max(5, Number(e.target.value))))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={!center}
        onClick={handleSubmit}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-600 py-2.5 font-bold text-white transition hover:bg-cyan-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" /> Submit Range Rings
      </button>
    </FeatureCardShell>
  );
}
