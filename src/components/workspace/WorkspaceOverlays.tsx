"use client";

import React, { useEffect, useRef, useState } from "react";
import type * as CesiumType from "cesium";
import { useWorkspace } from "./WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { pickGlobePoint } from "@/src/lib/workspace/cesiumHelpers";

/**
 * Optical Magnifier Lens backed by a lightweight secondary Cesium Viewer
 * mounted ONLY while `magnifierActive === true`.
 * Renders native crisp map tiles at `magnifierZoom` (1.5x - 5.0x) without pixel blur,
 * and cleans up its WebGL context immediately when stopped or reset.
 */
function OpticalMagnifierLens({
  zoom,
  radius,
  shape,
}: {
  zoom: number;
  radius: number;
  shape: "circle" | "square";
}) {
  const { viewerRef, cesiumRef, ready } = useWorkspace();
  const sceneMode = useWorkspaceStore((s) => s.sceneMode);
  const terrainEnabled = useWorkspaceStore((s) => s.terrainEnabled);

  const lensContainerRef = useRef<HTMLDivElement>(null);
  const lensViewerRef = useRef<CesiumType.Viewer | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!ready || !lensContainerRef.current) return;
    let cancelled = false;
    let localLens: CesiumType.Viewer | undefined;

    const initLens = async () => {
      if (typeof window !== "undefined") {
        window.CESIUM_BASE_URL = "/cesium/";
      }
      const Cesium = cesiumRef.current ?? (await import("cesium"));
      if (cancelled || !lensContainerRef.current) return;

      Cesium.Ion.defaultAccessToken = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN ?? "";

      localLens = new Cesium.Viewer(lensContainerRef.current, {
        animation: false,
        timeline: false,
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        fullscreenButton: false,
        selectionIndicator: false,
        infoBox: false,
        creditContainer: document.createElement("div"),
        sceneMode:
          sceneMode === "2D" ? Cesium.SceneMode.SCENE2D : Cesium.SceneMode.SCENE3D,
        requestRenderMode: true,
        maximumRenderTimeChange: Infinity,
      });

      // Disable user input on the lens viewer itself
      localLens.scene.screenSpaceCameraController.enableInputs = false;

      // Sync terrain provider if enabled on main viewer
      if (terrainEnabled && viewerRef.current) {
        localLens.terrainProvider = viewerRef.current.terrainProvider;
      }

      lensViewerRef.current = localLens;
      localLens.scene.requestRender();
    };

    initLens().catch((err) => console.error("Magnifier lens init failed:", err));

    return () => {
      cancelled = true;
      localLens?.destroy();
      if (lensViewerRef.current === localLens) {
        lensViewerRef.current = null;
      }
    };
  }, [ready, sceneMode, terrainEnabled, viewerRef, cesiumRef]);

  useEffect(() => {
    if (!ready) return;
    const mainViewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!mainViewer || !Cesium) return;

    const mainCanvas = mainViewer.scene.canvas;

    const onMove = (e: PointerEvent) => {
      const rect = mainCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
        setCursor(null);
        return;
      }
      setCursor({ x: e.clientX, y: e.clientY });

      const lensViewer = lensViewerRef.current;
      if (!lensViewer) return;

      const pt = pickGlobePoint(mainViewer, Cesium, new Cesium.Cartesian2(x, y));
      if (!pt) return;

      const camCarto = mainViewer.camera.positionCartographic;
      const mainAlt = camCarto ? Math.max(camCarto.height, 250) : 100000;
      const currentZoom = useWorkspaceStore.getState().magnifierZoom;
      const targetAlt = Math.max(mainAlt / currentZoom, 120);

      lensViewer.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat, targetAlt),
        orientation: {
          heading: mainViewer.camera.heading,
          pitch: Cesium.Math.toRadians(-90),
          roll: 0,
        },
      });
      lensViewer.scene.requestRender();
    };

    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [ready, viewerRef, cesiumRef]);

  const diameter = radius * 2;

  return (
    <div
      className="pointer-events-none fixed z-50 overflow-hidden border-2 border-cyan-400 bg-[#040b16] shadow-2xl"
      style={{
        left: cursor ? cursor.x - radius : -9999,
        top: cursor ? cursor.y - radius : -9999,
        width: diameter,
        height: diameter,
        borderRadius: shape === "circle" ? "9999px" : "12px",
        opacity: cursor ? 1 : 0,
      }}
    >
      <div ref={lensContainerRef} className="h-full w-full" />
      {/* Center reticle */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="relative h-5 w-5">
          <span className="absolute left-0 right-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-cyan-300/90" />
          <span className="absolute bottom-0 left-1/2 top-0 w-[1.5px] -translate-x-1/2 bg-cyan-300/90" />
        </div>
      </div>
      <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
        {zoom.toFixed(1)}x
      </span>
    </div>
  );
}

/**
 * Hosts persistent map overlays that remain active even after their cards close:
 * 1. Small Map (Inset View with real NaturalEarthII satellite imagery + draggable synced viewport box)
 * 2. Optical Magnifier Lens
 * 3. Perspective View Auto-Rotate loop
 */
export default function WorkspaceOverlays() {
  const { viewerRef, cesiumRef, ready } = useWorkspace();

  const smallMapOpen = useWorkspaceStore((s) => s.smallMapOpen);
  const cameraCenter = useWorkspaceStore((s) => s.cameraCenter);
  const viewportBBox = useWorkspaceStore((s) => s.viewportBBox);
  const theme = useWorkspaceStore((s) => s.theme);
  const themeColor = useWorkspaceStore((s) => s.themeColor);

  const magnifierActive = useWorkspaceStore((s) => s.magnifierActive);
  const magnifierZoom = useWorkspaceStore((s) => s.magnifierZoom);
  const magnifierRadius = useWorkspaceStore((s) => s.magnifierRadius);
  const magnifierShape = useWorkspaceStore((s) => s.magnifierShape);

  const perspectiveLocked = useWorkspaceStore((s) => s.perspectiveLocked);
  const perspectivePlaying = useWorkspaceStore((s) => s.perspectivePlaying);
  const perspectivePivot = useWorkspaceStore((s) => s.perspectivePivot);

  const [isDragging, setIsDragging] = useState(false);

  // 1. Perspective Auto-Rotate Loop
  useEffect(() => {
    if (!ready || !perspectiveLocked || !perspectivePlaying || !perspectivePivot) return;
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const target = Cesium.Cartesian3.fromDegrees(
        perspectivePivot.lon,
        perspectivePivot.lat,
        0
      );
      const nextHeading = viewer.camera.heading + Cesium.Math.toRadians(18 * dt);
      viewer.camera.lookAt(
        target,
        new Cesium.HeadingPitchRange(
          nextHeading,
          viewer.camera.pitch,
          perspectivePivot.rangeM
        )
      );
      viewer.scene.requestRender();
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [ready, perspectiveLocked, perspectivePlaying, perspectivePivot, viewerRef, cesiumRef]);

  // 2. Small Map Inset sizing (NaturalEarthII 4x2 level-1 tile grid)
  const mapW = 256;
  const mapH = 128;
  const lonToX = (lon: number) => ((lon + 180) / 360) * mapW;
  const latToY = (lat: number) => ((90 - lat) / 180) * mapH;

  const [rawWest, rawSouth, rawEast, rawNorth] = viewportBBox;
  // Handle antimeridian wrap or invalid wide boxes smoothly
  const spanLon =
    rawEast >= rawWest ? Math.min(360, rawEast - rawWest) : 360;
  const spanLat = Math.max(0.2, Math.min(180, rawNorth - rawSouth));

  const centerX = lonToX(cameraCenter.lon);
  const centerY = latToY(cameraCenter.lat);
  const boxW = Math.max(8, Math.min(mapW, (spanLon / 360) * mapW));
  const boxH = Math.max(6, Math.min(mapH, (spanLat / 180) * mapH));
  const boxX = Math.max(0, Math.min(mapW - boxW, centerX - boxW / 2));
  const boxY = Math.max(0, Math.min(mapH - boxH, centerY - boxH / 2));

  const panMainMapToNormalized = (rx: number, ry: number, smoothFly = false) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;
    const lon = Math.max(-179.9, Math.min(179.9, rx * 360 - 180));
    const lat = Math.max(-85, Math.min(85, 90 - ry * 180));
    const dest = Cesium.Cartesian3.fromDegrees(
      lon,
      lat,
      Math.max(cameraCenter.height, 2500)
    );

    if (smoothFly) {
      viewer.camera.flyTo({ destination: dest, duration: 0.5 });
    } else {
      viewer.camera.setView({
        destination: dest,
        orientation: {
          heading: viewer.camera.heading,
          pitch: viewer.camera.pitch,
          roll: 0,
        },
      });
      viewer.scene.requestRender();
    }
  };

  const handleInsetPointer = (e: React.MouseEvent<SVGSVGElement>, smoothFly: boolean) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    panMainMapToNormalized(rx, ry, smoothFly);
  };

  const isDark = theme === "dark";

  return (
    <>
      {/* 1. Small Map Inset with real NaturalEarthII Satellite Tiles */}
      {smallMapOpen && (
        <div
          className={`pointer-events-auto absolute bottom-12 left-4 z-30 overflow-hidden rounded-xl border p-2 shadow-2xl backdrop-blur-md ${
            isDark
              ? "bg-[#081222]/95 text-slate-100"
              : "bg-white/95 text-slate-900"
          }`}
          style={{ borderColor: `${themeColor}70` }}
        >
          <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-bold tracking-wider">
            <span style={{ color: themeColor }}>SMALL MAP</span>
            <span className="font-mono opacity-80">
              {cameraCenter.lat.toFixed(2)}°, {cameraCenter.lon.toFixed(2)}°
            </span>
          </div>

          <div
            className="relative overflow-hidden rounded-lg border border-slate-700"
            style={{ width: mapW, height: mapH }}
          >
            {/* 4x2 NaturalEarthII EPSG:4326 TMS tiles */}
            <div className="grid h-full w-full grid-cols-4 grid-rows-2 pointer-events-none select-none">
              {[1, 0].map((tmsY) =>
                [0, 1, 2, 3].map((tmsX) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${tmsX}-${tmsY}`}
                    src={`/cesium/Assets/Textures/NaturalEarthII/1/${tmsX}/${tmsY}.jpg`}
                    alt=""
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                ))
              )}
            </div>

            {/* Interactive SVG Viewport Overlay */}
            <svg
              width={mapW}
              height={mapH}
              viewBox={`0 0 ${mapW} ${mapH}`}
              onClick={(e) => {
                if (!isDragging) handleInsetPointer(e, true);
              }}
              onMouseMove={(e) => {
                if (isDragging) handleInsetPointer(e, false);
              }}
              onMouseUp={() => setIsDragging(false)}
              onMouseLeave={() => setIsDragging(false)}
              className="absolute inset-0 cursor-crosshair"
            >
              {/* Draggable Viewport Bounding Box */}
              <rect
                x={boxX}
                y={boxY}
                width={boxW}
                height={boxH}
                fill={`${themeColor}33`}
                stroke={themeColor}
                strokeWidth={2}
                className="cursor-move"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setIsDragging(true);
                }}
              />
              {/* Center Point */}
              <circle
                cx={centerX}
                cy={centerY}
                r={3.5}
                fill="#ef4444"
                stroke="#ffffff"
                strokeWidth={1.2}
                className="pointer-events-none"
              />
            </svg>
          </div>
        </div>
      )}

      {/* 2. Optical Magnifier Lens (true zoomed Cesium view, zero blur) */}
      {magnifierActive && (
        <OpticalMagnifierLens
          zoom={magnifierZoom}
          radius={magnifierRadius}
          shape={magnifierShape}
        />
      )}
    </>
  );
}
