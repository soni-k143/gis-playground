"use client";

import React, { useState } from "react";
import * as turf from "@turf/turf";
import { Radar, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { sampleTerrainSafe } from "@/src/lib/workspace/cesiumHelpers";
import { EARTH_RADIUS_M, DEFAULT_K_FACTOR } from "@/src/lib/workspace/terrainMath";

const FEATURE_KEY = "radar-coverage";

export default function RadarCoveragePanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [site, setSite] = useState<[number, number] | null>(null);
  const [antennaHeightM, setAntennaHeightM] = useState(30);
  const [rangeKm, setRangeKm] = useState(40);
  const [azimuthDeg, setAzimuthDeg] = useState(0);
  const [sectorSpanDeg, setSectorSpanDeg] = useState(120);
  const [busy, setBusy] = useState(false);

  const pickSite = () => {
    setActiveInteraction({
      toolId: "radar-coverage",
      hint: "Radar Coverage: Click globe to place radar site",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        setSite([pt.lon, pt.lat]);
        clearFeatureEntities(FEATURE_KEY);
        viewer.entities.add({
          id: "radar-site",
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          point: { pixelSize: 12, color: Cesium.Color.CYAN, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 },
        });
        registerEntities(FEATURE_KEY, ["radar-site"]);
        viewer.scene.requestRender();
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const handleSubmit = async () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || !site) return;

    setBusy(true);
    try {
      const spokes = Math.max(12, Math.round(sectorSpanDeg / 8));
      const rings = 6;
      const startAz = azimuthDeg - sectorSpanDeg / 2;
      const stepAz = sectorSpanDeg / spokes;

      const sampleCoords: [number, number][] = [site];
      for (let s = 0; s < spokes; s++) {
        const az = startAz + (s + 0.5) * stepAz;
        for (let r = 1; r <= rings; r++) {
          const dKm = (rangeKm * r) / rings;
          sampleCoords.push(
            turf.destination(site, dKm, az, { units: "kilometers" }).geometry
              .coordinates as [number, number]
          );
        }
      }

      const elevs = await sampleTerrainSafe(viewer, Cesium, sampleCoords);
      const siteAlt = (elevs[0] ?? 0) + antennaHeightM;

      clearFeatureEntities(FEATURE_KEY);
      const ids: string[] = ["radar-site"];
      viewer.entities.add({
        id: "radar-site",
        position: Cesium.Cartesian3.fromDegrees(site[0], site[1], siteAlt),
        point: { pixelSize: 12, color: Cesium.Color.CYAN, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 },
      });

      let idx = 1;
      for (let s = 0; s < spokes; s++) {
        const a0 = startAz + s * stepAz;
        const a1 = a0 + stepAz;
        let maxHorizon = -Infinity;

        for (let r = 1; r <= rings; r++) {
          const prevKm = (rangeKm * (r - 1)) / rings;
          const curKm = (rangeKm * r) / rings;
          const dM = curKm * 1000;
          const terrM = elevs[idx++] ?? 0;
          const bulge = (dM * dM) / (2 * EARTH_RADIUS_M * DEFAULT_K_FACTOR);
          const angle = Math.atan2(terrM + bulge - siteAlt, dM);
          const detected = angle >= maxHorizon;
          if (detected) maxHorizon = angle;

          const p1 =
            prevKm === 0
              ? site
              : (turf.destination(site, prevKm, a0, { units: "kilometers" }).geometry
                  .coordinates as [number, number]);
          const p2 = turf.destination(site, curKm, a0, { units: "kilometers" }).geometry
            .coordinates as [number, number];
          const p3 = turf.destination(site, curKm, a1, { units: "kilometers" }).geometry
            .coordinates as [number, number];
          const p4 =
            prevKm === 0
              ? site
              : (turf.destination(site, prevKm, a1, { units: "kilometers" }).geometry
                  .coordinates as [number, number]);

          const ring = prevKm === 0 ? [site, p2, p3] : [p1, p2, p3, p4];
          const id = `radar-cell-${s}-${r}`;
          ids.push(id);
          viewer.entities.add({
            id,
            polygon: {
              hierarchy: ring.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
              material: detected
                ? Cesium.Color.fromCssColorString("#06b6d4").withAlpha(0.4)
                : Cesium.Color.fromCssColorString("#64748b").withAlpha(0.3),
            },
          });
        }
      }

      registerEntities(FEATURE_KEY, ids);
      addLayer({
        id: FEATURE_KEY,
        groupId: "analysis",
        name: `Radar Coverage (${rangeKm} km)`,
        kind: "analysis",
        visible: true,
        opacity: 1,
        entityIds: ids,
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
    setSite(null);
  };

  return (
    <FeatureCardShell
      title="RADAR COVERAGE"
      subtitle="Directional radar sector & terrain masking"
      icon={<Radar className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Radar"
    >
      <button
        type="button"
        onClick={pickSite}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 py-2 font-semibold text-cyan-800 hover:bg-cyan-100"
      >
        <Crosshair className="h-3.5 w-3.5" />
        {site ? `Site: ${site[1].toFixed(3)}°, ${site[0].toFixed(3)}°` : "Pick Radar Site"}
      </button>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Antenna Height (m)</span>
          <input
            type="number"
            min={1}
            max={500}
            value={antennaHeightM}
            onChange={(e) => setAntennaHeightM(Math.max(1, Number(e.target.value)))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Max Range (km)</span>
          <input
            type="number"
            min={2}
            max={300}
            value={rangeKm}
            onChange={(e) => setRangeKm(Math.max(2, Number(e.target.value)))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Center Azimuth (°)</span>
          <input
            type="number"
            min={0}
            max={360}
            value={azimuthDeg}
            onChange={(e) => setAzimuthDeg(Number(e.target.value))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Sector Sweep (°)</span>
          <input
            type="number"
            min={15}
            max={360}
            value={sectorSpanDeg}
            onChange={(e) => setSectorSpanDeg(Math.min(360, Math.max(15, Number(e.target.value))))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={!site || busy}
        onClick={handleSubmit}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-600 py-2.5 font-bold text-white transition hover:bg-cyan-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" />
        {busy ? "Computing Radar..." : "Compute Radar Coverage"}
      </button>
    </FeatureCardShell>
  );
}
