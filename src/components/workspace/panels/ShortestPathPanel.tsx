"use client";

import React, { useRef, useState } from "react";
import * as turf from "@turf/turf";
import { Route, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { formatBearingDeg } from "@/src/lib/workspace/unitConversions";

const FEATURE_KEY = "shortest-path";

export default function ShortestPathPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [waypoints, setWaypoints] = useState<[number, number][]>([]);
  const [totalKm, setTotalKm] = useState<number | null>(null);
  const [bearing, setBearing] = useState<number | null>(null);

  const ptsRef = useRef<[number, number][]>([]);

  const startPick = () => {
    clearFeatureEntities(FEATURE_KEY);
    ptsRef.current = [];
    setWaypoints([]);
    setTotalKm(null);

    setActiveInteraction({
      toolId: "shortest-path",
      hint: "Shortest Path: Click start, optional waypoints, and double-click end",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        const next = [...ptsRef.current, [pt.lon, pt.lat] as [number, number]];
        ptsRef.current = next;
        setWaypoints(next);

        const id = `sp-wp-${next.length}`;
        viewer.entities.add({
          id,
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          point: {
            pixelSize: 10,
            color: next.length === 1 ? Cesium.Color.LIME : Cesium.Color.PURPLE,
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 2,
          },
          label: {
            text: next.length === 1 ? "Start" : `WP${next.length}`,
            font: "11px sans-serif",
            pixelOffset: new Cesium.Cartesian2(0, -14),
          },
        });
        registerEntities(FEATURE_KEY, [id]);
        viewer.scene.requestRender();
      },
      onDoubleClick: () => {
        computePath();
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const computePath = () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    const pts = ptsRef.current;
    if (!viewer || !Cesium || pts.length < 2) return;

    const fullCoords: [number, number][] = [];
    let distKm = 0;

    for (let i = 0; i < pts.length - 1; i++) {
      const gc = turf.greatCircle(pts[i], pts[i + 1], { npoints: 40 });
      const coords =
        gc.geometry.type === "LineString"
          ? (gc.geometry.coordinates as [number, number][])
          : (gc.geometry.coordinates.flat() as [number, number][]);
      fullCoords.push(...coords);
      distKm += turf.distance(pts[i], pts[i + 1], { units: "kilometers" });
    }

    viewer.entities.removeById("sp-line");
    viewer.entities.add({
      id: "sp-line",
      polyline: {
        positions: fullCoords.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
        width: 4,
        material: Cesium.Color.fromCssColorString("#a855f7"),
        clampToGround: true,
      },
    });
    registerEntities(FEATURE_KEY, ["sp-line"]);
    addLayer({
      id: FEATURE_KEY,
      groupId: "navigation",
      name: `Shortest Path (${distKm.toFixed(1)} km)`,
      kind: "navigation",
      visible: true,
      opacity: 1,
      entityIds: ["sp-line", ...pts.map((_, i) => `sp-wp-${i + 1}`)],
    });

    setTotalKm(distKm);
    setBearing(turf.bearing(pts[0], pts[pts.length - 1]));
    viewer.scene.requestRender();
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    ptsRef.current = [];
    setWaypoints([]);
    setTotalKm(null);
    setBearing(null);
  };

  return (
    <FeatureCardShell
      title="SHORTEST PATH"
      subtitle="Geodesic great-circle path between waypoints"
      icon={<Route className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Path"
    >
      <button
        type="button"
        onClick={startPick}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 py-2 font-semibold text-purple-800 hover:bg-purple-100"
      >
        <Crosshair className="h-3.5 w-3.5" /> Pick Start & End (Double-click to finish)
      </button>

      <button
        type="button"
        disabled={waypoints.length < 2}
        onClick={computePath}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-purple-600 py-2.5 font-bold text-white hover:bg-purple-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" /> Compute Shortest Path
      </button>

      {totalKm !== null && (
        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex justify-between">
            <span>Total Geodesic Distance:</span>
            <strong className="text-purple-700">{totalKm.toFixed(3)} km</strong>
          </div>
          {bearing !== null && (
            <div className="flex justify-between">
              <span>Initial Bearing:</span>
              <strong>{formatBearingDeg(bearing)}</strong>
            </div>
          )}
          <div className="flex justify-between">
            <span>Waypoints:</span>
            <strong>{waypoints.length}</strong>
          </div>
        </div>
      )}
    </FeatureCardShell>
  );
}
