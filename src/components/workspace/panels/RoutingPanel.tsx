"use client";

import React, { useRef, useState } from "react";
import * as turf from "@turf/turf";
import { Navigation, Crosshair, Play } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

const FEATURE_KEY = "routing";

export default function RoutingPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities, flyToEntities } =
    useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [stops, setStops] = useState<[number, number][]>([]);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<{
    distanceKm: number;
    durationMin: number;
    source: string;
  } | null>(null);

  const stopsRef = useRef<[number, number][]>([]);

  const startPickStops = () => {
    clearFeatureEntities(FEATURE_KEY);
    stopsRef.current = [];
    setStops([]);
    setSummary(null);

    setActiveInteraction({
      toolId: "routing",
      hint: "Routing: Click route stops on map, then click Compute Route (or double-click)",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        const next = [...stopsRef.current, [pt.lon, pt.lat] as [number, number]];
        stopsRef.current = next;
        setStops(next);

        const id = `route-stop-${next.length}`;
        viewer.entities.add({
          id,
          position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
          point: {
            pixelSize: 10,
            color: next.length === 1 ? Cesium.Color.LIME : Cesium.Color.CYAN,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
          },
          label: {
            text: `Stop ${next.length}`,
            font: "11px sans-serif",
            pixelOffset: new Cesium.Cartesian2(0, -14),
          },
        });
        registerEntities(FEATURE_KEY, [id]);
        viewer.scene.requestRender();
      },
      onDoubleClick: () => {
        setActiveInteraction(null);
        computeRoute();
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const computeRoute = async () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    const pts = stopsRef.current;
    if (!viewer || !Cesium || pts.length < 2) return;

    setBusy(true);
    setActiveInteraction(null);
    try {
      const coordStr = pts.map(([lon, lat]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join(";");
      let routeCoords: [number, number][] = pts;
      let distanceKm = 0;
      let durationMin = 0;
      let source = "Road Network (OSRM)";

      try {
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`
        );
        const data = await res.json();
        if (data?.routes?.[0]?.geometry?.coordinates?.length) {
          routeCoords = data.routes[0].geometry.coordinates as [number, number][];
          distanceKm = data.routes[0].distance / 1000;
          durationMin = data.routes[0].duration / 60;
        } else {
          throw new Error("No road route found");
        }
      } catch {
        source = "Geodesic Fallback";
        distanceKm = turf.length(turf.lineString(pts), { units: "kilometers" });
        durationMin = (distanceKm / 60) * 60;
      }

      viewer.entities.removeById("route-polyline");
      viewer.entities.add({
        id: "route-polyline",
        polyline: {
          positions: routeCoords.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
          width: 4,
          material: Cesium.Color.fromCssColorString("#3b82f6"),
          clampToGround: true,
        },
      });

      registerEntities(FEATURE_KEY, ["route-polyline"]);
      addLayer({
        id: FEATURE_KEY,
        groupId: "navigation",
        name: `Route (${distanceKm.toFixed(1)} km)`,
        kind: "navigation",
        visible: true,
        opacity: 1,
        entityIds: ["route-polyline", ...pts.map((_, i) => `route-stop-${i + 1}`)],
      });
      setSummary({ distanceKm, durationMin, source });
      flyToEntities(["route-polyline"]);
      viewer.scene.requestRender();
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    stopsRef.current = [];
    setStops([]);
    setSummary(null);
  };

  return (
    <FeatureCardShell
      title="ROUTING"
      subtitle="Multi-stop road routing with geodesic fallback"
      icon={<Navigation className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Route"
    >
      <button
        type="button"
        onClick={startPickStops}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 py-2 font-semibold text-purple-800 hover:bg-purple-100"
      >
        <Crosshair className="h-3.5 w-3.5" />
        Pick Route Stops ({stops.length} selected)
      </button>

      <button
        type="button"
        disabled={stops.length < 2 || busy}
        onClick={computeRoute}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-purple-600 py-2.5 font-bold text-white hover:bg-purple-700 disabled:opacity-40"
      >
        <Play className="h-3.5 w-3.5" />
        {busy ? "Calculating Route..." : "Compute Route"}
      </button>

      {summary && (
        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex justify-between">
            <span>Distance:</span>
            <strong className="text-blue-700">{summary.distanceKm.toFixed(2)} km</strong>
          </div>
          <div className="flex justify-between">
            <span>Est. Drive Time:</span>
            <strong>{summary.durationMin.toFixed(0)} min</strong>
          </div>
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>Engine:</span>
            <span>{summary.source}</span>
          </div>
        </div>
      )}
    </FeatureCardShell>
  );
}
