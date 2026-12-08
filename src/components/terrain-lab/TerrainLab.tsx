"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as turf from "@turf/turf";
import type { Feature, Point, LineString } from "geojson";
import { useCesiumViewer } from "@/src/hooks/Usecesiumviewer";
import { useUnsavedChangesWarning } from "@/src/hooks/useUnsavedChangesWarning";
import TerrainToggle from "@/src/components/ui/TerrainToggle";

const ACCENT = "#00c4a1";
const PROFILE_COLOR = "#f59e0b"; // amber

interface ElevationPoint {
  id: string;
  lat: number;
  lon: number;
  elevation: number;
}

interface ElevationProfile {
  id: string;
  label: string;
  points: ElevationPoint[];
  distance: number; // km
  minElev: number;
  maxElev: number;
  maxSlope: number; // degrees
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
  const [drawPoints, setDrawPoints] = useState<[number, number][]>([]);
  const [profiles, setProfiles] = useState<ElevationProfile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hoveredElevation, setHoveredElevation] = useState<number | null>(null);

  const profileCounterRef = useRef(0);
  const profileEntityIdsRef = useRef<string[]>([]);
  const screenSpaceHandlerRef = useRef<import("cesium").ScreenSpaceEventHandler | null>(
    null
  );

  useUnsavedChangesWarning(drawPoints.length > 0 || profiles.length > 0);

  // ── Terrain must be enabled ────────────────────────────────────────────────
  useEffect(() => {
    if (ready && !terrainEnabled) {
      toggleTerrain();
    }
  }, [ready, terrainEnabled, toggleTerrain]);

  // ── Sample elevation at a point ─────────────────────────────────────────────
  const sampleElevation = useCallback(
    async (lon: number, lat: number): Promise<number | null> => {
      const Cesium = cesiumRef.current;
      if (!Cesium) return null;

      try {
        const terrainProvider = Cesium.Ion.defaultAccessToken
          ? await Cesium.createWorldTerrainAsync()
          : null;

        if (!terrainProvider) {
          // Fallback: use viewer's terrain provider if available
          const viewer = viewerRef.current;
          if (!viewer) return null;
          const provider = viewer.terrainProvider;
          if (!provider) return null;

          const cartographic = Cesium.Cartographic.fromDegrees(lon, lat);
          const positions = [cartographic];

          // Use sampleTerrainMostDetailed for accurate elevation
          const sampledPositions = await Cesium.sampleTerrainMostDetailed(
            provider,
            positions
          );

          if (sampledPositions && sampledPositions[0]) {
            return sampledPositions[0].height || 0;
          }
          return null;
        }

        const cartographic = Cesium.Cartographic.fromDegrees(lon, lat);
        const positions = [cartographic];
        const sampledPositions = await Cesium.sampleTerrainMostDetailed(
          terrainProvider,
          positions
        );

        if (sampledPositions && sampledPositions[0]) {
          return sampledPositions[0].height || 0;
        }
        return null;
      } catch (err) {
        console.error("Elevation sampling error:", err);
        return null;
      }
    },
    [cesiumRef, viewerRef]
  );

  // ── Sample elevation along a profile ────────────────────────────────────────
  const sampleProfile = useCallback(
    async (points: [number, number][]) => {
      if (points.length < 2) {
        setError("Need at least 2 points for a profile.");
        return;
      }

      setError(null);
      const Cesium = cesiumRef.current;
      if (!Cesium) return;

      try {
        // Create a line from the points
        const line = turf.lineString(points);
        const distance = turf.length(line, { units: "kilometers" });

        // Sample along the line at regular intervals
        const samples = Math.min(Math.max(50, Math.floor(distance * 20)), 500); // 50-500 samples
        const sampledPoints: ElevationPoint[] = [];

        for (let i = 0; i <= samples; i++) {
          const along = turf.along(line, (distance / samples) * i, {
            units: "kilometers",
          });
          const [lon, lat] = along.geometry.coordinates;

          const elevation = await sampleElevation(lon, lat);
          if (elevation !== null) {
            sampledPoints.push({
              id: `${i}`,
              lat,
              lon,
              elevation,
            });
          }
        }

        if (sampledPoints.length === 0) {
          setError("Failed to sample terrain data. Is terrain enabled?");
          return;
        }

        // Calculate statistics
        const elevations = sampledPoints.map((p) => p.elevation);
        const minElev = Math.min(...elevations);
        const maxElev = Math.max(...elevations);

        // Calculate max slope (elevation change / horizontal distance)
        let maxSlope = 0;
        for (let i = 1; i < sampledPoints.length; i++) {
          const p1 = sampledPoints[i - 1];
          const p2 = sampledPoints[i];
          const elevChange = Math.abs(p2.elevation - p1.elevation);
          const horizDist = turf.distance([p1.lon, p1.lat], [p2.lon, p2.lat], {
            units: "kilometers",
          });
          if (horizDist > 0) {
            const slope = Math.atan(elevChange / horizDist) * (180 / Math.PI);
            maxSlope = Math.max(maxSlope, slope);
          }
        }

        profileCounterRef.current += 1;
        const profileId = `profile-${profileCounterRef.current}`;
        const profile: ElevationProfile = {
          id: profileId,
          label: `Profile ${profileCounterRef.current}`,
          points: sampledPoints,
          distance,
          minElev,
          maxElev,
          maxSlope,
        };

        setProfiles((prev) => [...prev, profile]);
        renderProfile(profile);
        setDrawPoints([]);
        setIsDrawing(false);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(`Failed to sample profile: ${msg}`);
      }
    },
    [sampleElevation]
  );

  // ── Render profile on globe ────────────────────────────────────────────────
  const renderProfile = useCallback(
    (profile: ElevationProfile) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium) return;

      try {
        // Draw a polyline for the profile path
        const positions = profile.points.map((p) =>
          Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.elevation + 50)
        );

        viewer.entities.add({
          id: profile.id,
          polyline: {
            positions,
            width: 3,
            material: Cesium.Color.fromCssColorString(PROFILE_COLOR),
            clampToGround: false,
            // disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });

        // Add start and end markers
        if (profile.points.length > 0) {
          const start = profile.points[0];
          const end = profile.points[profile.points.length - 1];

          viewer.entities.add({
            id: `${profile.id}-start`,
            position: Cesium.Cartesian3.fromDegrees(start.lon, start.lat, start.elevation),
            point: {
              pixelSize: 8,
              color: Cesium.Color.GREEN,
              outlineColor: Cesium.Color.WHITE,
              outlineWidth: 2,
            },
          });

          viewer.entities.add({
            id: `${profile.id}-end`,
            position: Cesium.Cartesian3.fromDegrees(end.lon, end.lat, end.elevation),
            point: {
              pixelSize: 8,
              color: Cesium.Color.RED,
              outlineColor: Cesium.Color.WHITE,
              outlineWidth: 2,
            },
          });
        }

        profileEntityIdsRef.current.push(profile.id, `${profile.id}-start`, `${profile.id}-end`);
        viewer.scene.requestRender();
      } catch (err) {
        console.error("Render profile error:", err);
      }
    },
    [viewerRef, cesiumRef]
  );

  // ── Handle mouse clicks for drawing ────────────────────────────────────────
  useEffect(() => {
    if (!ready || !isDrawing) return;

    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    let handler = screenSpaceHandlerRef.current;
    if (!handler) {
      handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
      screenSpaceHandlerRef.current = handler;
    }

    const onLeftClick = (e: any) => {
      const earthPosition = viewer.scene.pickPosition(e.position);
      if (!earthPosition) return;

      const cartographic = Cesium.Cartographic.fromCartesian(earthPosition);
      const lon = Cesium.Math.toDegrees(cartographic.longitude);
      const lat = Cesium.Math.toDegrees(cartographic.latitude);

      setDrawPoints((prev) => [...prev, [lon, lat]]);

      // Add a marker on the globe
      viewer.entities.add({
        position: earthPosition,
        point: {
          pixelSize: 6,
          color: Cesium.Color.fromCssColorString(ACCENT),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 1,
        },
      });

      viewer.scene.requestRender();
    };

    const onMouseMove = (e: any) => {
      const earthPosition = viewer.scene.pickPosition(e.endPosition);
      if (!earthPosition) return;

      const cartographic = Cesium.Cartographic.fromCartesian(earthPosition);
      const elev = Math.round(cartographic.height * 10) / 10;
      setHoveredElevation(elev);
    };

    handler.setInputAction(onLeftClick, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    handler.setInputAction(onMouseMove, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    return () => {
      handler?.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_CLICK);
      handler?.removeInputAction(Cesium.ScreenSpaceEventType.MOUSE_MOVE);
    };
  }, [ready, isDrawing, viewerRef, cesiumRef]);

  // ── Clear all ──────────────────────────────────────────────────────────────
  const clearAll = useCallback(() => {
    const viewer = viewerRef.current;
    if (viewer) {
      // Remove all profile entities
      profileEntityIdsRef.current.forEach((id) => {
        viewer.entities.removeById(id);
      });
      profileEntityIdsRef.current = [];

      // Remove all draw point markers
      viewer.entities.values.forEach((entity) => {
        if (!entity.id || (typeof entity.id === "string" && !entity.id.startsWith("highlight"))) {
          viewer.entities.remove(entity);
        }
      });

      viewer.scene.requestRender();
    }

    setDrawPoints([]);
    setProfiles([]);
    setError(null);
    setIsDrawing(false);
  }, [viewerRef]);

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
              : isDrawing
              ? mode === "point"
                ? "Click to sample elevation"
                : "Click to add profile points (2+ needed)"
              : "Select a mode and start drawing"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {/* Mode selector */}
          <div className="flex gap-1 rounded-lg border border-gray-700 bg-gray-900 p-1">
            <button
              onClick={() => { setMode("point"); setIsDrawing(false); setDrawPoints([]); }}
              disabled={!terrainEnabled}
              className={`rounded px-3 py-2 text-sm font-medium transition disabled:opacity-40 ${
                mode === "point"
                  ? "bg-[#00c4a1] text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Sample Point
            </button>
            <button
              onClick={() => { setMode("profile"); setIsDrawing(false); setDrawPoints([]); }}
              disabled={!terrainEnabled}
              className={`rounded px-3 py-2 text-sm font-medium transition disabled:opacity-40 ${
                mode === "profile"
                  ? "bg-[#00c4a1] text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Elevation Profile
            </button>
          </div>

          {/* Start/Stop drawing */}
          <button
            onClick={() => {
              if (isDrawing && mode === "profile") {
                sampleProfile(drawPoints);
              } else {
                setIsDrawing(!isDrawing);
                setDrawPoints([]);
              }
            }}
            disabled={!terrainEnabled}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isDrawing
                ? "bg-red-600 text-white hover:bg-red-700"
                : "bg-[#00c4a1] text-white hover:bg-[#00b394]"
            }`}
          >
            {isDrawing ? (mode === "profile" ? "Finish Profile" : "Stop") : "Start"}
          </button>

          {(drawPoints.length > 0 || profiles.length > 0) && (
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

        {/* Side panel */}
        <div className="absolute right-5 top-5 flex max-h-[88%] w-80 flex-col gap-3 overflow-y-auto">
          
          {/* Current elevation (hover) */}
          {isDrawing && hoveredElevation !== null && (
            <div className="rounded-xl border border-gray-700 bg-gray-900/95 px-4 py-3 text-sm shadow-xl">
              <div className="text-xs text-gray-400">Elevation at cursor</div>
              <div className="mt-1 text-2xl font-bold text-[#00c4a1]">
                {hoveredElevation.toFixed(0)} m
              </div>
            </div>
          )}

          {/* Draw points */}
          {drawPoints.length > 0 && (
            <div className="rounded-xl border border-gray-700 bg-gray-900/95 p-4 text-sm shadow-xl">
              <div className="mb-2 font-semibold text-white">
                Points ({drawPoints.length})
              </div>
              <div className="space-y-1 text-xs text-gray-400">
                {drawPoints.map((pt, i) => (
                  <div key={i}>
                    {i + 1}. {pt[0].toFixed(4)}°, {pt[1].toFixed(4)}°
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Profiles */}
          {profiles.length > 0 && (
            <div className="rounded-xl border border-gray-700 bg-gray-900/95 p-4 text-sm shadow-xl">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-white">Profiles ({profiles.length})</h2>
                <button
                  onClick={() => setProfiles([])}
                  className="text-xs text-gray-500 hover:text-red-400"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-3">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg border border-gray-700 bg-gray-800/60 p-3"
                  >
                    <div className="text-sm font-medium text-white">{p.label}</div>
                    <div className="mt-2 space-y-1 text-xs text-gray-400">
                      <div>
                        Distance: <span className="text-[#00c4a1]">{p.distance.toFixed(2)} km</span>
                      </div>
                      <div>
                        Elevation:{" "}
                        <span className="text-[#00c4a1]">
                          {p.minElev.toFixed(0)}m – {p.maxElev.toFixed(0)}m
                        </span>
                      </div>
                      <div>
                        Max Slope:{" "}
                        <span className="text-[#f59e0b]">{p.maxSlope.toFixed(1)}°</span>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        // Zoom to profile
                        const viewer = viewerRef.current;
                        const Cesium = cesiumRef.current;
                        if (viewer && Cesium) {
                          const positions = p.points.map((pt) =>
                            Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat)
                          );
                          const bs = Cesium.BoundingSphere.fromPoints(positions);
                          viewer.camera.flyToBoundingSphere(bs, { duration: 0.8 });
                        }
                      }}
                      className="mt-2 w-full rounded bg-[#00c4a1]/20 py-1 text-xs text-[#00c4a1] hover:bg-[#00c4a1]/30"
                    >
                      Zoom to profile
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="rounded-xl border border-red-500/50 bg-red-950/30 px-4 py-3 text-xs text-red-400 shadow-xl">
              {error}
            </div>
          )}
        </div>

        {/* Legend */}
        {profiles.length > 0 && (
          <div className="absolute bottom-5 left-5 flex items-center gap-6 rounded-lg border border-gray-700 bg-gray-900/90 px-4 py-2 text-xs text-gray-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ACCENT }} />
              Sample point
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PROFILE_COLOR }} />
              Profile line
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-green-500" />
              Start
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-red-500" />
              End
            </span>
          </div>
        )}
      </div>
    </div>
  );
}