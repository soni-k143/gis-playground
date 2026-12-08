"use client";

import React, { useRef, useState } from "react";
import * as turf from "@turf/turf";
import { Crosshair, Target, User } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { sampleTerrainSafe } from "@/src/lib/workspace/cesiumHelpers";
import { evaluateLineOfSight } from "@/src/lib/workspace/visibilityMath";

interface LosTargetResult {
  id: string;
  observerIdx: number;
  lon: number;
  lat: number;
  visible: boolean;
  distanceM: number;
}

const FEATURE_KEY = "p2p-los";

export default function P2PLosPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [obsHeightM, setObsHeightM] = useState(15);
  const [targetHeightM, setTargetHeightM] = useState(2);
  const [observerCount, setObserverCount] = useState(0);
  const [results, setResults] = useState<LosTargetResult[]>([]);
  const [activeMode, setActiveMode] = useState<"observer" | "target" | null>(null);

  const currentObserverRef = useRef<{ lon: number; lat: number; idx: number } | null>(null);
  const counterRef = useRef(0);

  const startPlotTarget = (obsLon: number, obsLat: number, obsIdx: number) => {
    setActiveMode("target");
    setActiveInteraction({
      toolId: "p2p-los",
      hint: `LOS Observer #${obsIdx}: Click globe to plot Target points (click Observer button to start a new observer)`,
      onLeftClick: async (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;

        const STEPS = 32;
        const line = turf.lineString([
          [obsLon, obsLat],
          [pt.lon, pt.lat],
        ]);
        const lenKm = Math.max(turf.length(line, { units: "kilometers" }), 0.005);
        const coords: [number, number][] = [];
        for (let i = 0; i <= STEPS; i++) {
          const along = turf.along(line, (lenKm * i) / STEPS, { units: "kilometers" });
          coords.push(along.geometry.coordinates as [number, number]);
        }

        const elevs = await sampleTerrainSafe(viewer, Cesium, coords);
        const samples = coords.map(([lon, lat], i) => ({
          lon,
          lat,
          terrainM: elevs[i] ?? 0,
        }));

        const los = evaluateLineOfSight(samples, obsHeightM, targetHeightM);
        counterRef.current += 1;
        const n = counterRef.current;
        const tgtId = `los-tgt-${n}`;
        const rayId = `los-ray-${n}`;
        const obsBlockId = `los-blk-${n}`;
        const createdIds = [tgtId, rayId];

        const color = los.visible ? Cesium.Color.LIME : Cesium.Color.RED;

        viewer.entities.add({
          id: tgtId,
          position: Cesium.Cartesian3.fromDegrees(
            pt.lon,
            pt.lat,
            (samples[samples.length - 1]?.terrainM ?? 0) + targetHeightM
          ),
          point: {
            pixelSize: 10,
            color,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
          },
          label: {
            text: `T${n} (${los.visible ? "VIS" : "OBS"})`,
            font: "11px sans-serif",
            pixelOffset: new Cesium.Cartesian2(0, -14),
          },
        });

        viewer.entities.add({
          id: rayId,
          polyline: {
            positions: [
              Cesium.Cartesian3.fromDegrees(obsLon, obsLat, (samples[0]?.terrainM ?? 0) + obsHeightM),
              Cesium.Cartesian3.fromDegrees(
                pt.lon,
                pt.lat,
                (samples[samples.length - 1]?.terrainM ?? 0) + targetHeightM
              ),
            ],
            width: 3,
            material: color,
          },
        });

        if (los.obstructionPoint) {
          createdIds.push(obsBlockId);
          viewer.entities.add({
            id: obsBlockId,
            position: Cesium.Cartesian3.fromDegrees(
              los.obstructionPoint.lon,
              los.obstructionPoint.lat,
              los.obstructionPoint.elevationM
            ),
            point: { pixelSize: 8, color: Cesium.Color.YELLOW },
          });
        }

        registerEntities(FEATURE_KEY, createdIds);
        addLayer({
          id: FEATURE_KEY,
          groupId: "analysis",
          name: "Point-to-Point LOS",
          kind: "analysis",
          visible: true,
          opacity: 1,
          entityIds: createdIds,
        });

        setResults((prev) => [
          {
            id: tgtId,
            observerIdx: obsIdx,
            lon: pt.lon,
            lat: pt.lat,
            visible: los.visible,
            distanceM: los.totalDistanceM,
          },
          ...prev,
        ]);
        viewer.scene.requestRender();
      },
      onRightClick: () => {
        setActiveMode(null);
        setActiveInteraction(null);
      },
    });
  };

  const startPlotObserver = () => {
    setActiveMode("observer");
    setActiveInteraction({
      toolId: "p2p-los",
      hint: "LOS: Click globe to place Observer",
      onLeftClick: async (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;

        const nextIdx = observerCount + 1;
        setObserverCount(nextIdx);
        currentObserverRef.current = { lon: pt.lon, lat: pt.lat, idx: nextIdx };

        const [elev] = await sampleTerrainSafe(viewer, Cesium, [[pt.lon, pt.lat]]);
        const obsId = `los-observer-${nextIdx}`;
        viewer.entities.add({
          id: obsId,
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat, (elev ?? 0) + obsHeightM),
          point: {
            pixelSize: 13,
            color: Cesium.Color.CYAN,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
          },
          label: {
            text: `OBS #${nextIdx}`,
            font: "bold 11px sans-serif",
            pixelOffset: new Cesium.Cartesian2(0, -16),
          },
        });
        registerEntities(FEATURE_KEY, [obsId]);
        viewer.scene.requestRender();

        // Automatically switch into multi-target mode for this observer
        startPlotTarget(pt.lon, pt.lat, nextIdx);
      },
      onRightClick: () => {
        setActiveMode(null);
        setActiveInteraction(null);
      },
    });
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    currentObserverRef.current = null;
    setObserverCount(0);
    setResults([]);
    setActiveMode(null);
  };

  return (
    <FeatureCardShell
      title="POINT-TO-POINT LOS"
      subtitle="Plot observer & multiple targets; click Observer anytime to plot new"
      icon={<Crosshair className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset LOS"
    >
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Observer Ht (m)</span>
          <input
            type="number"
            min={0}
            max={500}
            value={obsHeightM}
            onChange={(e) => setObsHeightM(Math.max(0, Number(e.target.value)))}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-bold"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Target Ht (m)</span>
          <input
            type="number"
            min={0}
            max={500}
            value={targetHeightM}
            onChange={(e) => setTargetHeightM(Math.max(0, Number(e.target.value)))}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-bold"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={startPlotObserver}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-bold transition ${
            activeMode === "observer"
              ? "border-cyan-500 bg-cyan-600 text-white"
              : "border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-100"
          }`}
        >
          <User className="h-3.5 w-3.5" />
          {observerCount > 0 ? "New Observer" : "Plot Observer"}
        </button>

        <button
          type="button"
          disabled={observerCount === 0}
          onClick={() => {
            if (currentObserverRef.current) {
              startPlotTarget(
                currentObserverRef.current.lon,
                currentObserverRef.current.lat,
                currentObserverRef.current.idx
              );
            }
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-bold transition disabled:opacity-40 ${
            activeMode === "target"
              ? "border-emerald-500 bg-emerald-600 text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Target className="h-3.5 w-3.5" /> Add Targets
        </button>
      </div>

      {results.length > 0 && (
        <div className="space-y-1.5 max-h-44 overflow-y-auto">
          {results.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
            >
              <span>
                OBS #{r.observerIdx} → {(r.distanceM / 1000).toFixed(2)} km
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-bold ${
                  r.visible ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
                }`}
              >
                {r.visible ? "Visible" : "Blocked"}
              </span>
            </div>
          ))}
        </div>
      )}
    </FeatureCardShell>
  );
}
