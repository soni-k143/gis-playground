"use client";

import React, { useState } from "react";
import { WorkspaceProvider, useWorkspace } from "./WorkspaceContext";
import TopLeftControls from "./TopLeftControls";
import ToolsDock from "./ToolsDock";
import WorkspaceOverlays from "./WorkspaceOverlays";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import type { ToolId } from "@/src/lib/workspace/toolRegistry";
import { X, Sun, Moon, Bell, User, Check, Palette, Trash2, CheckCheck, Shield } from "lucide-react";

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

const THEME_COLORS = [
  { name: "Teal", color: "#00c4a1" },
  { name: "Blue", color: "#3b82f6" },
  { name: "Purple", color: "#8b5cf6" },
  { name: "Pink", color: "#ec4899" },
  { name: "Orange", color: "#f97316" },
  { name: "Green", color: "#22c55e" },
];

type HeaderMenu = "color" | "notifications" | "profile" | null;

function WorkspaceHeader({ onClearAll }: { onClearAll: () => void }) {
  const theme = useWorkspaceStore((s) => s.theme);
  const setTheme = useWorkspaceStore((s) => s.setTheme);
  const themeColor = useWorkspaceStore((s) => s.themeColor);
  const setThemeColor = useWorkspaceStore((s) => s.setThemeColor);
  const notificationCount = useWorkspaceStore((s) => s.notificationCount);
  const notifications = useWorkspaceStore((s) => s.notifications);
  const markAllNotificationsRead = useWorkspaceStore((s) => s.markAllNotificationsRead);
  const clearNotifications = useWorkspaceStore((s) => s.clearNotifications);
  const layers = useWorkspaceStore((s) => s.layers);
  const sceneMode = useWorkspaceStore((s) => s.sceneMode);
  const terrainEnabled = useWorkspaceStore((s) => s.terrainEnabled);

  const [openMenu, setOpenMenu] = useState<HeaderMenu>(null);
  const isDark = theme === "dark";

  const dropdownCardClass = isDark
    ? "bg-[#071121] text-slate-100 border-slate-700"
    : "bg-white text-slate-900 border-slate-200";

  return (
    <div
      className={`pointer-events-auto absolute left-0 right-0 top-0 z-50 flex h-14 items-center justify-between border-b px-4 shadow-lg backdrop-blur-md transition-colors ${
        isDark ? "border-slate-800 text-white" : "border-slate-200 text-slate-900"
      }`}
      style={{
        backgroundColor: isDark ? "rgba(7, 17, 33, 0.95)" : "rgba(255, 255, 255, 0.95)",
      }}
    >
      {/* Left: Logo */}
      <div className="flex items-center gap-2.5">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-lg border"
          style={{ borderColor: themeColor, backgroundColor: `${themeColor}18` }}
        >
          <Shield className="h-4 w-4" style={{ color: themeColor }} />
        </span>
        <div>
          <span className="text-base font-extrabold tracking-tight">
            GIS <span style={{ color: themeColor }}>Playground</span>
          </span>
          <span
            className={`ml-2 hidden rounded px-1.5 py-0.5 text-[10px] font-bold sm:inline-block ${
              isDark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"
            }`}
          >
            TACTICAL WORKSPACE
          </span>
        </div>
      </div>

      {/* Right: Theme Colors + Dark/Light + Notifications + Profile + Clear */}
      <div className="flex items-center gap-2.5">
        {/* 1. Theme Color Picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "color" ? null : "color")}
            title="Theme Accent Color"
            className="flex h-8 w-8 items-center justify-center rounded-lg border transition"
            style={{
              borderColor: themeColor,
              backgroundColor: openMenu === "color" ? `${themeColor}22` : "transparent",
            }}
          >
            <Palette className="h-4 w-4" style={{ color: themeColor }} />
          </button>

          {openMenu === "color" && (
            <div
              className={`absolute right-0 top-11 z-50 rounded-xl border p-3 shadow-2xl ${dropdownCardClass}`}
              style={{ borderColor: `${themeColor}60` }}
            >
              <div className="mb-2 text-[10px] font-bold tracking-wider opacity-70">
                THEME COLOR
              </div>
              <div className="flex items-center gap-2">
                {THEME_COLORS.map((c) => (
                  <button
                    key={c.color}
                    type="button"
                    onClick={() => {
                      setThemeColor(c.color);
                      setOpenMenu(null);
                    }}
                    title={c.name}
                    className={`flex h-6 w-6 items-center justify-center rounded-full transition-all hover:scale-110 ${
                      themeColor === c.color ? "ring-2 ring-offset-2 ring-slate-400" : ""
                    }`}
                    style={{ backgroundColor: c.color }}
                  >
                    {themeColor === c.color && <Check className="h-3 w-3 text-white" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 2. Dark / Light Mode Toggle */}
        <button
          type="button"
          onClick={() => setTheme(isDark ? "light" : "dark")}
          title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
            isDark ? "hover:bg-slate-800" : "hover:bg-slate-100"
          }`}
          style={{ borderColor: `${themeColor}60` }}
        >
          {isDark ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-slate-700" />
          )}
        </button>

        {/* 3. Notification Bell + Dummy Notifications Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu(openMenu === "notifications" ? null : "notifications")
            }
            title="Notifications"
            className={`relative flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              isDark ? "hover:bg-slate-800" : "hover:bg-slate-100"
            }`}
            style={{ borderColor: `${themeColor}60` }}
          >
            <Bell className={`h-4 w-4 ${isDark ? "text-slate-200" : "text-slate-700"}`} />
            {notificationCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            )}
          </button>

          {openMenu === "notifications" && (
            <div
              className={`absolute right-0 top-11 z-50 w-72 rounded-xl border p-3 shadow-2xl ${dropdownCardClass}`}
              style={{ borderColor: `${themeColor}60` }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Notifications ({notifications.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    title="Mark all as read"
                    className="rounded p-1 opacity-75 hover:opacity-100"
                  >
                    <CheckCheck className="h-3.5 w-3.5" style={{ color: themeColor }} />
                  </button>
                  <button
                    type="button"
                    onClick={clearNotifications}
                    title="Clear all"
                    className="rounded p-1 text-red-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {notifications.length === 0 ? (
                <p className="py-4 text-center text-xs opacity-60">
                  No new notifications.
                </p>
              ) : (
                <div className="max-h-56 space-y-1.5 overflow-y-auto">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-lg border p-2 text-xs ${
                        isDark
                          ? "border-slate-800 bg-slate-900/70"
                          : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{n.title}</span>
                        <span className="text-[10px] opacity-60">{n.time}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] opacity-80">{n.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. Profile Button + Dummy Analyst Profile Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "profile" ? null : "profile")}
            title="Analyst Profile"
            className="flex h-8 w-8 items-center justify-center rounded-full border transition"
            style={{ borderColor: themeColor, backgroundColor: `${themeColor}22` }}
          >
            <User className="h-4 w-4" style={{ color: themeColor }} />
          </button>

          {openMenu === "profile" && (
            <div
              className={`absolute right-0 top-11 z-50 w-64 rounded-xl border p-3 shadow-2xl ${dropdownCardClass}`}
              style={{ borderColor: `${themeColor}60` }}
            >
              <div className="flex items-center gap-2.5 border-b border-slate-700/30 pb-2.5">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-full border"
                  style={{ borderColor: themeColor, backgroundColor: `${themeColor}22` }}
                >
                  <User className="h-4 w-4" style={{ color: themeColor }} />
                </div>
                <div>
                  <p className="text-xs font-bold">Cmdr. Arjun Verma</p>
                  <p className="text-[10px] opacity-70">Tactical GIS Analyst · India Ops</p>
                </div>
              </div>

              <div className="mt-2.5 space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="opacity-70">Workspace Mode:</span>
                  <strong>{sceneMode} Globe</strong>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">World Terrain:</span>
                  <strong>{terrainEnabled ? "Enabled" : "Flat Ellipsoid"}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Active Layers:</span>
                  <strong>{layers.length}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Appearance:</span>
                  <button
                    type="button"
                    onClick={() => setTheme(isDark ? "light" : "dark")}
                    className="font-bold underline"
                    style={{ color: themeColor }}
                  >
                    {isDark ? "Dark Mode" : "Light Mode"}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setOpenMenu(null);
                }}
                className="mt-3 w-full rounded-lg border border-red-400/50 bg-red-500/10 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-500/20"
              >
                Reset All Map Overlays
              </button>
            </div>
          )}
        </div>

        {/* 5. Clear All Button */}
        <button
          type="button"
          onClick={onClearAll}
          title="Clear All Map"
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold text-white transition hover:opacity-85"
          style={{ backgroundColor: themeColor }}
        >
          <X className="h-3.5 w-3.5" />
          Clear All
        </button>
      </div>
    </div>
  );
}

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
  const clearAllMap = useWorkspaceStore((s) => s.clearAllMap);
  const theme = useWorkspaceStore((s) => s.theme);
  const themeColor = useWorkspaceStore((s) => s.themeColor);

  const isDark = theme === "dark";

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#040b16] select-none">
      {/* Full-viewport Cesium Globe */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Top Header Bar */}
      <WorkspaceHeader onClearAll={clearAllMap} />

      {/* Global Top-Left 4 Controls */}
      <div className="absolute left-4 top-20 z-30">
        <TopLeftControls />
      </div>

      {/* Persistent Overlays: Small Map Inset, Optical Magnifier Lens, Perspective Auto-Rotate */}
      <WorkspaceOverlays />

      {/* Right Floating Workspace: Active Feature Card + TOOLS Dock */}
      <div className="pointer-events-none absolute right-4 top-20 z-30 flex items-start gap-3">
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
        <div
          className={`pointer-events-auto flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] shadow-lg backdrop-blur-md ${
            isDark ? "text-slate-200" : "text-slate-800"
          }`}
          style={{
            backgroundColor: isDark ? "rgba(8, 18, 34, 0.95)" : "rgba(255, 255, 255, 0.95)",
            borderColor: `${themeColor}60`,
          }}
        >
          <span className="font-mono font-bold" style={{ color: themeColor }}>
            {cameraCenter.lat.toFixed(4)}°, {cameraCenter.lon.toFixed(4)}°
          </span>
          <span className="opacity-40">|</span>
          <span className="max-w-md truncate">{statusText}</span>
          {activeInteraction && (
            <button
              type="button"
              onClick={() => setActiveInteraction(null)}
              className="ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-white hover:opacity-85"
              style={{ backgroundColor: themeColor }}
            >
              Stop Pick
            </button>
          )}
        </div>

        <div
          className={`pointer-events-auto flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] shadow-lg backdrop-blur-md ${
            isDark ? "text-slate-200" : "text-slate-800"
          }`}
          style={{
            backgroundColor: isDark ? "rgba(8, 18, 34, 0.95)" : "rgba(255, 255, 255, 0.95)",
            borderColor: `${themeColor}60`,
          }}
        >
          <span
            className="rounded px-1.5 py-0.5 font-bold"
            style={{ backgroundColor: `${themeColor}28`, color: themeColor }}
          >
            {sceneMode}
          </span>
          <button
            type="button"
            disabled={!ready || terrainLoading}
            onClick={toggleTerrain}
            className={`rounded px-2 py-0.5 font-semibold transition ${
              terrainEnabled
                ? "bg-emerald-500/20 text-emerald-500"
                : isDark
                ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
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
