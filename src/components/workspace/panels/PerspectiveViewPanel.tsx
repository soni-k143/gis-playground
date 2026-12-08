"use client";

import React from "react";
import {
  Video,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  RotateCw,
  Play,
  Pause,
  Crosshair,
} from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

export default function PerspectiveViewPanel() {
  const { viewerRef, cesiumRef } = useWorkspace();

  const headingDeg = useWorkspaceStore((s) => s.cameraHeadingDeg);
  const pitchDeg = useWorkspaceStore((s) => s.cameraPitchDeg);
  const cameraCenter = useWorkspaceStore((s) => s.cameraCenter);
  const locked = useWorkspaceStore((s) => s.perspectiveLocked);
  const playing = useWorkspaceStore((s) => s.perspectivePlaying);
  const pivot = useWorkspaceStore((s) => s.perspectivePivot);
  const setPerspectiveState = useWorkspaceStore((s) => s.setPerspectiveState);
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);

  const lockAt = (lon: number, lat: number, rangeM: number) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    const target = Cesium.Cartesian3.fromDegrees(lon, lat, 0);
    const heading = viewer.camera.heading;
    const pitch = Math.min(viewer.camera.pitch, -0.2);
    viewer.camera.lookAt(target, new Cesium.HeadingPitchRange(heading, pitch, rangeM));
    setPerspectiveState({ locked: true, pivot: { lon, lat, rangeM } });
    viewer.scene.requestRender();
  };

  const handleToggleLock = () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    if (locked) {
      viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
      setPerspectiveState({ locked: false, playing: false });
      viewer.scene.requestRender();
    } else {
      const rangeM = Math.max(Math.min(cameraCenter.height, 250000), 1500);
      lockAt(cameraCenter.lon, cameraCenter.lat, rangeM);
    }
  };

  const handlePickPivot = () => {
    setActiveInteraction({
      toolId: "perspective-view",
      hint: "Perspective: Click on globe to set pivot lock point",
      onLeftClick: (pt) => {
        const rangeM = Math.max(Math.min(cameraCenter.height, 150000), 1500);
        lockAt(pt.lon, pt.lat, rangeM);
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const adjustAngles = (dHeadingDeg: number, dPitchDeg: number) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    if (locked && pivot) {
      const target = Cesium.Cartesian3.fromDegrees(pivot.lon, pivot.lat, 0);
      const nextHeading = viewer.camera.heading + Cesium.Math.toRadians(dHeadingDeg);
      const nextPitch = Cesium.Math.clamp(
        viewer.camera.pitch + Cesium.Math.toRadians(dPitchDeg),
        Cesium.Math.toRadians(-89),
        Cesium.Math.toRadians(-5)
      );
      viewer.camera.lookAt(
        target,
        new Cesium.HeadingPitchRange(nextHeading, nextPitch, pivot.rangeM)
      );
    } else {
      const nextHeading = viewer.camera.heading + Cesium.Math.toRadians(dHeadingDeg);
      const nextPitch = Cesium.Math.clamp(
        viewer.camera.pitch + Cesium.Math.toRadians(dPitchDeg),
        Cesium.Math.toRadians(-89),
        Cesium.Math.toRadians(-5)
      );
      viewer.camera.setView({
        orientation: {
          heading: nextHeading,
          pitch: nextPitch,
          roll: 0,
        },
      });
    }
    viewer.scene.requestRender();
  };

  const handleReset = () => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (viewer && Cesium) {
      viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
      viewer.camera.setView({
        orientation: {
          heading: 0,
          pitch: Cesium.Math.toRadians(-90),
          roll: 0,
        },
      });
      viewer.scene.requestRender();
    }
    setActiveInteraction(null);
    setPerspectiveState({ locked: false, playing: false, pivot: null });
  };

  return (
    <FeatureCardShell
      title="PERSPECTIVE VIEW"
      subtitle="Lock camera, adjust pitch/yaw & auto-orbit"
      icon={<Video className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Camera"
    >
      {/* Live Pitch & Heading telemetry */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
        <div>
          <span className="block text-[10px] font-bold uppercase text-slate-500">
            Heading (Yaw)
          </span>
          <span className="text-sm font-bold text-slate-900">
            {headingDeg.toFixed(1)}°
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-bold uppercase text-slate-500">
            Pitch
          </span>
          <span className="text-sm font-bold text-slate-900">
            {pitchDeg.toFixed(1)}°
          </span>
        </div>
      </div>

      {/* Lock Camera Controls */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleToggleLock}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition ${
            locked
              ? "border-amber-400 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          {locked ? "Unlock Camera" : "Lock Camera"}
        </button>

        <button
          type="button"
          onClick={handlePickPivot}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 font-semibold text-cyan-800 hover:bg-cyan-100"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Pick Pivot
        </button>
      </div>

      {/* Pitch & Yaw Directional Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => adjustAngles(0, 8)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 font-semibold text-slate-700 hover:border-cyan-300 hover:bg-cyan-50"
        >
          <ArrowUp className="h-3.5 w-3.5" /> Pitch Up
        </button>
        <button
          type="button"
          onClick={() => adjustAngles(0, -8)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 font-semibold text-slate-700 hover:border-cyan-300 hover:bg-cyan-50"
        >
          <ArrowDown className="h-3.5 w-3.5" /> Pitch Down
        </button>
        <button
          type="button"
          onClick={() => adjustAngles(-15, 0)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 font-semibold text-slate-700 hover:border-cyan-300 hover:bg-cyan-50"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Yaw CCW
        </button>
        <button
          type="button"
          onClick={() => adjustAngles(15, 0)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 font-semibold text-slate-700 hover:border-cyan-300 hover:bg-cyan-50"
        >
          <RotateCw className="h-3.5 w-3.5" /> Yaw CW
        </button>
      </div>

      {/* Play / Pause Rotation */}
      <button
        type="button"
        onClick={() => {
          if (!locked && !playing) {
            const rangeM = Math.max(Math.min(cameraCenter.height, 250000), 1500);
            lockAt(cameraCenter.lon, cameraCenter.lat, rangeM);
          }
          setPerspectiveState({ playing: !playing });
        }}
        className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white transition ${
          playing ? "bg-amber-600 hover:bg-amber-700" : "bg-cyan-600 hover:bg-cyan-700"
        }`}
      >
        {playing ? (
          <>
            <Pause className="h-4 w-4" /> Pause Auto-Rotate
          </>
        ) : (
          <>
            <Play className="h-4 w-4" /> Play Auto-Rotate
          </>
        )}
      </button>
    </FeatureCardShell>
  );
}
