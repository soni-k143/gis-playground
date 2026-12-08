"use client";

import React, { useState } from "react";
import * as turf from "@turf/turf";
import { Radio, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { sampleTerrainSafe } from "@/src/lib/workspace/cesiumHelpers";
import { computeFreeSpacePathLossDb } from "@/src/lib/workspace/visibilityMath";

const FEATURE_KEY = "radio-coverage";

export default function RadioCoveragePanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [site, setSite] = useState<[number, number] | null>(null);
  const [txPowerDbm, setTxPowerDbm] = useState(43);
  const [frequencyMhz, setFrequencyMhz] = useState(900);
  const [maxRangeKm, setMaxRangeKm] = useState(25);
  const [busy, setBusy] = useState(false);

  const pickSite = () => {
    setActiveInteraction({
      toolId: "radio-coverage",
      hint: "Radio Coverage: Click globe to place RF transmitter",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        setSite([pt.lon, pt.lat]);
        clearFeatureEntities(FEATURE_KEY);
        viewer.entities.add({
          id: "radio-tx",
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          point: { pixelSize: 12, color: Cesium.Color.MAGENTA, outlineColor: Cesium.Color.WHITE, outlineWidth: 2 },
        });
        registerEntities(FEATURE_KEY, ["radio-tx"]);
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
      await sampleTerrainSafe(viewer, Cesium, [site]);
      clearFeatureEntities(FEATURE_KEY);
      const ids: string[] = ["radio-tx"];

      viewer.entities.add({
        id: "radio-tx",
        position: Cesium.Cartesian3.fromDegrees(site[0], site[1]),
        point: { pixelSize: 12, color: Cesium.Color.MAGENTA, outlineColor: Cesium.Color.WHITE, outlineWidth: 2 },
      });

      const bands = [
        { frac: 1.0, color: "#ef4444", label: "Weak" },
        { frac: 0.65, color: "#f59e0b", label: "Fair" },
        { frac: 0.35, color: "#22c55e", label: "Strong" },
      ];

      bands.forEach((b, i) => {
        const rKm = maxRangeKm * b.frac;
        const fspl = computeFreeSpacePathLossDb(rKm, frequencyMhz);
        const rxDbm = txPowerDbm - fspl;
        const circle = turf.circle(site, rKm, { units: "kilometers", steps: 64 });
        const coords = circle.geometry.coordinates[0] as [number, number][];
        const id = `radio-band-${i}`;
        ids.push(id);
        const labelCoord = turf.destination(site, rKm, 90, { units: "kilometers" }).geometry
          .coordinates;
        viewer.entities.add({
          id,
          polygon: {
            hierarchy: coords.slice(0, -1).map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
            material: Cesium.Color.fromCssColorString(b.color).withAlpha(0.28),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString(b.color),
          },
          position: Cesium.Cartesian3.fromDegrees(labelCoord[0], labelCoord[1]),
          label: {
            text: `${b.label} (${rxDbm.toFixed(0)} dBm)`,
            font: "10px sans-serif",
            fillColor: Cesium.Color.WHITE,
            showBackground: true,
            backgroundColor: Cesium.Color.BLACK.withAlpha(0.65),
          },
        });
      });

      registerEntities(FEATURE_KEY, ids);
      addLayer({
        id: FEATURE_KEY,
        groupId: "analysis",
        name: `Radio RF (${frequencyMhz} MHz)`,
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
      title="RADIO COVERAGE"
      subtitle="RF path-loss signal zones"
      icon={<Radio className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Radio"
    >
      <button
        type="button"
        onClick={pickSite}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 py-2 font-semibold text-cyan-800 hover:bg-cyan-100"
      >
        <Crosshair className="h-3.5 w-3.5" />
        {site ? `TX: ${site[1].toFixed(3)}°, ${site[0].toFixed(3)}°` : "Pick Transmitter Site"}
      </button>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Frequency (MHz)</span>
          <input
            type="number"
            min={30}
            max={10000}
            value={frequencyMhz}
            onChange={(e) => setFrequencyMhz(Math.max(30, Number(e.target.value)))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">TX Power (dBm)</span>
          <input
            type="number"
            min={10}
            max={80}
            value={txPowerDbm}
            onChange={(e) => setTxPowerDbm(Number(e.target.value))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Max Range (km)</span>
          <input
            type="number"
            min={1}
            max={200}
            value={maxRangeKm}
            onChange={(e) => setMaxRangeKm(Math.max(1, Number(e.target.value)))}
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
        <Play className="h-3.5 w-3.5" /> Compute RF Coverage
      </button>
    </FeatureCardShell>
  );
}
