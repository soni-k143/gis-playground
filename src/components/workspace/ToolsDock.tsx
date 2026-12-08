"use client";

import React from "react";
import {
  Layers,
  PencilRuler,
  Ruler,
  Eye,
  Box,
  Home,
  Video,
  Camera,
  Mountain,
  Sun,
  Map,
  Search,
  Undo2,
  Redo2,
  TrendingUp,
  Combine,
  Waves,
  Rocket,
  Crosshair,
  Radar,
  Radio,
  CircleDot,
  Disc,
  Shield,
  Route,
  Navigation,
  MapPin,
  LocateFixed,
  ChevronsDown,
  ChevronsUp,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
} from "lucide-react";
import {
  CATEGORIES,
  TOOLS,
  type CategoryId,
  type ToolId,
  type ToolMeta,
} from "@/src/lib/workspace/toolRegistry";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import { useWorkspace } from "./WorkspaceContext";

const CATEGORY_ICONS: Record<CategoryId, React.ReactNode> = {
  layers: <Layers className="h-4 w-4 text-amber-400" />,
  "map-tools": <Eye className="h-4 w-4 text-cyan-400" />,
  terrain: <Mountain className="h-4 w-4 text-emerald-400" />,
  visibility: <Radar className="h-4 w-4 text-cyan-300" />,
  tactical: <Shield className="h-4 w-4 text-rose-400" />,
  navigation: <Ruler className="h-4 w-4 text-purple-400" />,
};

const TOOL_ICONS: Record<ToolId, React.ReactNode> = {
  "layers-tree": <Layers className="h-5 w-5" />,
  "draw-selection": <PencilRuler className="h-5 w-5" />,
  "ruler-measurement": <Ruler className="h-5 w-5" />,

  "scene-mode": <Box className="h-5 w-5" />,
  "home-india": <Home className="h-5 w-5" />,
  "perspective-view": <Video className="h-5 w-5" />,
  "map-snapshot": <Camera className="h-5 w-5" />,
  exaggeration: <Mountain className="h-5 w-5" />,
  almanac: <Sun className="h-5 w-5" />,
  "small-map": <Map className="h-5 w-5" />,
  magnifier: <Search className="h-5 w-5" />,
  "prev-view": <Undo2 className="h-5 w-5" />,
  "next-view": <Redo2 className="h-5 w-5" />,

  "elevation-slope": <TrendingUp className="h-5 w-5" />,
  "cut-fill": <Combine className="h-5 w-5" />,
  contour: <Waves className="h-5 w-5" />,
  ballistic: <Rocket className="h-5 w-5" />,

  "p2p-los": <Crosshair className="h-5 w-5" />,
  viewshed: <Eye className="h-5 w-5" />,
  "range-ring": <Disc className="h-5 w-5" />,
  "radar-coverage": <Radar className="h-5 w-5" />,
  "radio-coverage": <Radio className="h-5 w-5" />,

  "military-symbols": <Shield className="h-5 w-5" />,

  "shortest-path": <Route className="h-5 w-5" />,
  routing: <Navigation className="h-5 w-5" />,
  "place-search": <MapPin className="h-5 w-5" />,
  "point-location": <LocateFixed className="h-5 w-5" />,
};

export default function ToolsDock() {
  const { ready, goHomeIndia, toggle2D3D, prevView, nextView } = useWorkspace();

  const dockCollapsed = useWorkspaceStore((s) => s.dockCollapsed);
  const setDockCollapsed = useWorkspaceStore((s) => s.setDockCollapsed);
  const searchOpen = useWorkspaceStore((s) => s.searchOpen);
  const toggleSearchOpen = useWorkspaceStore((s) => s.toggleSearchOpen);
  const searchQuery = useWorkspaceStore((s) => s.searchQuery);
  const setSearchQuery = useWorkspaceStore((s) => s.setSearchQuery);
  const expandedCategories = useWorkspaceStore((s) => s.expandedCategories);
  const toggleCategory = useWorkspaceStore((s) => s.toggleCategory);
  const setAllCategoriesExpanded = useWorkspaceStore((s) => s.setAllCategoriesExpanded);
  const openPanelId = useWorkspaceStore((s) => s.openPanelId);
  const setOpenPanelId = useWorkspaceStore((s) => s.setOpenPanelId);
  const sceneMode = useWorkspaceStore((s) => s.sceneMode);
  const viewHistoryIndex = useWorkspaceStore((s) => s.viewHistoryIndex);
  const viewHistory = useWorkspaceStore((s) => s.viewHistory);
  const smallMapOpen = useWorkspaceStore((s) => s.smallMapOpen);
  const magnifierActive = useWorkspaceStore((s) => s.magnifierActive);
  const exaggeration = useWorkspaceStore((s) => s.exaggeration);
  const activeInteraction = useWorkspaceStore((s) => s.activeInteraction);

  const allExpanded = Object.values(expandedCategories).every(Boolean);
  const query = searchQuery.trim().toLowerCase();

  const handleToolClick = (tool: ToolMeta) => {
    if (!ready) return;
    if (tool.requires3D && sceneMode === "2D") return;

    if (tool.id === "scene-mode") {
      toggle2D3D();
      return;
    }
    if (tool.id === "home-india") {
      goHomeIndia();
      return;
    }
    if (tool.id === "prev-view") {
      prevView();
      return;
    }
    if (tool.id === "next-view") {
      nextView();
      return;
    }

    setOpenPanelId(openPanelId === tool.id ? null : tool.id);
  };

  if (dockCollapsed) {
    return (
      <button
        type="button"
        onClick={() => setDockCollapsed(false)}
        title="Expand TOOLS panel"
        className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-[#071121]/95 px-3 py-2 text-xs font-bold tracking-wider text-white shadow-2xl backdrop-blur-md transition hover:border-cyan-400"
      >
        <ChevronLeft className="h-4 w-4 text-cyan-400" />
        TOOLS
      </button>
    );
  }

  return (
    <aside className="pointer-events-auto flex max-h-[calc(100vh-2rem)] w-[215px] flex-col overflow-hidden rounded-2xl border border-cyan-500/35 bg-[#071121]/95 text-slate-100 shadow-2xl backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800/90 px-3 py-2.5">
        <span className="text-sm font-extrabold tracking-wider text-white">
          TOOLS
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAllCategoriesExpanded(!allExpanded)}
            title={allExpanded ? "Collapse all categories" : "Expand all categories"}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/80 text-slate-300 transition hover:border-cyan-400/60 hover:text-white"
          >
            {allExpanded ? (
              <ChevronsUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronsDown className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleSearchOpen}
            title="Search tools by code or name"
            className={`flex h-7 w-7 items-center justify-center rounded-md border transition ${
              searchOpen
                ? "border-cyan-400 bg-cyan-500/15 text-cyan-300"
                : "border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-cyan-400/60"
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setDockCollapsed(true)}
            title="Collapse dock"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/80 text-slate-300 transition hover:border-cyan-400/60 hover:text-white"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Search bar */}
      {searchOpen && (
        <div className="border-b border-slate-800/90 px-2.5 py-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search code/name..."
            className="w-full rounded-lg border border-slate-700 bg-[#0b182e] px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400 outline-none focus:border-cyan-400"
          />
        </div>
      )}

      {/* Categories */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-2">
        {CATEGORIES.map((cat) => {
          const catTools = TOOLS.filter((t) => {
            if (t.category !== cat.id) return false;
            if (!query) return true;
            return (
              t.name.toLowerCase().includes(query) ||
              t.code.toLowerCase().includes(query) ||
              t.shortLabel.toLowerCase().includes(query)
            );
          });

          if (query && catTools.length === 0) return null;

          const isExpanded = query ? true : expandedCategories[cat.id];

          return (
            <div key={cat.id} className="rounded-xl border border-slate-800/60 bg-[#0a1628]/70">
              <button
                type="button"
                onClick={() => toggleCategory(cat.id)}
                className="flex w-full items-center justify-between gap-1.5 px-2.5 py-2 text-left transition hover:bg-slate-800/40"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  {CATEGORY_ICONS[cat.id]}
                  <span className="truncate text-[10px] font-bold tracking-wider text-slate-100">
                    {cat.label}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                    {catTools.length}
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </div>
              </button>

              {isExpanded && (
                <div className="grid grid-cols-3 gap-2 px-2.5 pb-2.5 pt-1">
                  {catTools.map((tool) => {
                    const disabled3D = Boolean(tool.requires3D && sceneMode === "2D");
                    const disabledHistory =
                      (tool.id === "prev-view" && viewHistoryIndex <= 0) ||
                      (tool.id === "next-view" && viewHistoryIndex >= viewHistory.length - 1);
                    const disabled = !ready || disabled3D || disabledHistory;

                    const isOpen = openPanelId === tool.id;
                    const isEffectActive =
                      (tool.id === "small-map" && smallMapOpen) ||
                      (tool.id === "magnifier" && magnifierActive) ||
                      (tool.id === "exaggeration" && exaggeration !== 1) ||
                      activeInteraction?.toolId === tool.id;

                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => handleToolClick(tool)}
                        disabled={disabled}
                        title={`${tool.code} · ${tool.name}${
                          disabled3D ? " (3D Mode Only)" : ""
                        }`}
                        className={`relative flex h-12 flex-col items-center justify-center rounded-xl border transition ${
                          disabled
                            ? "cursor-not-allowed border-slate-800 bg-slate-900/50 text-slate-600"
                            : isOpen
                            ? "border-cyan-300 bg-[#0284c7] text-white ring-2 ring-cyan-300/60 shadow-lg"
                            : isEffectActive
                            ? "border-emerald-400 bg-[#0369a1] text-white"
                            : "border-[#0ea5e9]/40 bg-[#0277bd] text-white hover:border-cyan-300 hover:bg-[#0288d1]"
                        }`}
                      >
                        {TOOL_ICONS[tool.id] ?? <CircleDot className="h-5 w-5" />}
                        {tool.id === "scene-mode" && (
                          <span className="absolute -bottom-1 right-0.5 rounded bg-slate-950 px-1 text-[9px] font-bold text-cyan-300 ring-1 ring-cyan-400/50">
                            {sceneMode}
                          </span>
                        )}
                        {tool.requires3D && sceneMode === "2D" && (
                          <span className="absolute -top-1 right-0.5 rounded bg-slate-950 px-1 text-[8px] font-bold text-slate-400">
                            3D
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
