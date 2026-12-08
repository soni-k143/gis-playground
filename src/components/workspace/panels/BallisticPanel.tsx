"use client";

import React, { useState } from "react";
import * as turf from "@turf/turf";
import { Rocket, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { sampleTerrainSafe } from "@/src/lib/workspace/cesiumHelpers";
import { computeBallisticTrajectory, type BallisticSolution } from "@/src/lib/workspace/terrainMath";

const FEATURE_KEY = "ballistic";

export default function BallisticPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [launchPt, setLaunchPt] = useState<[number, number] | null>(null);
  const [azimuthDeg, setAzimuthDeg] = useState(45);
  const [elevationDeg, setElevationDeg] = useState(42);
  const [velocityMs, setVelocityMs] = useState(450);
  const [solution, setSolution] = useState<BallisticSolution | null>(null);

  const pickLaunch = () => {
    setActiveInteraction({
      toolId: "ballistic",
      hint: "Ballistic: Click globe to set launch position",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        setLaunchPt([pt.lon, pt.lat]);
        clearFeatureEntities(FEATURE_KEY);
        viewer.entities.add({
          id: "ballistic-launch",
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          point: { pixelSize: 11, color: Cesium.Color.CYAN, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 },
          label: { text: "Launch", font: "11px sans-serif", pixelOffset: new Cesium.Cartesian2(0, -16) },
        });
        registerEntities(FEATURE_KEY, ["ballistic-launch"]);
        viewer.scene.requestRender();
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const pickBearingTarget = () => {
    if (!launchPt) return;
    setActiveInteraction({
      toolId: "ballistic",
      hint: "Ballistic: Click direction target to auto-set azimuth",
      onLeftClick: (pt) => {
        const b = turf.bearing(launchPt, [pt.lon, pt.lat]);
        setAzimuthDeg(Math.round(((b % 360) + 360) % 360));
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const handleSubmit = async () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || !launchPt) return;

    const [launchAltM] = await sampleTerrainSafe(viewer, Cesium, [launchPt]);
    const sol = computeBallisticTrajectory({
      launchLon: launchPt[0],
      launchLat: launchPt[1],
      launchAltM: launchAltM ?? 0,
      azimuthDeg,
      elevationAngleDeg: elevationDeg,
      muzzleVelocityMs: velocityMs,
    });
    setSolution(sol);

    clearFeatureEntities(FEATURE_KEY);
    const positions = sol.points.map((p) =>
      Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.altM)
    );

    const ids = ["ballistic-launch", "ballistic-arc", "ballistic-impact"];
    viewer.entities.add({
      id: "ballistic-launch",
      position: Cesium.Cartesian3.fromDegrees(launchPt[0], launchPt[1], launchAltM ?? 0),
      point: { pixelSize: 11, color: Cesium.Color.CYAN, outlineColor: Cesium.Color.BLACK, outlineWidth: 2 },
    });
    viewer.entities.add({
      id: "ballistic-arc",
      polyline: {
        positions,
        width: 4,
        material: Cesium.Color.ORANGE,
      },
    });
    viewer.entities.add({
      id: "ballistic-impact",
      position: Cesium.Cartesian3.fromDegrees(sol.impactLon, sol.impactLat, launchAltM ?? 0),
      point: { pixelSize: 12, color: Cesium.Color.RED, outlineColor: Cesium.Color.WHITE, outlineWidth: 2 },
      label: {
        text: `Impact (${(sol.rangeM / 1000).toFixed(2)} km)`,
        font: "11px sans-serif",
        pixelOffset: new Cesium.Cartesian2(0, -16),
      },
    });

    registerEntities(FEATURE_KEY, ids);
    addLayer({
      id: FEATURE_KEY,
      groupId: "analysis",
      name: `Ballistic (${(sol.rangeM / 1000).toFixed(1)} km)`,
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
    setLaunchPt(null);
    setSolution(null);
  };

  return (
    <FeatureCardShell
      title="BALLISTIC TRAJECTORY"
      subtitle="3D trajectory arc, apogee & impact (3D Mode)"
      icon={<Rocket className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Trajectory"
    >
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={pickLaunch}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 py-2 font-semibold text-cyan-800 hover:bg-cyan-100"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {launchPt ? "Re-pick Launch" : "Pick Launch"}
        </button>

        <button
          type="button"
          disabled={!launchPt}
          onClick={pickBearingTarget}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          <Crosshair className="h-3.5 w-3.5" /> Set Azimuth
        </button>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Azimuth (°)</span>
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
          <span className="font-semibold text-slate-700">Launch Angle (°)</span>
          <input
            type="number"
            min={5}
            max={85}
            value={elevationDeg}
            onChange={(e) => setElevationDeg(Math.min(85, Math.max(5, Number(e.target.value))))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>

        <label className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">Muzzle Velocity (m/s)</span>
          <input
            type="number"
            min={50}
            max={2000}
            step={10}
            value={velocityMs}
            onChange={(e) => setVelocityMs(Math.max(50, Number(e.target.value)))}
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-bold"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={!launchPt}
        onClick={handleSubmit}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" /> Launch Simulation
      </button>

      {solution && (
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-900 p-2.5 text-[11px] text-slate-100">
          <div>
            Range: <strong className="text-orange-400">{(solution.rangeM / 1000).toFixed(2)} km</strong>
          </div>
          <div>
            Apogee: <strong className="text-cyan-300">{solution.maxApogeeM.toFixed(0)} m</strong>
          </div>
          <div>
            Flight Time: <strong>{solution.flightTimeS.toFixed(1)} s</strong>
          </div>
          <div>
            Azimuth: <strong>{solution.launchAzimuthDeg.toFixed(0)}°</strong>
          </div>
        </div>
      )}
    </FeatureCardShell>
  );
}
