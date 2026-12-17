import { create } from "zustand";
import type { CategoryId, ToolId } from "@/src/lib/workspace/toolRegistry";
import type { CameraExtent } from "@/src/lib/workspace/cesiumHelpers";
import type { LengthUnit, AreaUnit } from "@/src/lib/workspace/unitConversions";
import type { SymbolAffiliation, SymbolUnitType } from "@/src/lib/workspace/militarySymbols";

export interface LayerGroup {
  id: string;
  name: string;
  expanded: boolean;
}

export interface WorkspaceLayer {
  id: string;
  groupId: string;
  name: string;
  kind: "basemap" | "grid" | "draw" | "measurement" | "analysis" | "tactical" | "geojson" | "navigation";
  visible: boolean;
  opacity: number;
  entityIds: string[];
  dataSourceId?: string;
  bbox?: [number, number, number, number];
}

export interface SavedMilitarySymbol {
  id: string;
  name: string;
  affiliation: SymbolAffiliation;
  unitType: SymbolUnitType;
  lon: number;
  lat: number;
  notes?: string;
}

export interface WorkspaceNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
}

export interface SavedMilitaryOverlay {
  id: string;
  name: string;
  createdAt: string;
  symbols: SavedMilitarySymbol[];
}

export type InteractionHandler = {
  toolId: ToolId;
  hint: string;
  onLeftClick?: (pt: { lon: number; lat: number; height: number }) => void;
  onMouseMove?: (pt: { lon: number; lat: number; height: number }) => void;
  onDoubleClick?: (pt: { lon: number; lat: number; height: number }) => void;
  onRightClick?: () => void;
};

interface WorkspaceState {
  // Dock & Panel UI
  dockCollapsed: boolean;
  searchOpen: boolean;
  searchQuery: string;
  expandedCategories: Record<CategoryId, boolean>;
  openPanelId: ToolId | null;
  mountedPanels: ToolId[];

  // Global Map State
  sceneMode: "3D" | "2D";
  terrainEnabled: boolean;
  terrainLoading: boolean;
  exaggeration: number;
  gridVisible: boolean;
  cameraHeadingDeg: number;
  cameraPitchDeg: number;
  cameraCenter: { lon: number; lat: number; height: number };
  viewportBBox: [number, number, number, number];

  // UI Theme State
  theme: "light" | "dark";
  themeColor: string;
  notificationCount: number;
  notifications: WorkspaceNotification[];

  // Camera View History (last 5 extents)
  viewHistory: CameraExtent[];
  viewHistoryIndex: number;
  isNavigatingHistory: boolean;

  // Active Interactive Map Handler (independent of card open/close)
  activeInteraction: InteractionHandler | null;
  statusText: string;

  // Layer Tree
  layerGroups: LayerGroup[];
  layers: WorkspaceLayer[];

  // Shared Widget Overlays
  smallMapOpen: boolean;
  magnifierActive: boolean;
  magnifierZoom: number;
  magnifierRadius: number;
  magnifierShape: "circle" | "square";
  almanacLighting: boolean;
  perspectiveLocked: boolean;
  perspectivePlaying: boolean;
  perspectivePivot: { lon: number; lat: number; rangeM: number } | null;

  // Shared Unit Preferences
  lengthUnit: LengthUnit;
  areaUnit: AreaUnit;

  // Per-feature reset tokens (incremented when that feature's Reset or global Clear All fires)
  resetTokens: Record<string, number>;
  clearAllEpoch: number;

  // Actions
  setDockCollapsed: (v: boolean) => void;
  toggleSearchOpen: () => void;
  setSearchQuery: (q: string) => void;
  toggleCategory: (cat: CategoryId) => void;
  setAllCategoriesExpanded: (expanded: boolean) => void;
  setOpenPanelId: (id: ToolId | null) => void;

  setSceneMode: (mode: "3D" | "2D") => void;
  setTerrainState: (enabled: boolean, loading: boolean) => void;
  setExaggeration: (val: number) => void;
  setGridVisible: (v: boolean) => void;
  setCameraTelemetry: (t: {
    headingDeg: number;
    pitchDeg: number;
    center: { lon: number; lat: number; height: number };
    bbox: [number, number, number, number];
  }) => void;
  setTheme: (theme: "light" | "dark") => void;
  setThemeColor: (color: string) => void;
  setNotificationCount: (count: number) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;

  pushViewExtent: (extent: CameraExtent) => void;
  stepPrevView: () => CameraExtent | null;
  stepNextView: () => CameraExtent | null;
  setIsNavigatingHistory: (v: boolean) => void;

  setActiveInteraction: (handler: InteractionHandler | null) => void;
  setStatusText: (text: string) => void;

  // Layer Tree Actions
  toggleGroupExpanded: (groupId: string) => void;
  addLayer: (layer: WorkspaceLayer) => void;
  removeLayer: (layerId: string) => void;
  toggleLayerVisible: (layerId: string) => void;
  toggleGroupVisible: (groupId: string) => void;
  setLayerOpacity: (layerId: string, opacity: number) => void;
  reorderOrMoveLayer: (sourceLayerId: string, targetLayerId: string, targetGroupId?: string) => void;
  clearUserLayers: () => void;

  // Overlay Controls
  setSmallMapOpen: (v: boolean) => void;
  setMagnifierConfig: (patch: Partial<{ active: boolean; zoom: number; radius: number; shape: "circle" | "square" }>) => void;
  setAlmanacLighting: (v: boolean) => void;
  setPerspectiveState: (patch: Partial<{ locked: boolean; playing: boolean; pivot: { lon: number; lat: number; rangeM: number } | null }>) => void;

  setLengthUnit: (u: LengthUnit) => void;
  setAreaUnit: (u: AreaUnit) => void;

  triggerFeatureReset: (key: string) => void;
  triggerClearAll: () => void;
  clearAllMap: () => void;
}

const DEFAULT_GROUPS: LayerGroup[] = [
  { id: "basemaps", name: "BASEMAPS", expanded: true },
  { id: "grid", name: "GRID", expanded: true },
  { id: "drawings", name: "DRAWINGS & SHAPES", expanded: true },
  { id: "measurements", name: "MEASUREMENTS", expanded: true },
  { id: "analysis", name: "TERRAIN & VISIBILITY", expanded: true },
  { id: "tactical", name: "TACTICAL OVERLAYS", expanded: true },
  { id: "navigation", name: "NAVIGATION", expanded: true },
];

const DEFAULT_LAYERS: WorkspaceLayer[] = [
  {
    id: "base-imagery",
    groupId: "basemaps",
    name: "Cesium World Satellite Imagery",
    kind: "basemap",
    visible: true,
    opacity: 1,
    entityIds: [],
  },
  {
    id: "latlon-grid",
    groupId: "grid",
    name: "Latitude / Longitude Graticule",
    kind: "grid",
    visible: true,
    opacity: 0.55,
    entityIds: [],
  },
];

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  dockCollapsed: false,
  searchOpen: false,
  searchQuery: "",
  expandedCategories: {
    layers: true,
    "map-tools": true,
    terrain: true,
    visibility: true,
    tactical: true,
    navigation: true,
  },
  openPanelId: null,
  mountedPanels: [],

  sceneMode: "3D",
  terrainEnabled: false,
  terrainLoading: false,
  exaggeration: 1,
  gridVisible: true,
  cameraHeadingDeg: 0,
  cameraPitchDeg: -90,
  cameraCenter: { lon: 78.9629, lat: 20.5937, height: 3500000 },
  viewportBBox: [68.1, 6.5, 97.4, 35.7],

  // UI Theme defaults
  theme: "dark",
  themeColor: "#00c4a1",
  notificationCount: 3,
  notifications: [
    {
      id: "notif-1",
      title: "Tactical GIS Workspace Ready",
      detail: "3D Globe & 2D mode switching initialized.",
      time: "Just now",
      read: false,
    },
    {
      id: "notif-2",
      title: "Elevation & Ballistics (3D)",
      detail: "K-factor refraction set to 1.3333 for LOS & Terrain profiles.",
      time: "2m ago",
      read: false,
    },
    {
      id: "notif-3",
      title: "Layer & Overlay Persistence",
      detail: "Closing tool cards keeps overlays active until Reset.",
      time: "5m ago",
      read: false,
    },
  ],

  viewHistory: [],
  viewHistoryIndex: -1,
  isNavigatingHistory: false,

  activeInteraction: null,
  statusText: "Ready — Select any tool from the right panel",

  layerGroups: DEFAULT_GROUPS,
  layers: DEFAULT_LAYERS,

  smallMapOpen: false,
  magnifierActive: false,
  magnifierZoom: 2.0,
  magnifierRadius: 90,
  magnifierShape: "circle",
  almanacLighting: false,
  perspectiveLocked: false,
  perspectivePlaying: false,
  perspectivePivot: null,

  lengthUnit: "km",
  areaUnit: "km2",

  resetTokens: {},
  clearAllEpoch: 0,

  setDockCollapsed: (v) => set({ dockCollapsed: v }),
  toggleSearchOpen: () =>
    set((s) => ({
      searchOpen: !s.searchOpen,
      searchQuery: s.searchOpen ? "" : s.searchQuery,
    })),
  setSearchQuery: (q) => set({ searchQuery: q }),
  toggleCategory: (cat) =>
    set((s) => ({
      expandedCategories: {
        ...s.expandedCategories,
        [cat]: !s.expandedCategories[cat],
      },
    })),
  setAllCategoriesExpanded: (expanded) =>
    set({
      expandedCategories: {
        layers: expanded,
        "map-tools": expanded,
        terrain: expanded,
        visibility: expanded,
        tactical: expanded,
        navigation: expanded,
      },
    }),
  setOpenPanelId: (id) =>
    set((s) => ({
      openPanelId: id,
      mountedPanels:
        id && !s.mountedPanels.includes(id) ? [...s.mountedPanels, id] : s.mountedPanels,
    })),

  setSceneMode: (mode) => set({ sceneMode: mode }),
  setTerrainState: (enabled, loading) =>
    set({ terrainEnabled: enabled, terrainLoading: loading }),
  setExaggeration: (val) => set({ exaggeration: val }),
  setGridVisible: (v) =>
    set((s) => ({
      gridVisible: v,
      layers: s.layers.map((l) => (l.id === "latlon-grid" ? { ...l, visible: v } : l)),
    })),
  setCameraTelemetry: ({ headingDeg, pitchDeg, center, bbox }) =>
    set({
      cameraHeadingDeg: headingDeg,
      cameraPitchDeg: pitchDeg,
      cameraCenter: center,
      viewportBBox: bbox,
    }),
  setTheme: (theme) => set({ theme }),
  setThemeColor: (color) => set({ themeColor: color }),
  setNotificationCount: (count) => set({ notificationCount: count }),
  markAllNotificationsRead: () =>
    set((s) => ({
      notificationCount: 0,
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    })),
  clearNotifications: () => set({ notificationCount: 0, notifications: [] }),
  clearAllMap: () => get().triggerClearAll(),

  pushViewExtent: (extent) =>
    set((s) => {
      if (s.isNavigatingHistory) return s;
      const sliced = s.viewHistory.slice(0, s.viewHistoryIndex + 1);
      const last = sliced[sliced.length - 1];
      if (
        last &&
        Math.abs(last.lon - extent.lon) < 0.0005 &&
        Math.abs(last.lat - extent.lat) < 0.0005 &&
        Math.abs(last.height - extent.height) < 50
      ) {
        return s;
      }
      const next = [...sliced, extent].slice(-5);
      return { viewHistory: next, viewHistoryIndex: next.length - 1 };
    }),

  stepPrevView: () => {
    const s = get();
    if (s.viewHistoryIndex <= 0) return null;
    const nextIdx = s.viewHistoryIndex - 1;
    set({ viewHistoryIndex: nextIdx, isNavigatingHistory: true });
    return s.viewHistory[nextIdx] ?? null;
  },

  stepNextView: () => {
    const s = get();
    if (s.viewHistoryIndex >= s.viewHistory.length - 1) return null;
    const nextIdx = s.viewHistoryIndex + 1;
    set({ viewHistoryIndex: nextIdx, isNavigatingHistory: true });
    return s.viewHistory[nextIdx] ?? null;
  },

  setIsNavigatingHistory: (v) => set({ isNavigatingHistory: v }),

  setActiveInteraction: (handler) =>
    set({
      activeInteraction: handler,
      statusText: handler ? handler.hint : "Ready",
    }),

  setStatusText: (text) => set({ statusText: text }),

  toggleGroupExpanded: (groupId) =>
    set((s) => ({
      layerGroups: s.layerGroups.map((g) =>
        g.id === groupId ? { ...g, expanded: !g.expanded } : g
      ),
    })),

  addLayer: (layer) =>
    set((s) => {
      const exists = s.layers.some((l) => l.id === layer.id);
      if (exists) {
        return {
          layers: s.layers.map((l) => (l.id === layer.id ? layer : l)),
        };
      }
      return { layers: [layer, ...s.layers] };
    }),

  removeLayer: (layerId) =>
    set((s) => ({
      layers: s.layers.filter((l) => l.id !== layerId),
    })),

  toggleLayerVisible: (layerId) =>
    set((s) => {
      const target = s.layers.find((l) => l.id === layerId);
      const nextVis = target ? !target.visible : true;
      return {
        gridVisible: layerId === "latlon-grid" ? nextVis : s.gridVisible,
        layers: s.layers.map((l) => (l.id === layerId ? { ...l, visible: nextVis } : l)),
      };
    }),

  toggleGroupVisible: (groupId) =>
    set((s) => {
      const groupLayers = s.layers.filter((l) => l.groupId === groupId);
      const anyVisible = groupLayers.some((l) => l.visible);
      const nextVis = !anyVisible;
      return {
        gridVisible: groupId === "grid" ? nextVis : s.gridVisible,
        layers: s.layers.map((l) =>
          l.groupId === groupId ? { ...l, visible: nextVis } : l
        ),
      };
    }),

  setLayerOpacity: (layerId, opacity) =>
    set((s) => ({
      layers: s.layers.map((l) => (l.id === layerId ? { ...l, opacity } : l)),
    })),

  reorderOrMoveLayer: (sourceLayerId, targetLayerId, targetGroupId) =>
    set((s) => {
      const srcIdx = s.layers.findIndex((l) => l.id === sourceLayerId);
      if (srcIdx === -1) return s;
      const src = { ...s.layers[srcIdx] };
      const remaining = s.layers.filter((l) => l.id !== sourceLayerId);

      if (targetLayerId) {
        const tgtIdx = remaining.findIndex((l) => l.id === targetLayerId);
        if (tgtIdx !== -1) {
          src.groupId = remaining[tgtIdx].groupId;
          remaining.splice(tgtIdx, 0, src);
          return { layers: remaining };
        }
      }
      if (targetGroupId) {
        src.groupId = targetGroupId;
        remaining.unshift(src);
      }
      return { layers: remaining };
    }),

  clearUserLayers: () =>
    set((s) => ({
      layers: s.layers.filter((l) => l.kind === "basemap" || l.kind === "grid"),
    })),

  setSmallMapOpen: (v) => set({ smallMapOpen: v }),

  setMagnifierConfig: (patch) =>
    set((s) => ({
      magnifierActive: patch.active ?? s.magnifierActive,
      magnifierZoom: patch.zoom ?? s.magnifierZoom,
      magnifierRadius: patch.radius ?? s.magnifierRadius,
      magnifierShape: patch.shape ?? s.magnifierShape,
    })),

  setAlmanacLighting: (v) => set({ almanacLighting: v }),
  setPerspectiveState: (patch) =>
    set((s) => ({
      perspectiveLocked: patch.locked ?? s.perspectiveLocked,
      perspectivePlaying: patch.playing ?? s.perspectivePlaying,
      perspectivePivot:
        patch.pivot !== undefined ? patch.pivot : s.perspectivePivot,
    })),

  setLengthUnit: (u) => set({ lengthUnit: u }),
  setAreaUnit: (u) => set({ areaUnit: u }),

  triggerFeatureReset: (key) =>
    set((s) => ({
      resetTokens: {
        ...s.resetTokens,
        [key]: (s.resetTokens[key] ?? 0) + 1,
      },
    })),

  triggerClearAll: () =>
    set((s) => ({
      activeInteraction: null,
      exaggeration: 1,
      smallMapOpen: false,
      magnifierActive: false,
      almanacLighting: false,
      perspectiveLocked: false,
      perspectivePlaying: false,
      perspectivePivot: null,
      clearAllEpoch: s.clearAllEpoch + 1,
      mountedPanels: s.openPanelId ? [s.openPanelId] : [],
      layers: s.layers.filter((l) => l.kind === "basemap" || l.kind === "grid"),
      statusText: "Cleared all active overlays and measurements.",
    })),
}));
