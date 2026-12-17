"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Compass, LocateFixed, X } from "lucide-react";
import type * as CesiumType from "cesium";
import { useWorkspace } from "@/src/components/workspace/WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { resetHeadingToNorth } from "@/src/lib/workspace/cesiumHelpers";
import {
  latToWorldPx,
  lonToWorldPx,
  renderSlippyTiles,
  worldPxToLat,
  worldPxToLon,
  wrapDeltaLon,
  wrapLon,
} from "@/src/lib/workspace/tileCache";

const INSET_W = 280;
const INSET_H = 176;

/** Compute longitudinal span normalized cleanly across the antimeridian. */
function getBBoxLonSpan(west: number, east: number): number {
  let diff = east - west;
  if (diff < 0) diff += 360;
  return Math.max(0.0004, Math.min(360, diff));
}

function chooseIdealInsetZoom(lonSpanDeg: number): number {
  // Aim for the main viewport rectangle to span ~88px on the 280px inset canvas
  const ideal = Math.log2(123.75 / Math.max(lonSpanDeg, 0.0004));
  return Math.max(1, Math.min(15, Math.round(ideal)));
}

export function SmallMapInset({
  onClose,
}: {
  onClose: () => void;
}) {
  const { viewerRef, cesiumRef } = useWorkspace();
  const theme = useWorkspaceStore((s) => s.theme);
  const cameraCenter = useWorkspaceStore((s) => s.cameraCenter);
  const viewportBBox = useWorkspaceStore((s) => s.viewportBBox);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef<{
    active: boolean;
    offsetX: number;
    offsetY: number;
  }>({ active: false, offsetX: 0, offsetY: 0 });

  // Anchor keeps the background map stable while dragging the viewport box
  const [anchor, setAnchor] = useState<{
    lon: number;
    lat: number;
    zoom: number;
  }>(() => ({
    lon: cameraCenter.lon,
    lat: cameraCenter.lat,
    zoom: chooseIdealInsetZoom(
      getBBoxLonSpan(viewportBBox[0], viewportBBox[2])
    ),
  }));

  const [renderTick, setRenderTick] = useState(0);

  const triggerRepaint = useCallback(() => {
    setRenderTick((t) => (t + 1) % 100000);
  }, []);

  // Synchronize regional zoom (with hysteresis) and anchor when NOT dragging
  useEffect(() => {
    if (draggingRef.current.active) return;

    const spanLon = getBBoxLonSpan(viewportBBox[0], viewportBBox[2]);
    const currentRectPx =
      (spanLon / 360) * 256 * Math.pow(2, anchor.zoom);

    let nextZoom = anchor.zoom;
    if (
      (currentRectPx < 40 && anchor.zoom < 15) ||
      (currentRectPx > 158 && anchor.zoom > 1)
    ) {
      nextZoom = chooseIdealInsetZoom(spanLon);
    }

    const centerWx = lonToWorldPx(anchor.lon, nextZoom);
    const centerWy = latToWorldPx(anchor.lat, nextZoom);
    const camWx = lonToWorldPx(cameraCenter.lon, nextZoom);
    const camWy = latToWorldPx(cameraCenter.lat, nextZoom);

    // Handle antimeridian pixel delta cleanly
    const worldSize = 256 * Math.pow(2, nextZoom);
    let dx = camWx - centerWx;
    if (dx > worldSize / 2) dx -= worldSize;
    if (dx < -worldSize / 2) dx += worldSize;
    const dy = camWy - centerWy;

    const outOfInnerSafeZone =
      Math.abs(dx) > INSET_W * 0.24 || Math.abs(dy) > INSET_H * 0.24;

    if (nextZoom !== anchor.zoom || outOfInnerSafeZone) {
      setAnchor({
        lon: cameraCenter.lon,
        lat: cameraCenter.lat,
        zoom: nextZoom,
      });
    }
  }, [
    anchor.lat,
    anchor.lon,
    anchor.zoom,
    cameraCenter.lat,
    cameraCenter.lon,
    viewportBBox,
  ]);

  // Helper: convert (lon, lat) to pixel coords on the inset canvas
  const geoToInsetPx = useCallback(
    (lon: number, lat: number, anc: { lon: number; lat: number; zoom: number }) => {
      const worldSize = 256 * Math.pow(2, anc.zoom);
      const ancWx = lonToWorldPx(anc.lon, anc.zoom);
      const ancWy = latToWorldPx(anc.lat, anc.zoom);
      const ptWx = lonToWorldPx(wrapLon(lon), anc.zoom);
      const ptWy = latToWorldPx(lat, anc.zoom);

      let dx = ptWx - ancWx;
      if (dx > worldSize / 2) dx -= worldSize;
      if (dx < -worldSize / 2) dx += worldSize;

      return {
        x: INSET_W / 2 + dx,
        y: INSET_H / 2 + (ptWy - ancWy),
      };
    },
    []
  );

  // Compute current viewport rectangle geometry on inset canvas
  const getViewportRectPx = useCallback(
    (anc: { lon: number; lat: number; zoom: number }) => {
      const [west, south, east, north] = viewportBBox;
      const spanLon = getBBoxLonSpan(west, east);
      const centerLon = cameraCenter.lon;
      const clampedSouth = Math.max(-84, Math.min(84, south));
      const clampedNorth = Math.max(-84, Math.min(84, north));

      const leftLon = centerLon - spanLon / 2;
      const rightLon = centerLon + spanLon / 2;

      const ancWx = lonToWorldPx(anc.lon, anc.zoom);
      const ancWy = latToWorldPx(anc.lat, anc.zoom);

      const dCenterLon = wrapDeltaLon(centerLon, anc.lon);
      const centerX =
        INSET_W / 2 + (dCenterLon / 360) * 256 * Math.pow(2, anc.zoom);
      const rawW = (spanLon / 360) * 256 * Math.pow(2, anc.zoom);
      const w = Math.max(10, Math.min(INSET_W - 6, rawW));

      // Use Mercator Y for North & South edges
      const topY = INSET_H / 2 + (latToWorldPx(clampedNorth, anc.zoom) - ancWy);
      const botY = INSET_H / 2 + (latToWorldPx(clampedSouth, anc.zoom) - ancWy);
      const rawH = Math.abs(botY - topY);
      const h = Math.max(8, Math.min(INSET_H - 6, rawH));

      const centerY =
        INSET_H / 2 + (latToWorldPx(cameraCenter.lat, anc.zoom) - ancWy);

      void ancWx;
      void leftLon;
      void rightLon;

      return {
        x: centerX - w / 2,
        y: Math.min(INSET_H - h - 2, Math.max(2, centerY - h / 2)),
        w,
        h,
        centerX,
        centerY,
      };
    },
    [cameraCenter.lat, cameraCenter.lon, viewportBBox]
  );

  // Paint regional tiles + viewport extent rectangle on high-DPI canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== INSET_W * dpr || canvas.height !== INSET_H * dpr) {
      canvas.width = INSET_W * dpr;
      canvas.height = INSET_H * dpr;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Render regional World Imagery tiles around anchor
    renderSlippyTiles({
      ctx,
      width: INSET_W,
      height: INSET_H,
      centerLon: anchor.lon,
      centerLat: anchor.lat,
      tileZoom: anchor.zoom,
      onTileReady: triggerRepaint,
    });

    // Subtle tactical vignette border inside canvas
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, INSET_W - 1, INSET_H - 1);

    // 2. Draw active viewport rectangle & center marker
    const rect = getViewportRectPx(anchor);

    ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    // Crisp corner brackets when rect is large enough
    if (rect.w >= 18 && rect.h >= 14) {
      const tick = Math.min(6, rect.w * 0.25, rect.h * 0.25);
      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = 2;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(rect.x, rect.y + tick);
      ctx.lineTo(rect.x, rect.y);
      ctx.lineTo(rect.x + tick, rect.y);
      // Top-right
      ctx.moveTo(rect.x + rect.w - tick, rect.y);
      ctx.lineTo(rect.x + rect.w, rect.y);
      ctx.lineTo(rect.x + rect.w, rect.y + tick);
      // Bottom-left
      ctx.moveTo(rect.x, rect.y + rect.h - tick);
      ctx.lineTo(rect.x, rect.y + rect.h);
      ctx.lineTo(rect.x + tick, rect.y + rect.h);
      // Bottom-right
      ctx.moveTo(rect.x + rect.w - tick, rect.y + rect.h);
      ctx.lineTo(rect.x + rect.w, rect.y + rect.h);
      ctx.lineTo(rect.x + rect.w, rect.y + rect.h - tick);
      ctx.stroke();
    }

    // Center focus point
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(rect.centerX, rect.centerY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
    void geoToInsetPx;
  }, [anchor, geoToInsetPx, getViewportRectPx, renderTick, triggerRepaint]);

  // Convert inset canvas point (px, py) to target geographic coordinates and move main camera
  const panMainCameraToInsetPoint = useCallback(
    (px: number, py: number) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium) return;
      if (viewer.scene.mode === Cesium.SceneMode.MORPHING) return;

      const ancWx = lonToWorldPx(anchor.lon, anchor.zoom);
      const ancWy = latToWorldPx(anchor.lat, anchor.zoom);
      const targetLon = worldPxToLon(ancWx + (px - INSET_W / 2), anchor.zoom);
      const targetLat = worldPxToLat(ancWy + (py - INSET_H / 2), anchor.zoom);

      const camCarto = viewer.camera.positionCartographic;
      const stateCam = useWorkspaceStore.getState().cameraCenter;
      const alt = camCarto ? camCarto.height : stateCam.height;

      // Preserve camera offset relative to look-at center when tilted in 3D
      let destLon = targetLon;
      let destLat = targetLat;
      if (viewer.scene.mode === Cesium.SceneMode.SCENE3D && camCarto) {
        const camLon = Cesium.Math.toDegrees(camCarto.longitude);
        const camLat = Cesium.Math.toDegrees(camCarto.latitude);
        const dLon = wrapDeltaLon(camLon, stateCam.lon);
        const dLat = camLat - stateCam.lat;
        if (Math.abs(dLon) < 40 && Math.abs(dLat) < 40) {
          destLon = wrapLon(targetLon + dLon);
          destLat = Math.max(-85, Math.min(85, targetLat + dLat));
        }
      }

      viewer.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(
          destLon,
          Math.max(-85, Math.min(85, destLat)),
          Math.max(alt, 200)
        ),
        orientation: {
          heading: viewer.camera.heading,
          pitch: viewer.camera.pitch,
          roll: viewer.camera.roll,
        },
      });
      viewer.scene.requestRender();
    },
    [anchor.lat, anchor.lon, anchor.zoom, cesiumRef, viewerRef]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const bounds = canvas.getBoundingClientRect();
    const px = e.clientX - bounds.left;
    const py = e.clientY - bounds.top;

    const rect = getViewportRectPx(anchor);
    const insideRect =
      px >= rect.x - 8 &&
      px <= rect.x + rect.w + 8 &&
      py >= rect.y - 8 &&
      py <= rect.y + rect.h + 8;

    const offsetX = insideRect ? px - rect.centerX : 0;
    const offsetY = insideRect ? py - rect.centerY : 0;

    draggingRef.current = { active: true, offsetX, offsetY };
    panMainCameraToInsetPoint(px - offsetX, py - offsetY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current.active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const bounds = canvas.getBoundingClientRect();
    const px = Math.max(0, Math.min(INSET_W, e.clientX - bounds.left));
    const py = Math.max(0, Math.min(INSET_H, e.clientY - bounds.top));

    panMainCameraToInsetPoint(
      px - draggingRef.current.offsetX,
      py - draggingRef.current.offsetY
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current.active) return;
    draggingRef.current = { active: false, offsetX: 0, offsetY: 0 };
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }

    // Re-center regional inset smoothly on the newly dragged main viewport center
    const latest = useWorkspaceStore.getState();
    const spanLon = getBBoxLonSpan(
      latest.viewportBBox[0],
      latest.viewportBBox[2]
    );
    setAnchor({
      lon: latest.cameraCenter.lon,
      lat: latest.cameraCenter.lat,
      zoom: chooseIdealInsetZoom(spanLon),
    });
  };

  const handleResetInset = () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (viewer && Cesium) {
      resetHeadingToNorth(viewer, Cesium);
    }
    const latest = useWorkspaceStore.getState();
    const spanLon = getBBoxLonSpan(
      latest.viewportBBox[0],
      latest.viewportBBox[2]
    );
    setAnchor({
      lon: latest.cameraCenter.lon,
      lat: latest.cameraCenter.lat,
      zoom: chooseIdealInsetZoom(spanLon),
    });
  };

  const isDark = theme === "dark";

  return (
    <div
      className={`pointer-events-auto rounded-xl border shadow-2xl overflow-hidden transition-colors ${
        isDark
          ? "bg-slate-950/92 border-slate-700/80 text-slate-100"
          : "bg-white/95 border-slate-200 text-slate-800"
      } backdrop-blur-md`}
    >
      <div
        className={`flex items-center justify-between px-2.5 py-1.5 border-b ${
          isDark
            ? "border-slate-800 bg-slate-900/70"
            : "border-slate-200 bg-slate-50/90"
        }`}
      >
        <div className="flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-sky-400" />
          <span className="text-[11px] font-bold uppercase tracking-wider">
            Small Map
          </span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
              isDark
                ? "bg-slate-800 text-sky-300"
                : "bg-slate-200/80 text-slate-700"
            }`}
          >
            Z{anchor.zoom}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleResetInset}
            title="Reset North & Recenter Small Map"
            className={`p-1 rounded transition cursor-pointer ${
              isDark
                ? "hover:bg-slate-800 text-slate-300 hover:text-sky-300"
                : "hover:bg-slate-200 text-slate-600 hover:text-sky-600"
            }`}
          >
            <LocateFixed className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Hide Small Map"
            className={`p-1 rounded transition cursor-pointer ${
              isDark
                ? "hover:bg-slate-800 text-slate-400 hover:text-rose-400"
                : "hover:bg-slate-200 text-slate-500 hover:text-rose-600"
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        style={{ width: INSET_W, height: INSET_H }}
        className="block cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title="Drag the cyan box or click anywhere to pan the main map"
      />

      <div
        className={`flex items-center justify-between px-2.5 py-1 text-[10px] font-mono ${
          isDark ? "text-slate-400 bg-slate-950/90" : "text-slate-500 bg-slate-50"
        }`}
      >
        <span>
          {cameraCenter.lat.toFixed(2)}°, {cameraCenter.lon.toFixed(2)}°
        </span>
        <span className="text-[9px] uppercase tracking-wide opacity-80">
          Drag Box to Pan
        </span>
      </div>
    </div>
  );
}
