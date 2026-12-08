"use client";

import React, { useEffect, useRef, useState } from "react";
import { useWorkspace } from "./WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

/**
 * Hosts persistent map overlays that must remain alive even after their
 * control cards are closed:
 * 1. Small Map (Inset View)
 * 2. Magnifier Lens
 * 3. Perspective View Auto-Rotate loop
 */
export default function WorkspaceOverlays() {
  const { viewerRef, cesiumRef, ready } = useWorkspace();

  const smallMapOpen = useWorkspaceStore((s) => s.smallMapOpen);
  const cameraCenter = useWorkspaceStore((s) => s.cameraCenter);
  const viewportBBox = useWorkspaceStore((s) => s.viewportBBox);

  const magnifierActive = useWorkspaceStore((s) => s.magnifierActive);
  const magnifierZoom = useWorkspaceStore((s) => s.magnifierZoom);
  const magnifierRadius = useWorkspaceStore((s) => s.magnifierRadius);
  const magnifierShape = useWorkspaceStore((s) => s.magnifierShape);

  const perspectiveLocked = useWorkspaceStore((s) => s.perspectiveLocked);
  const perspectivePlaying = useWorkspaceStore((s) => s.perspectivePlaying);
  const perspectivePivot = useWorkspaceStore((s) => s.perspectivePivot);

  const lensCanvasRef = useRef<HTMLCanvasElement>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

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

  // 2. Live Magnifier Lens following cursor over the Cesium canvas
  useEffect(() => {
    if (!ready || !magnifierActive) return;
    const viewer = viewerRef.current;
    if (!viewer) return;
    const srcCanvas = viewer.scene.canvas;

    const handleMove = (e: PointerEvent) => {
      const rect = srcCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
        setCursor(null);
        return;
      }
      setCursor({ x: e.clientX, y: e.clientY });

      const dest = lensCanvasRef.current;
      if (!dest) return;
      const diameter = magnifierRadius * 2;
      if (dest.width !== diameter) dest.width = diameter;
      if (dest.height !== diameter) dest.height = diameter;

      const ctx = dest.getContext("2d");
      if (!ctx) return;

      viewer.render();
      const dprX = srcCanvas.width / Math.max(rect.width, 1);
      const dprY = srcCanvas.height / Math.max(rect.height, 1);

      const sampleW = (diameter / magnifierZoom) * dprX;
      const sampleH = (diameter / magnifierZoom) * dprY;
      const sx = x * dprX - sampleW / 2;
      const sy = y * dprY - sampleH / 2;

      ctx.clearRect(0, 0, diameter, diameter);
      ctx.fillStyle = "#040b16";
      ctx.fillRect(0, 0, diameter, diameter);
      ctx.drawImage(srcCanvas, sx, sy, sampleW, sampleH, 0, 0, diameter, diameter);

      // Crosshair at lens center
      ctx.strokeStyle = "rgba(34, 211, 238, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(magnifierRadius - 10, magnifierRadius);
      ctx.lineTo(magnifierRadius + 10, magnifierRadius);
      ctx.moveTo(magnifierRadius, magnifierRadius - 10);
      ctx.lineTo(magnifierRadius, magnifierRadius + 10);
      ctx.stroke();
    };

    window.addEventListener("pointermove", handleMove);
    return () => window.removeEventListener("pointermove", handleMove);
  }, [ready, magnifierActive, magnifierZoom, magnifierRadius, viewerRef]);

  // Small Map regional bounding coordinates (centered around current camera or world)
  const mapW = 240;
  const mapH = 140;
  const lonToX = (lon: number) => ((lon + 180) / 360) * mapW;
  const latToY = (lat: number) => ((90 - lat) / 180) * mapH;

  const [west, south, east, north] = viewportBBox;
  const boxX = Math.max(0, lonToX(Math.max(-180, west)));
  const boxY = Math.max(0, latToY(Math.min(90, north)));
  const boxW = Math.max(8, lonToX(Math.min(180, east)) - boxX);
  const boxH = Math.max(8, latToY(Math.max(-90, south)) - boxY);

  const handleInsetClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const lon = rx * 360 - 180;
    const lat = 90 - ry * 180;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        lon,
        lat,
        Math.max(cameraCenter.height, 250000)
      ),
      duration: 0.8,
    });
  };

  return (
    <>
      {/* 1. Small Map Inset */}
      {smallMapOpen && (
        <div className="pointer-events-auto absolute bottom-10 left-4 z-30 overflow-hidden rounded-xl border border-cyan-500/40 bg-[#081222]/95 p-2 shadow-2xl backdrop-blur-md">
          <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-bold tracking-wider text-cyan-300">
            <span>REGIONAL INSET</span>
            <span className="font-mono text-slate-300">
              {cameraCenter.lat.toFixed(1)}°, {cameraCenter.lon.toFixed(1)}°
            </span>
          </div>
          <svg
            width={mapW}
            height={mapH}
            viewBox={`0 0 ${mapW} ${mapH}`}
            onClick={handleInsetClick}
            className="cursor-crosshair rounded-lg border border-slate-700 bg-[#0a1b33]"
          >
            {/* Graticule lines */}
            {[-120, -60, 0, 60, 120].map((lon) => (
              <line
                key={lon}
                x1={lonToX(lon)}
                y1={0}
                x2={lonToX(lon)}
                y2={mapH}
                stroke="rgba(148,163,184,0.2)"
                strokeWidth={lon === 0 ? 1 : 0.6}
              />
            ))}
            {[-60, -30, 0, 30, 60].map((lat) => (
              <line
                key={lat}
                x1={0}
                y1={latToY(lat)}
                x2={mapW}
                y2={latToY(lat)}
                stroke="rgba(148,163,184,0.2)"
                strokeWidth={lat === 0 ? 1 : 0.6}
              />
            ))}
            {/* Simplified continent outlines for spatial orientation */}
            <path
              d="M35,35 L65,25 L75,45 L58,65 L40,55 Z M55,70 L72,72 L66,112 L52,102 Z M108,28 L145,25 L195,38 L185,68 L155,72 L145,58 L115,52 Z M112,56 L138,58 L142,88 L124,104 L112,82 Z M165,86 L195,88 L194,108 L170,108 Z"
              fill="rgba(16, 185, 129, 0.25)"
              stroke="rgba(52, 211, 153, 0.55)"
              strokeWidth={0.9}
            />
            {/* India highlight */}
            <polygon
              points={`${lonToX(68)},${latToY(35)} ${lonToX(97)},${latToY(28)} ${lonToX(77)},${latToY(8)}`}
              fill="rgba(34, 211, 238, 0.25)"
              stroke="#22d3ee"
              strokeWidth={1}
            />
            {/* Current Viewport Box */}
            <rect
              x={boxX}
              y={boxY}
              width={boxW}
              height={boxH}
              fill="rgba(34, 211, 238, 0.18)"
              stroke="#38bdf8"
              strokeWidth={1.5}
            />
            <circle
              cx={lonToX(cameraCenter.lon)}
              cy={latToY(cameraCenter.lat)}
              r={3}
              fill="#f59e0b"
            />
          </svg>
        </div>
      )}

      {/* 2. Magnifier Lens */}
      {magnifierActive && cursor && (
        <div
          className="pointer-events-none fixed z-50 overflow-hidden border-2 border-cyan-400 shadow-2xl"
          style={{
            left: cursor.x - magnifierRadius,
            top: cursor.y - magnifierRadius,
            width: magnifierRadius * 2,
            height: magnifierRadius * 2,
            borderRadius: magnifierShape === "circle" ? "9999px" : "12px",
          }}
        >
          <canvas ref={lensCanvasRef} className="h-full w-full" />
          <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
            {magnifierZoom.toFixed(1)}x
          </span>
        </div>
      )}
    </>
  );
}
