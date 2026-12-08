"use client";

import React from "react";
import { WorkspaceProvider, useWorkspace } from "./WorkspaceContext";
import TopLeftControls from "./TopLeftControls";
import ToolsDock from "./ToolsDock";
import WorkspaceOverlays from "./WorkspaceOverlays";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import type { ToolId } from "@/src/lib/workspace/toolRegistry";

import LayersTreePanel from "./panels/LayersTreePanel";
import DrawSelectionPanel from "./panels/DrawSelectionPanel";
import RulerMeasurementPanel from "./panels/RulerMeasurementPanel";
import PerspectiveViewPanel from "./panels/PerspectiveViewPanel";
import MapSnapshotPanel from "./panels/MapSnapshotPanel";
import ExaggerationPanel from "./panels/ExaggerationPanel";
import AlmanacPanel from "./panels/AlmanacPanel";
import SmallMapPanel from "./panels/SmallMapPanel";
import MagnifierPanel from "./panels/MagnifierPanel";
import ElevationSlopePanel from "./panels/ElevationSlopePanel";
import CutFillPanel from "./panels/CutFillPanel";
import ContourPanel from "./panels/ContourPanel";
import BallisticPanel from "./panels/BallisticPanel";
import P2PLosPanel from "./panels/P2PLosPanel";
import ViewshedPanel from "./panels/ViewshedPanel";
import RangeRingPanel from "./panels/RangeRingPanel";
import RadarCoveragePanel from "./panels/RadarCoveragePanel";
import RadioCoveragePanel from "./panels/RadioCoveragePanel";
import MilitarySymbolsPanel from "./panels/MilitarySymbolsPanel";
import ShortestPathPanel from "./panels/ShortestPathPanel";
import RoutingPanel from "./panels/RoutingPanel";
import PlaceSearchPanel from "./panels/PlaceSearchPanel";
import PointLocationPanel from "./panels/PointLocationPanel";

const PANEL_COMPONENTS: Partial<Record<ToolId, React.ComponentType>> = {
  "layers-tree": LayersTreePanel,
  "draw-selection": DrawSelectionPanel,
  "ruler-measurement": RulerMeasurementPanel,
  "perspective-view": PerspectiveViewPanel,
  "map-snapshot": MapSnapshotPanel,
  exaggeration: ExaggerationPanel,
  almanac: AlmanacPanel,
  "small-map": SmallMapPanel,
  magnifier: MagnifierPanel,
  "elevation-slope": ElevationSlopePanel,
  "cut-fill": CutFillPanel,
  contour: ContourPanel,
  ballistic: BallisticPanel,
  "p2p-los": P2PLosPanel,
  viewshed: ViewshedPanel,
  "range-ring": RangeRingPanel,
  "radar-coverage": RadarCoveragePanel,
  "radio-coverage": RadioCoveragePanel,
  "military-symbols": MilitarySymbolsPanel,
  "shortest-path": ShortestPathPanel,
  routing: RoutingPanel,
  "place-search": PlaceSearchPanel,
  "point-location": PointLocationPanel,
};

function WorkspaceViewport() {
  const { containerRef, ready, toggleTerrain } = useWorkspace();

  const openPanelId = useWorkspaceStore((s) => s.openPanelId);
  const mountedPanels = useWorkspaceStore((s) => s.mountedPanels);
  const clearAllEpoch = useWorkspaceStore((s) => s.clearAllEpoch);
  const sceneMode = useWorkspaceStore((s) => s.sceneMode);
  const terrainEnabled = useWorkspaceStore((s) => s.terrainEnabled);
  const terrainLoading = useWorkspaceStore((s) => s.terrainLoading);
  const statusText = useWorkspaceStore((s) => s.statusText);
  const activeInteraction = useWorkspaceStore((s) => s.activeInteraction);
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const cameraCenter = useWorkspaceStore((s) => s.cameraCenter);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#040b16] select-none">
      {/* Full-viewport Cesium Globe */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Global Top-Left 4 Controls: North, Zoom In, Zoom Out, Clear All */}
      <TopLeftControls />

      {/* Persistent Overlays: Small Map Inset, Magnifier Lens, Perspective Auto-Rotate */}
      <WorkspaceOverlays />

      {/* Right Floating Workspace: Active Feature Card + TOOLS Dock */}
      <div className="pointer-events-none absolute right-4 top-4 z-30 flex items-start gap-3">
        {mountedPanels.map((id) => {
          const Panel = PANEL_COMPONENTS[id];
          if (!Panel) return null;
          return (
            <div key={`${id}-${clearAllEpoch}`} className={openPanelId === id ? "block" : "hidden"}>
              <Panel />
            </div>
          );
        })}

        <ToolsDock />
      </div>

      {/* Bottom Status HUD */}
      <div className="pointer-events-none absolute bottom-2 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-[#081222]/90 px-3 py-1.5 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
          <span className="font-mono text-cyan-300">
            {cameraCenter.lat.toFixed(4)}°, {cameraCenter.lon.toFixed(4)}°
          </span>
          <span className="text-slate-600">|</span>
          <span className="max-w-md truncate">{statusText}</span>
          {activeInteraction && (
            <button
              type="button"
              onClick={() => setActiveInteraction(null)}
              className="ml-1 rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-slate-600"
            >
              Stop Pick
            </button>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-[#081222]/90 px-3 py-1.5 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-bold text-cyan-300">
            {sceneMode}
          </span>
          <button
            type="button"
            disabled={!ready || terrainLoading}
            onClick={toggleTerrain}
            className={`rounded px-2 py-0.5 font-semibold transition ${
              terrainEnabled
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {terrainLoading ? "Loading Terrain..." : terrainEnabled ? "Terrain: ON" : "Terrain: OFF"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function WorkspaceShell() {
  return (
    <WorkspaceProvider>
      <WorkspaceViewport />
    </WorkspaceProvider>
  );
}
