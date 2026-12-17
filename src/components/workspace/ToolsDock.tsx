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
  const theme = useWorkspaceStore((s) => s.theme);
  const themeColor = useWorkspaceStore((s) => s.themeColor);

  const isDark = theme === "dark";

  const CATEGORY_ICONS: Record<CategoryId, React.ReactNode> = {
    layers: <Layers className="h-4 w-4" style={{ color: themeColor }} />,
    "map-tools": <Eye className="h-4 w-4" style={{ color: themeColor }} />,
    terrain: <Mountain className="h-4 w-4" style={{ color: themeColor }} />,
    visibility: <Radar className="h-4 w-4" style={{ color: themeColor }} />,
    tactical: <Shield className="h-4 w-4" style={{ color: themeColor }} />,
    navigation: <Ruler className="h-4 w-4" style={{ color: themeColor }} />,
  };

  const renderToolIcon = (id: ToolId, active: boolean, disabled: boolean) => {
    const colorStyle = disabled
      ? undefined
      : active
      ? { color: themeColor }
      : { color: isDark ? "#e2e8f0" : "#1e293b" };

    const props = { className: "h-5 w-5", style: colorStyle };

    switch (id) {
      case "layers-tree": return <Layers {...props} />;
      case "draw-selection": return <PencilRuler {...props} />;
      case "ruler-measurement": return <Ruler {...props} />;
      case "scene-mode": return <Box {...props} />;
      case "home-india": return <Home {...props} />;
      case "perspective-view": return <Video {...props} />;
      case "map-snapshot": return <Camera {...props} />;
      case "exaggeration": return <Mountain {...props} />;
      case "almanac": return <Sun {...props} />;
      case "small-map": return <Map {...props} />;
      case "magnifier": return <Search {...props} />;
      case "prev-view": return <Undo2 {...props} />;
      case "next-view": return <Redo2 {...props} />;
      case "elevation-slope": return <TrendingUp {...props} />;
      case "cut-fill": return <Combine {...props} />;
      case "contour": return <Waves {...props} />;
      case "ballistic": return <Rocket {...props} />;
      case "p2p-los": return <Crosshair {...props} />;
      case "viewshed": return <Eye {...props} />;
      case "range-ring": return <Disc {...props} />;
      case "radar-coverage": return <Radar {...props} />;
      case "radio-coverage": return <Radio {...props} />;
      case "military-symbols": return <Shield {...props} />;
      case "shortest-path": return <Route {...props} />;
      case "routing": return <Navigation {...props} />;
      case "place-search": return <MapPin {...props} />;
      case "point-location": return <LocateFixed {...props} />;
      default: return <CircleDot {...props} />;
    }
  };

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
        className="pointer-events-auto flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold tracking-wider shadow-2xl backdrop-blur-md transition"
        style={{
          backgroundColor: isDark ? "rgba(10, 22, 40, 0.95)" : "rgba(255, 255, 255, 0.95)",
          borderColor: `${themeColor}70`,
          color: themeColor,
        }}
      >
        <ChevronLeft className="h-4 w-4" />
        TOOLS
      </button>
    );
  }

  return (
    <aside
      className={`pointer-events-auto flex max-h-[calc(100vh-6rem)] w-[215px] flex-col overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-md ${
        isDark ? "text-slate-100" : "text-slate-900"
      }`}
      style={{
        backgroundColor: isDark ? "rgba(10, 22, 40, 0.95)" : "rgba(255, 255, 255, 0.95)",
        borderColor: `${themeColor}60`,
      }}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between border-b px-3 py-2.5 ${
          isDark ? "border-slate-800" : "border-slate-200"
        }`}
      >
        <span className="text-sm font-extrabold tracking-wider">TOOLS</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAllCategoriesExpanded(!allExpanded)}
            title={allExpanded ? "Collapse all categories" : "Expand all categories"}
            className="flex h-7 w-7 items-center justify-center rounded-md border transition"
            style={{ borderColor: `${themeColor}50`, color: themeColor }}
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
            className="flex h-7 w-7 items-center justify-center rounded-md border transition"
            style={{
              borderColor: searchOpen ? themeColor : `${themeColor}50`,
              backgroundColor: searchOpen ? `${themeColor}22` : "transparent",
              color: searchOpen ? themeColor : isDark ? "#e2e8f0" : "#334155",
            }}
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setDockCollapsed(true)}
            title="Collapse dock"
            className="flex h-7 w-7 items-center justify-center rounded-md border transition"
            style={{ borderColor: `${themeColor}50`, color: themeColor }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Search bar */}
      {searchOpen && (
        <div
          className={`border-b px-2.5 py-2 ${
            isDark ? "border-slate-800" : "border-slate-200"
          }`}
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search code/name..."
            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${
              isDark
                ? "bg-[#0b182e] text-white placeholder-slate-400"
                : "bg-slate-50 text-slate-900 placeholder-slate-400"
            }`}
            style={{ borderColor: `${themeColor}60` }}
          />
        </div>
      )}

      {/* Categories */}
      <div className="flex-1 space-y-2 overflow-y-auto px-2 py-2">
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
            <div
              key={cat.id}
              className={`rounded-xl border ${
                isDark
                  ? "border-slate-800/80 bg-[#0b182e]/75"
                  : "border-slate-200 bg-slate-50/90"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleCategory(cat.id)}
                className={`flex w-full items-center justify-between gap-1.5 px-2.5 py-2 text-left transition ${
                  isDark ? "hover:bg-slate-800/50" : "hover:bg-slate-100"
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  {CATEGORY_ICONS[cat.id]}
                  <span className="truncate text-[10px] font-bold tracking-wider">
                    {cat.label}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: `${themeColor}24`,
                      color: isDark ? "#f8fafc" : "#0f172a",
                    }}
                  >
                    {catTools.length}
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" style={{ color: themeColor }} />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" style={{ color: themeColor }} />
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
                    const highlighted = !disabled && (isOpen || isEffectActive);

                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => handleToolClick(tool)}
                        disabled={disabled}
                        title={`${tool.code} · ${tool.name}${
                          disabled3D ? " (3D Mode Only)" : ""
                        }`}
                        className={`relative flex h-12 flex-col items-center justify-center rounded-xl transition ${
                          disabled
                            ? isDark
                              ? "cursor-not-allowed border border-slate-800 bg-slate-900/50 text-slate-600"
                              : "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400"
                            : isDark
                            ? "bg-slate-800/90 hover:bg-slate-700/90"
                            : "bg-white hover:bg-slate-100 shadow-xs"
                        }`}
                        style={
                          highlighted
                            ? {
                                borderWidth: "2px",
                                borderStyle: "solid",
                                borderColor: themeColor,
                                boxShadow: `0 0 0 2px ${themeColor}33`,
                              }
                            : disabled
                            ? undefined
                            : {
                                borderWidth: "1px",
                                borderStyle: "solid",
                                borderColor: isDark ? "rgba(71, 85, 105, 0.55)" : "#e2e8f0",
                              }
                        }
                      >
                        {renderToolIcon(tool.id, highlighted, disabled)}
                        {tool.id === "scene-mode" && (
                          <span
                            className="absolute -bottom-1 right-0.5 rounded bg-slate-950 px-1 text-[9px] font-bold"
                            style={{
                              color: themeColor,
                              border: `1px solid ${themeColor}80`,
                            }}
                          >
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
