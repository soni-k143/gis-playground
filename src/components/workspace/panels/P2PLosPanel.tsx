"use client";

import React, { useRef, useState } from "react";
import * as turf from "@turf/turf";
import { Crosshair, Target, User } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import {
  createClampedLabel,
  createPinBillboard,
  sampleTerrainSafe,
} from "@/src/lib/workspace/cesiumHelpers";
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

  const [obsHeightM, setObsHeightM] = useState(15);
  const [targetHeightM, setTargetHeightM] = useState(2);
  const [observerCount, setObserverCount] = useState(0);
  const [results, setResults] = useState<LosTargetResult[]>([]);
  const [activeMode, setActiveMode] = useState<"observer" | "target" | null>(null);

  const currentObserverRef = useRef<{ lon: number; lat: number; idx: number } | null>(null);
  const obsHeightRef = useRef(obsHeightM);
  const targetHeightRef = useRef(targetHeightM);
  const counterRef = useRef(0);

  const startPlotTarget = (obsLon: number, obsLat: number, obsIdx: number) => {
    setActiveMode("target");
    setActiveInteraction({
      toolId: "p2p-los",
      hint: `LOS Observer #${obsIdx}: Click globe to plot Target points (click Observer button for a new observer)`,
      onLeftClick: async (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;

        const STEPS = 48;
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

        const oH = obsHeightRef.current;
        const tH = targetHeightRef.current;
        const los = evaluateLineOfSight(samples, oH, tH);
        counterRef.current += 1;
        const n = counterRef.current;

        const obsPos = Cesium.Cartesian3.fromDegrees(
          obsLon,
          obsLat,
          (samples[0]?.terrainM ?? 0) + oH
        );
        const tgtPos = Cesium.Cartesian3.fromDegrees(
          pt.lon,
          pt.lat,
          (samples[samples.length - 1]?.terrainM ?? 0) + tH
        );

        const tgtId = `los-tgt-${n}`;
        const createdIds = [tgtId];

        viewer.entities.add({
          id: tgtId,
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          billboard: createPinBillboard(
            Cesium,
            los.visible ? "#22c55e" : "#ef4444",
            `T${n}`,
            0.9
          ),
          label: createClampedLabel(
            Cesium,
            `T${n} (${los.visible ? "VIS" : "BLK"})`,
            -40
          ),
        });

        if (los.visible || !los.obstructionPoint) {
          // Fully visible ray in GREEN (always visible even when terrain depth-testing is active)
          const rayId = `los-ray-vis-${n}`;
          createdIds.push(rayId);
          viewer.entities.add({
            id: rayId,
            polyline: {
              positions: [obsPos, tgtPos],
              width: 4,
              arcType: Cesium.ArcType.NONE,
              material: Cesium.Color.LIME,
              depthFailMaterial: Cesium.Color.LIME.withAlpha(0.85),
            },
          });
        } else {
          // Split ray: Observer -> Obstruction in GREEN, Obstruction -> Target in RED
          const blk = los.obstructionPoint;
          const blkFrac = blk.distanceM / Math.max(los.totalDistanceM, 1);
          const obsAlt = (samples[0]?.terrainM ?? 0) + oH;
          const tgtAlt = (samples[samples.length - 1]?.terrainM ?? 0) + tH;
          const rayAltAtBlk = obsAlt + (tgtAlt - obsAlt) * blkFrac;
          const blkRayPos = Cesium.Cartesian3.fromDegrees(
            blk.lon,
            blk.lat,
            Math.max(blk.elevationM, rayAltAtBlk)
          );

          const visRayId = `los-ray-vis-${n}`;
          const blkRayId = `los-ray-blk-${n}`;
          const obsBlockId = `los-blk-pt-${n}`;
          createdIds.push(visRayId, blkRayId, obsBlockId);

          viewer.entities.add({
            id: visRayId,
            polyline: {
              positions: [obsPos, blkRayPos],
              width: 4,
              arcType: Cesium.ArcType.NONE,
              material: Cesium.Color.LIME,
              depthFailMaterial: Cesium.Color.LIME.withAlpha(0.85),
            },
          });

          viewer.entities.add({
            id: blkRayId,
            polyline: {
              positions: [blkRayPos, tgtPos],
              width: 4,
              arcType: Cesium.ArcType.NONE,
              material: Cesium.Color.RED,
              depthFailMaterial: Cesium.Color.RED.withAlpha(0.9),
            },
          });

          viewer.entities.add({
            id: obsBlockId,
            position: Cesium.Cartesian3.fromDegrees(blk.lon, blk.lat),
            point: {
              pixelSize: 9,
              color: Cesium.Color.YELLOW,
              outlineColor: Cesium.Color.BLACK,
              outlineWidth: 2,
              heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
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

        const nextIdx = (currentObserverRef.current?.idx ?? 0) + 1;
        setObserverCount(nextIdx);
        currentObserverRef.current = { lon: pt.lon, lat: pt.lat, idx: nextIdx };

        const obsId = `los-observer-${nextIdx}`;
        viewer.entities.add({
          id: obsId,
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          billboard: createPinBillboard(Cesium, "#06b6d4", `O${nextIdx}`, 1),
          label: createClampedLabel(Cesium, `OBS #${nextIdx}`),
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
      subtitle="Green = visible ray, Red = blocked behind terrain"
      icon={<Crosshair className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset LOS"
    >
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

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Observer Ht (m)</span>
          <input
            type="number"
            min={0}
            max={500}
            value={obsHeightM}
            onChange={(e) => {
              const v = Math.max(0, Number(e.target.value));
              obsHeightRef.current = v;
              setObsHeightM(v);
            }}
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
            onChange={(e) => {
              const v = Math.max(0, Number(e.target.value));
              targetHeightRef.current = v;
              setTargetHeightM(v);
            }}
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

      <div className="flex items-center gap-3 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-4 rounded-xs bg-lime-500" /> Visible Segment
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-4 rounded-xs bg-red-500" /> Blocked Segment
        </span>
      </div>

      {results.length > 0 && (
        <div className="max-h-44 space-y-1.5 overflow-y-auto">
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
