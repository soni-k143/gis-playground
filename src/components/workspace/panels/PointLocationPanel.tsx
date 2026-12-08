"use client";

import React, { useState } from "react";
import { LocateFixed, Crosshair, Copy, Check, Navigation } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { formatDMS, sampleTerrainSafe } from "@/src/lib/workspace/cesiumHelpers";

const FEATURE_KEY = "point-location";

export default function PointLocationPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [latInput, setLatInput] = useState("28.6139");
  const [lonInput, setLonInput] = useState("77.2090");
  const [elevM, setElevM] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const placePin = async (lon: number, lat: number, fly = false) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    const [h] = await sampleTerrainSafe(viewer, Cesium, [[lon, lat]]);
    setElevM(h ?? 0);

    clearFeatureEntities(FEATURE_KEY);
    const id = "point-location-pin";
    viewer.entities.add({
      id,
      position: Cesium.Cartesian3.fromDegrees(lon, lat, h ?? 0),
      point: {
        pixelSize: 12,
        color: Cesium.Color.fromCssColorString("#a855f7"),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2,
      },
      label: {
        text: `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`,
        font: "11px sans-serif",
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
        backgroundColor: Cesium.Color.BLACK.withAlpha(0.7),
        pixelOffset: new Cesium.Cartesian2(0, -16),
      },
    });
    registerEntities(FEATURE_KEY, [id]);
    addLayer({
      id: FEATURE_KEY,
      groupId: "navigation",
      name: "Point Location Pin",
      kind: "navigation",
      visible: true,
      opacity: 1,
      entityIds: [id],
    });
    if (fly) {
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(lon, lat, 35000),
        duration: 0.9,
      });
    }
    viewer.scene.requestRender();
  };

  const pickOnGlobe = () => {
    setActiveInteraction({
      toolId: "point-location",
      hint: "Point Location: Click globe to inspect coordinates & elevation",
      onLeftClick: (pt) => {
        setLatInput(pt.lat.toFixed(6));
        setLonInput(pt.lon.toFixed(6));
        placePin(pt.lon, pt.lat, false);
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const latNum = parseFloat(latInput);
  const lonNum = parseFloat(lonInput);
  const valid =
    Number.isFinite(latNum) &&
    Number.isFinite(lonNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lonNum >= -180 &&
    lonNum <= 180;

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    setElevM(null);
  };

  return (
    <FeatureCardShell
      title="POINT LOCATION"
      subtitle="Decimal / DMS coordinates & elevation inspector"
      icon={<LocateFixed className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Pin"
    >
      <button
        type="button"
        onClick={pickOnGlobe}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 py-2 font-semibold text-purple-800 hover:bg-purple-100"
      >
        <Crosshair className="h-3.5 w-3.5" /> Pick Point on Map
      </button>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Latitude</span>
          <input
            type="text"
            value={latInput}
            onChange={(e) => setLatInput(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono font-semibold"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Longitude</span>
          <input
            type="text"
            value={lonInput}
            onChange={(e) => setLonInput(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono font-semibold"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={!valid}
        onClick={() => valid && placePin(lonNum, latNum, true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-purple-600 py-2 font-bold text-white hover:bg-purple-700 disabled:opacity-40"
      >
        <Navigation className="h-3.5 w-3.5" /> Go To & Pin
      </button>

      {valid && (
        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5 text-[11px]">
          <div className="flex justify-between">
            <span className="text-slate-500">DMS Lat:</span>
            <strong className="font-mono">{formatDMS(latNum, true)}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">DMS Lon:</span>
            <strong className="font-mono">{formatDMS(lonNum, false)}</strong>
          </div>
          {elevM !== null && (
            <div className="flex justify-between">
              <span className="text-slate-500">Elevation:</span>
              <strong>{elevM.toFixed(1)} m</strong>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(`${latNum.toFixed(6)}, ${lonNum.toFixed(6)}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="mt-1 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1 font-semibold text-slate-700 hover:bg-slate-100"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied!" : "Copy Decimal Coordinates"}
          </button>
        </div>
      )}
    </FeatureCardShell>
  );
}
