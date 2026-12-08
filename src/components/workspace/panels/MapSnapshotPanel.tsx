"use client";

import React, { useRef, useState } from "react";
import { Camera, Download, Pentagon, Maximize2 } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

const FEATURE_KEY = "map-snapshot";

export default function MapSnapshotPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);

  const [mode, setMode] = useState<"full" | "polygon">("full");
  const [polygonPts, setPolygonPts] = useState<[number, number][]>([]);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [capturedTs, setCapturedTs] = useState<number>(0);
  const ptsRef = useRef<[number, number][]>([]);

  const startDrawPolygon = () => {
    clearFeatureEntities(FEATURE_KEY);
    ptsRef.current = [];
    setPolygonPts([]);
    setMode("polygon");

    setActiveInteraction({
      toolId: "map-snapshot",
      hint: "Snapshot AOI: Click polygon vertices, double-click to close",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;
        const next = [...ptsRef.current, [pt.lon, pt.lat] as [number, number]];
        ptsRef.current = next;
        setPolygonPts(next);

        if (next.length === 1) {
          const previewId = "snapshot-aoi-preview";
          viewer.entities.add({
            id: previewId,
            polyline: {
              positions: new Cesium.CallbackProperty(
                () => ptsRef.current.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
                false
              ),
              width: 3,
              material: Cesium.Color.CYAN,
              clampToGround: true,
            },
          });
          registerEntities(FEATURE_KEY, [previewId]);
        }
        viewer.scene.requestRender();
      },
      onDoubleClick: () => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (viewer && Cesium && ptsRef.current.length >= 3) {
          clearFeatureEntities(FEATURE_KEY);
          const id = "snapshot-aoi-poly";
          viewer.entities.add({
            id,
            polygon: {
              hierarchy: ptsRef.current.map(([lon, lat]) =>
                Cesium.Cartesian3.fromDegrees(lon, lat)
              ),
              material: Cesium.Color.CYAN.withAlpha(0.18),
              outline: true,
              outlineColor: Cesium.Color.CYAN,
            },
          });
          registerEntities(FEATURE_KEY, [id]);
          viewer.scene.requestRender();
        }
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const captureSnapshot = () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    viewer.render();
    const srcCanvas = viewer.scene.canvas;

    if (mode === "full" || polygonPts.length < 3) {
      setCapturedTs(Date.now());
      setImageUrl(srcCanvas.toDataURL("image/png"));
      return;
    }

    // Project polygon vertices to screen coordinates to clip/crop the region
    const screenPts = polygonPts
      .map(([lon, lat]) =>
        Cesium.SceneTransforms.worldToWindowCoordinates(
          viewer.scene,
          Cesium.Cartesian3.fromDegrees(lon, lat)
        )
      )
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    if (screenPts.length < 3) {
      setCapturedTs(Date.now());
      setImageUrl(srcCanvas.toDataURL("image/png"));
      return;
    }

    const dpr = srcCanvas.width / Math.max(srcCanvas.clientWidth, 1);
    const xs = screenPts.map((p) => p.x * dpr);
    const ys = screenPts.map((p) => p.y * dpr);
    const minX = Math.max(0, Math.floor(Math.min(...xs)));
    const minY = Math.max(0, Math.floor(Math.min(...ys)));
    const maxX = Math.min(srcCanvas.width, Math.ceil(Math.max(...xs)));
    const maxY = Math.min(srcCanvas.height, Math.ceil(Math.max(...ys)));
    const w = Math.max(maxX - minX, 10);
    const h = Math.max(maxY - minY, 10);

    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const ctx = out.getContext("2d");
    if (ctx) {
      ctx.beginPath();
      screenPts.forEach((p, i) => {
        const px = p.x * dpr - minX;
        const py = p.y * dpr - minY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(srcCanvas, minX, minY, w, h, 0, 0, w, h);
    }
    setCapturedTs(Date.now());
    setImageUrl(out.toDataURL("image/png"));
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    ptsRef.current = [];
    setPolygonPts([]);
    setImageUrl(null);
    setMode("full");
  };

  return (
    <FeatureCardShell
      title="MAP SNAPSHOT"
      subtitle="Capture full viewport or polygon region"
      icon={<Camera className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Snapshot"
    >
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setMode("full");
            setActiveInteraction(null);
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition ${
            mode === "full"
              ? "border-cyan-500 bg-cyan-600 text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Maximize2 className="h-3.5 w-3.5" /> Full Viewport
        </button>

        <button
          type="button"
          onClick={startDrawPolygon}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition ${
            mode === "polygon"
              ? "border-cyan-500 bg-cyan-600 text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Pentagon className="h-3.5 w-3.5" /> Draw Polygon
        </button>
      </div>

      {mode === "polygon" && (
        <p className="rounded-lg bg-cyan-50 px-2.5 py-1.5 text-[11px] text-cyan-800">
          Polygon vertices: <strong>{polygonPts.length}</strong>{" "}
          {polygonPts.length < 3 ? "(click map & double-click to finish)" : "(AOI ready)"}
        </p>
      )}

      <button
        type="button"
        onClick={captureSnapshot}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
      >
        <Camera className="h-4 w-4" /> Capture Snapshot
      </button>

      {imageUrl && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt="Map snapshot preview"
            className="max-h-44 w-full rounded-lg border border-slate-200 object-contain bg-slate-950"
          />
          <a
            href={imageUrl}
            download={`gis-snapshot-${capturedTs}.png`}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5" /> Download PNG
          </a>
        </div>
      )}
    </FeatureCardShell>
  );
}
