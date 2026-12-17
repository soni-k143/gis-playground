"use client";

import React, { useRef, useState } from "react";
import * as turf from "@turf/turf";
import { Route, Crosshair, Play, ShieldAlert, Info } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import {
  createClampedLabel,
  createPinBillboard,
} from "@/src/lib/workspace/cesiumHelpers";
import { formatBearingDeg } from "@/src/lib/workspace/unitConversions";

const FEATURE_KEY = "shortest-path";

/**
 * Grid A* pathfinder from `start` to `end` avoiding any drawn No-Go obstacle polygons.
 */
function findObstacleAwarePath(
  start: [number, number],
  end: [number, number],
  obstacles: [number, number][][]
): [number, number][] {
  if (obstacles.length === 0) {
    const gc = turf.greatCircle(start, end, { npoints: 40 });
    return gc.geometry.type === "LineString"
      ? (gc.geometry.coordinates as [number, number][])
      : [start, end];
  }

  const obstaclePolys = obstacles.map((ring) => turf.polygon([[...ring, ring[0]]]));
  const allPts = [start, end, ...obstacles.flat()];
  const lons = allPts.map((p) => p[0]);
  const lats = allPts.map((p) => p[1]);
  const padLon = Math.max((Math.max(...lons) - Math.min(...lons)) * 0.25, 0.05);
  const padLat = Math.max((Math.max(...lats) - Math.min(...lats)) * 0.25, 0.05);

  const minX = Math.min(...lons) - padLon;
  const maxX = Math.max(...lons) + padLon;
  const minY = Math.min(...lats) - padLat;
  const maxY = Math.max(...lats) + padLat;

  const COLS = 28;
  const ROWS = 28;
  const cellCoord = (r: number, c: number): [number, number] => [
    minX + ((maxX - minX) * c) / (COLS - 1),
    minY + ((maxY - minY) * r) / (ROWS - 1),
  ];

  const toCell = (pt: [number, number]): [number, number] => [
    Math.min(ROWS - 1, Math.max(0, Math.round(((pt[1] - minY) / (maxY - minY)) * (ROWS - 1)))),
    Math.min(COLS - 1, Math.max(0, Math.round(((pt[0] - minX) / (maxX - minX)) * (COLS - 1)))),
  ];

  const blocked = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const pt = cellCoord(r, c);
      if (obstaclePolys.some((poly) => turf.booleanPointInPolygon(pt, poly))) {
        blocked[r][c] = true;
      }
    }
  }

  const [sr, sc] = toCell(start);
  const [er, ec] = toCell(end);
  blocked[sr][sc] = false;
  blocked[er][ec] = false;

  const key = (r: number, c: number) => `${r},${c}`;
  const open = new Set<string>([key(sr, sc)]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[key(sr, sc), 0]]);
  const fScore = new Map<string, number>([[key(sr, sc), Math.hypot(er - sr, ec - sc)]]);

  const dirs = [
    [-1, 0, 1],
    [1, 0, 1],
    [0, -1, 1],
    [0, 1, 1],
    [-1, -1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [1, 1, 1.414],
  ];

  while (open.size > 0) {
    let bestKey = "";
    let bestF = Infinity;
    for (const k of open) {
      const f = fScore.get(k) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        bestKey = k;
      }
    }
    if (bestKey === key(er, ec)) {
      const path: [number, number][] = [end];
      let cur = bestKey;
      while (cameFrom.has(cur)) {
        cur = cameFrom.get(cur)!;
        if (cur === key(sr, sc)) break;
        const [r, c] = cur.split(",").map(Number);
        path.unshift(cellCoord(r, c));
      }
      path.unshift(start);
      return path;
    }

    open.delete(bestKey);
    const [r, c] = bestKey.split(",").map(Number);
    for (const [dr, dc, stepCost] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || blocked[nr][nc]) continue;
      const nk = key(nr, nc);
      const tentative = (gScore.get(bestKey) ?? Infinity) + stepCost;
      if (tentative < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, bestKey);
        gScore.set(nk, tentative);
        fScore.set(nk, tentative + Math.hypot(er - nr, ec - nc));
        open.add(nk);
      }
    }
  }

  return [start, end];
}

export default function ShortestPathPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [startPt, setStartPt] = useState<[number, number] | null>(null);
  const [endPt, setEndPt] = useState<[number, number] | null>(null);
  const [obstacles, setObstacles] = useState<[number, number][][]>([]);
  const [metrics, setMetrics] = useState<{
    pathKm: number;
    directKm: number;
    bearing: number;
  } | null>(null);

  const obsRingRef = useRef<[number, number][]>([]);

  const pickPoint = (which: "start" | "end") => {
    setActiveInteraction({
      toolId: "shortest-path",
      hint: `Shortest Path: Click globe to place ${which.toUpperCase()} point`,
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        const coord: [number, number] = [pt.lon, pt.lat];
        const id = which === "start" ? "sp-start" : "sp-end";
        viewer.entities.removeById(id);
        viewer.entities.add({
          id,
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          billboard: createPinBillboard(
            Cesium,
            which === "start" ? "#22c55e" : "#a855f7",
            which === "start" ? "S" : "E"
          ),
          label: createClampedLabel(Cesium, which === "start" ? "Start" : "End"),
        });
        registerEntities(FEATURE_KEY, [id]);
        if (which === "start") setStartPt(coord);
        else setEndPt(coord);
        viewer.scene.requestRender();
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const addObstacleZone = () => {
    obsRingRef.current = [];
    setActiveInteraction({
      toolId: "shortest-path",
      hint: "No-Go Obstacle: Click polygon corners, double-click to finish obstacle zone",
      onLeftClick: (pt) => {
        obsRingRef.current = [...obsRingRef.current, [pt.lon, pt.lat]];
      },
      onDoubleClick: () => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (viewer && Cesium && obsRingRef.current.length >= 3) {
          const ring = [...obsRingRef.current];
          const idx = obstacles.length + 1;
          const id = `sp-obs-${idx}`;
          viewer.entities.add({
            id,
            polygon: {
              hierarchy: ring.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
              material: Cesium.Color.RED.withAlpha(0.32),
            },
            polyline: {
              positions: [...ring, ring[0]].map(([lon, lat]) =>
                Cesium.Cartesian3.fromDegrees(lon, lat)
              ),
              width: 2,
              material: Cesium.Color.RED,
              clampToGround: true,
            },
          });
          registerEntities(FEATURE_KEY, [id]);
          setObstacles((prev) => [...prev, ring]);
          viewer.scene.requestRender();
        }
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const computePath = () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || !startPt || !endPt) return;

    const pathCoords = findObstacleAwarePath(startPt, endPt, obstacles);
    const pathKm = turf.length(turf.lineString(pathCoords), { units: "kilometers" });
    const directKm = turf.distance(startPt, endPt, { units: "kilometers" });
    const bearing = turf.bearing(startPt, endPt);

    viewer.entities.removeById("sp-line");
    viewer.entities.add({
      id: "sp-line",
      polyline: {
        positions: pathCoords.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
        width: 4,
        material: Cesium.Color.fromCssColorString("#a855f7"),
        clampToGround: true,
      },
    });
    registerEntities(FEATURE_KEY, ["sp-line"]);
    addLayer({
      id: FEATURE_KEY,
      groupId: "navigation",
      name: `Tactical Path (${pathKm.toFixed(1)} km)`,
      kind: "navigation",
      visible: true,
      opacity: 1,
      entityIds: ["sp-start", "sp-end", "sp-line"],
    });

    setMetrics({ pathKm, directKm, bearing });
    viewer.scene.requestRender();
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    obsRingRef.current = [];
    setStartPt(null);
    setEndPt(null);
    setObstacles([]);
    setMetrics(null);
  };

  return (
    <FeatureCardShell
      title="SHORTEST PATH"
      subtitle="Off-road A* shortest path avoiding No-Go obstacle zones"
      icon={<Route className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Path"
    >
      <div className="flex items-start gap-2 rounded-xl border border-purple-200 bg-purple-50/80 px-2.5 py-2 text-[11px] text-purple-900">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-600" />
        <span>
          Unlike Road Routing, <strong>Shortest Path</strong> finds the shortest off-road tactical route between Start and End while steering around any No-Go hazard polygons.
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => pickPoint("start")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 py-2 font-semibold text-emerald-800 hover:bg-emerald-100"
        >
          <Crosshair className="h-3.5 w-3.5" /> {startPt ? "Re-pick Start" : "Pick Start"}
        </button>
        <button
          type="button"
          onClick={() => pickPoint("end")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 py-2 font-semibold text-purple-800 hover:bg-purple-100"
        >
          <Crosshair className="h-3.5 w-3.5" /> {endPt ? "Re-pick End" : "Pick End"}
        </button>
      </div>

      <button
        type="button"
        onClick={addObstacleZone}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 font-semibold text-red-700 hover:bg-red-100"
      >
        <ShieldAlert className="h-3.5 w-3.5" /> Add No-Go Obstacle Zone ({obstacles.length})
      </button>

      <button
        type="button"
        disabled={!startPt || !endPt}
        onClick={computePath}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-purple-600 py-2.5 font-bold text-white hover:bg-purple-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" /> Compute Shortest Path
      </button>

      {metrics && (
        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex justify-between">
            <span>Navigable Path Distance:</span>
            <strong className="text-purple-700">{metrics.pathKm.toFixed(3)} km</strong>
          </div>
          <div className="flex justify-between">
            <span>Direct As-the-Crow-Flies:</span>
            <strong>{metrics.directKm.toFixed(3)} km</strong>
          </div>
          <div className="flex justify-between">
            <span>Initial Bearing:</span>
            <strong>{formatBearingDeg(metrics.bearing)}</strong>
          </div>
        </div>
      )}
    </FeatureCardShell>
  );
}
