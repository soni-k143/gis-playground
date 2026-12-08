"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as turf from "@turf/turf";
import { useCesiumViewer } from "@/src/hooks/Usecesiumviewer";
import { useUnsavedChangesWarning } from "@/src/hooks/useUnsavedChangesWarning";
import TerrainToggle from "@/src/components/ui/TerrainToggle";

const ACCENT = "#00c4a1";
const PROFILE_COLOR = "#f59e0b";
const MAX_SAMPLES = 500;

interface SamplePoint {
  lon: number;
  lat: number;
  elevation: number;
}

interface PointResult {
  id: string;
  lon: number;
  lat: number;
  elevation: number;
}

interface ElevationProfile {
  id: string;
  points: SamplePoint[];
  distanceKm: number;
  minElev: number;
  maxElev: number;
  maxSlopeDeg: number;
}

export default function TerrainLab() {
  const {
    containerRef,
    viewerRef,
    cesiumRef,
    ready,
    terrainEnabled,
    terrainLoading,
    toggleTerrain,
  } = useCesiumViewer();

  const [mode, setMode] = useState<"point" | "profile">("point");
  const [isDrawing, setIsDrawing] = useState(false);
  const [clicks, setClicks] = useState<[number, number][]>([]);
  const [pointResults, setPointResults] = useState<PointResult[]>([]);
  const [profiles, setProfiles] = useState<ElevationProfile[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idCounterRef = useRef(0);
  const entityIdsRef = useRef<string[]>([]);
  const autoEnabledRef = useRef(false);

  useUnsavedChangesWarning(profiles.length > 0 || pointResults.length > 0);

  // Terrain is required for sampling. Turn it on once, not on every render.
  useEffect(() => {
    if (ready && !terrainEnabled && !terrainLoading && !autoEnabledRef.current) {
      autoEnabledRef.current = true;
      toggleTerrain();
    }
  }, [ready, terrainEnabled, terrainLoading, toggleTerrain]);

  // ── Picking: pickPosition when supported, ellipsoid as fallback ────────────
  const pickEarth = useCallback(
    (screenPos: import("cesium").Cartesian2) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium) return null;

      const scene = viewer.scene;
      let cart: import("cesium").Cartesian3 | undefined;
      if (scene.pickPositionSupported) {
        cart = scene.pickPosition(screenPos);
      }
      if (!cart) {
        cart = viewer.camera.pickEllipsoid(screenPos, scene.globe.ellipsoid);
      }
      if (!cart) return null;

      const carto = Cesium.Cartographic.fromCartesian(cart);
      return {
        lon: Cesium.Math.toDegrees(carto.longitude),
        lat: Cesium.Math.toDegrees(carto.latitude),
        height: carto.height,
      };
    },
    [viewerRef, cesiumRef]
  );

  // ── Batch elevation sampling from the viewer's existing terrain provider ───
  const sampleHeights = useCallback(
    async (coords: [number, number][]): Promise<number[]> => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium) throw new Error("Viewer not ready");

      const carto = coords.map(([lon, lat]) => Cesium.Cartographic.fromDegrees(lon, lat));
      const sampled = await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, carto);
      return sampled.map((c) => c.height ?? 0);
    },
    [viewerRef, cesiumRef]
  );

  const addMarker = useCallback(
    (lon: number, lat: number, elevation: number, id: string) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium) return;
      viewer.entities.add({
        id,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, elevation),
        point: {
          pixelSize: 8,
          color: Cesium.Color.fromCssColorString(ACCENT),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
      entityIdsRef.current.push(id);
      viewer.scene.requestRender();
    },
    [viewerRef, cesiumRef]
  );

  // ── Click and hover handlers (re-bound when mode or drawing state changes) ──
  useEffect(() => {
    if (!ready || !isDrawing) return;
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

    handler.setInputAction((e: { position: import("cesium").Cartesian2 }) => {
      const picked = pickEarth(e.position);
      if (!picked) return;

      if (mode === "point") {
        setBusy(true);
        setError(null);
        sampleHeights([[picked.lon, picked.lat]])
          .then(([elevation]) => {
            idCounterRef.current += 1;
            const id = `terrainlab-${idCounterRef.current}`;
            setPointResults((prev) => [
              ...prev,
              { id, lon: picked.lon, lat: picked.lat, elevation },
            ]);
            addMarker(picked.lon, picked.lat, elevation, id);
          })
          .catch((err: unknown) => {
            setError(`Sampling failed: ${err instanceof Error ? err.message : String(err)}`);
          })
          .finally(() => setBusy(false));
      } else {
        setClicks((prev) => [...prev, [picked.lon, picked.lat]]);
        idCounterRef.current += 1;
        const id = `terrainlab-${idCounterRef.current}`;
        addMarker(picked.lon, picked.lat, picked.height, id);
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    handler.setInputAction((e: { endPosition: import("cesium").Cartesian2 }) => {
      const picked = pickEarth(e.endPosition);
      if (picked) setHover(picked.height);
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    return () => {
      handler.destroy();
      setHover(null);
    };
  }, [ready, isDrawing, mode, viewerRef, cesiumRef, pickEarth, sampleHeights, addMarker]);

  // ── Finish an elevation profile ────────────────────────────────────────────
  const finishProfile = useCallback(async () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;
    if (clicks.length < 2) {
      setError("Click at least 2 points to build a profile.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const line = turf.lineString(clicks);
      const distanceKm = turf.length(line, { units: "kilometers" });
      const n = Math.min(MAX_SAMPLES, Math.max(20, Math.round(distanceKm * 20)));

      const samples: [number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const [lon, lat] = turf.along(line, (distanceKm * i) / n, {
          units: "kilometers",
        }).geometry.coordinates;
        samples.push([lon, lat]);
      }

      const heights = await sampleHeights(samples);
      const points: SamplePoint[] = samples.map(([lon, lat], i) => ({
        lon,
        lat,
        elevation: heights[i],
      }));

      let maxSlopeDeg = 0;
      for (let i = 1; i < points.length; i++) {
        const horizM = turf.distance(samples[i - 1], samples[i], { units: "meters" });
        const rise = Math.abs(points[i].elevation - points[i - 1].elevation);
        if (horizM > 0) {
          maxSlopeDeg = Math.max(maxSlopeDeg, (Math.atan(rise / horizM) * 180) / Math.PI);
        }
      }

      idCounterRef.current += 1;
      const id = `terrainlab-${idCounterRef.current}`;
      const elevations = heights;

      const profile: ElevationProfile = {
        id,
        points,
        distanceKm,
        minElev: Math.min(...elevations),
        maxElev: Math.max(...elevations),
        maxSlopeDeg,
      };

      viewer.entities.add({
        id,
        polyline: {
          positions: points.map((p) => Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.elevation + 5)),
          width: 3,
          material: Cesium.Color.fromCssColorString(PROFILE_COLOR),
          clampToGround: false,
          // disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
      entityIdsRef.current.push(id);
      viewer.scene.requestRender();

      setProfiles((prev) => [...prev, profile]);
      setClicks([]);
      setIsDrawing(false);
    } catch (err: unknown) {
      setError(`Profile failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }, [clicks, sampleHeights, viewerRef, cesiumRef]);

  // ── Removal and clearing (tracked by ID, never mutating during iteration) ──
  const removeEntity = useCallback(
    (id: string) => {
      const viewer = viewerRef.current;
      if (viewer) {
        viewer.entities.removeById(id);
        viewer.entities.removeById(`${id}-marker`);
        viewer.scene.requestRender();
      }
      entityIdsRef.current = entityIdsRef.current.filter((x) => x !== id);
    },
    [viewerRef]
  );

  const removeProfile = (id: string) => {
    removeEntity(id);
    setProfiles((prev) => prev.filter((p) => p.id !== id));
  };

  const removePoint = (id: string) => {
    removeEntity(id);
    setPointResults((prev) => prev.filter((p) => p.id !== id));
  };

  const clearAll = () => {
    const viewer = viewerRef.current;
    if (viewer) {
      entityIdsRef.current.forEach((id) => viewer.entities.removeById(id));
      viewer.scene.requestRender();
    }
    entityIdsRef.current = [];
    setClicks([]);
    setPointResults([]);
    setProfiles([]);
    setIsDrawing(false);
    setError(null);
    setHover(null);
  };

  const switchMode = (next: "point" | "profile") => {
    setMode(next);
    setIsDrawing(false);
    setClicks([]);
    setError(null);
  };

  const zoomTo = (points: { lon: number; lat: number }[]) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || points.length === 0) return;
    const bs = Cesium.BoundingSphere.fromPoints(
      points.map((p) => Cesium.Cartesian3.fromDegrees(p.lon, p.lat, 0))
    );
    viewer.camera.flyToBoundingSphere(bs, { duration: 0.8 });
  };

  const hasResults = pointResults.length > 0 || profiles.length > 0 || clicks.length > 0;

  // ─── UI ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-screen min-h-0 flex-col bg-gray-950">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 bg-gray-900 px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Terrain Lab</h1>
          <p className="text-sm text-gray-400">
            {!terrainEnabled
              ? "Enabling terrain…"
              : busy
              ? "Sampling elevation…"
              : isDrawing
              ? mode === "point"
                ? "Click the globe to sample elevation"
                : `Click to add profile points (${clicks.length} so far)`
              : "Choose a mode and press Start"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="flex gap-1 rounded-lg border border-gray-700 bg-gray-900 p-1">
            {(["point", "profile"] as const).map((m) => (
              <button
                key={m}
                onClick={() => switchMode(m)}
                disabled={!terrainEnabled}
                className={`rounded px-3 py-2 text-sm font-medium transition disabled:opacity-40 ${
                  mode === m ? "bg-[#00c4a1] text-white" : "text-gray-400 hover:text-white"
                }`}
              >
                {m === "point" ? "Sample Point" : "Elevation Profile"}
              </button>
            ))}
          </div>

          {!isDrawing ? (
            <button
              onClick={() => {
                setClicks([]);
                setError(null);
                setIsDrawing(true);
              }}
              disabled={!terrainEnabled || busy}
              className="rounded-lg bg-[#00c4a1] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#00b394] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Start
            </button>
          ) : (
            <button
              onClick={() => {
                setIsDrawing(false);
                setClicks([]);
              }}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
            >
              Stop
            </button>
          )}

          {isDrawing && mode === "profile" && (
            <button
              onClick={finishProfile}
              disabled={clicks.length < 2 || busy}
              className="rounded-lg bg-[#f59e0b] px-4 py-2 text-sm font-medium text-gray-900 transition hover:bg-[#d98e0a] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Finish profile
            </button>
          )}

          {hasResults && (
            <button
              onClick={clearAll}
              className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 transition hover:bg-gray-800"
            >
              Clear all
            </button>
          )}

          <div className="mx-1 self-stretch border-l border-gray-700" />

          <TerrainToggle
            enabled={terrainEnabled}
            loading={terrainLoading}
            disabled={!ready}
            onToggle={toggleTerrain}
          />
        </div>
      </div>

      {/* Globe + side panel */}
      <div className="relative min-h-0 flex-1">
        <div ref={containerRef} className="h-full w-full" />

        <div className="absolute right-5 top-5 flex max-h-[88%] w-80 flex-col gap-3 overflow-y-auto">
          {isDrawing && hover !== null && (
            <div className="rounded-xl border border-gray-700 bg-gray-900/95 px-4 py-3 text-sm shadow-xl">
              <div className="text-xs text-gray-400">Terrain height at cursor</div>
              <div className="mt-1 text-2xl font-bold text-[#00c4a1]">{hover.toFixed(0)} m</div>
            </div>
          )}

          {pointResults.length > 0 && (
            <div className="rounded-xl border border-gray-700 bg-gray-900/95 p-4 text-sm shadow-xl">
              <h2 className="mb-3 font-semibold text-white">Sampled points ({pointResults.length})</h2>
              <div className="space-y-2">
                {pointResults.map((p, i) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-2"
                  >
                    <div className="text-xs text-gray-300">
                      <div className="font-medium text-white">
                        {p.elevation.toFixed(1)} m
                      </div>
                      <div className="text-gray-500">
                        {p.lat.toFixed(5)}°, {p.lon.toFixed(5)}°
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => zoomTo([p])}
                        className="text-[11px] text-[#00c4a1] hover:underline"
                      >
                        Zoom
                      </button>
                      <button
                        onClick={() => removePoint(p.id)}
                        className="text-[11px] text-gray-500 hover:text-red-400"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {profiles.length > 0 && (
            <div className="rounded-xl border border-gray-700 bg-gray-900/95 p-4 text-sm shadow-xl">
              <h2 className="mb-3 font-semibold text-white">Profiles ({profiles.length})</h2>
              <div className="space-y-3">
                {profiles.map((p, i) => (
                  <div key={p.id} className="rounded-lg border border-gray-700 bg-gray-800/60 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-white">Profile {i + 1}</span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => zoomTo(p.points)}
                          className="text-[11px] text-[#00c4a1] hover:underline"
                        >
                          Zoom
                        </button>
                        <button
                          onClick={() => removeProfile(p.id)}
                          className="text-[11px] text-gray-500 hover:text-red-400"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-gray-400">
                      <div>
                        Distance: <span className="text-[#00c4a1]">{p.distanceKm.toFixed(2)} km</span>
                      </div>
                      <div>
                        Elevation:{" "}
                        <span className="text-[#00c4a1]">
                          {p.minElev.toFixed(0)} m – {p.maxElev.toFixed(0)} m
                        </span>
                      </div>
                      <div>
                        Max slope: <span className="text-[#f59e0b]">{p.maxSlopeDeg.toFixed(1)}°</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/50 bg-red-950/30 px-4 py-3 text-xs text-red-400 shadow-xl">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}