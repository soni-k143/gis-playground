export type CategoryId =
  | "layers"
  | "map-tools"
  | "terrain"
  | "visibility"
  | "tactical"
  | "navigation";

export type ToolId =
  // LAYERS
  | "layers-tree"
  | "draw-selection"
  | "ruler-measurement"
  // MAP TOOLS
  | "scene-mode"
  | "home-india"
  | "perspective-view"
  | "map-snapshot"
  | "exaggeration"
  | "almanac"
  | "small-map"
  | "magnifier"
  | "prev-view"
  | "next-view"
  // TERRAIN
  | "elevation-slope"
  | "cut-fill"
  | "contour"
  | "ballistic"
  // VISIBILITY
  | "p2p-los"
  | "viewshed"
  | "range-ring"
  | "radar-coverage"
  | "radio-coverage"
  // TACTICAL OPERATIONAL
  | "military-symbols"
  // NAVIGATION
  | "shortest-path"
  | "routing"
  | "place-search"
  | "point-location";

export type ToolKind = "panel" | "action" | "toggle";

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  accentColor: string;
}

export interface ToolMeta {
  id: ToolId;
  code: string;
  name: string;
  shortLabel: string;
  category: CategoryId;
  kind: ToolKind;
  requires3D?: boolean;
  description: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: "layers", label: "LAYERS", accentColor: "#f59e0b" },
  { id: "map-tools", label: "MAP TOOLS", accentColor: "#06b6d4" },
  { id: "terrain", label: "TERRAIN", accentColor: "#10b981" },
  { id: "visibility", label: "VISIBILITY", accentColor: "#22d3ee" },
  { id: "tactical", label: "TACTICAL OPERATIONAL", accentColor: "#ef4444" },
  { id: "navigation", label: "NAVIGATION", accentColor: "#a855f7" },
];

export const TOOLS: ToolMeta[] = [
  // ── LAYERS ────────────────────────────────────────────────────────────────
  {
    id: "layers-tree",
    code: "LAY-01",
    name: "Layers Tree",
    shortLabel: "Layers",
    category: "layers",
    kind: "panel",
    description: "Search, reorder, group, toggle visibility, zoom, and manage map layers.",
  },
  {
    id: "draw-selection",
    code: "LAY-02",
    name: "Draw & Selection",
    shortLabel: "Draw",
    category: "layers",
    kind: "panel",
    description: "Draw 2D/3D shapes, select entities, inspect and edit properties.",
  },
  {
    id: "ruler-measurement",
    code: "LAY-03",
    name: "Ruler Measurement",
    shortLabel: "Ruler",
    category: "layers",
    kind: "panel",
    description: "Measure distance, area in km², perimeter, and convert units.",
  },

  // ── MAP TOOLS ─────────────────────────────────────────────────────────────
  {
    id: "scene-mode",
    code: "MAP-01",
    name: "2D / 3D Mode",
    shortLabel: "2D / 3D",
    category: "map-tools",
    kind: "toggle",
    description: "Switch between 2D flat map and 3D globe.",
  },
  {
    id: "home-india",
    code: "MAP-02",
    name: "Home (India Extent)",
    shortLabel: "Home",
    category: "map-tools",
    kind: "action",
    description: "Fly camera to the India geographic extent.",
  },
  {
    id: "perspective-view",
    code: "MAP-03",
    name: "Perspective View",
    shortLabel: "Perspective",
    category: "map-tools",
    kind: "panel",
    requires3D: true,
    description: "Lock camera pivot, pitch/yaw controls, live angles, and auto-rotate.",
  },
  {
    id: "map-snapshot",
    code: "MAP-04",
    name: "Map Snapshot",
    shortLabel: "Snapshot",
    category: "map-tools",
    kind: "panel",
    description: "Capture full viewport or polygon region as PNG.",
  },
  {
    id: "exaggeration",
    code: "MAP-05",
    name: "Terrain Exaggeration",
    shortLabel: "Exaggerate",
    category: "map-tools",
    kind: "panel",
    requires3D: true,
    description: "Scale vertical terrain exaggeration with slider and numeric input.",
  },
  {
    id: "almanac",
    code: "MAP-06",
    name: "Almanac",
    shortLabel: "Almanac",
    category: "map-tools",
    kind: "panel",
    description: "Solar/lunar azimuth, elevation, sunrise/sunset, twilight, and globe lighting.",
  },
  {
    id: "small-map",
    code: "MAP-07",
    name: "Small Map (Inset View)",
    shortLabel: "Small Map",
    category: "map-tools",
    kind: "panel",
    description: "Regional overview inset map showing current viewport extent.",
  },
  {
    id: "magnifier",
    code: "MAP-08",
    name: "Magnifier",
    shortLabel: "Magnifier",
    category: "map-tools",
    kind: "panel",
    description: "Interactive cursor lens (1.5x–5x, circle/square, adjustable radius).",
  },
  {
    id: "prev-view",
    code: "MAP-09",
    name: "Prev View Navigation",
    shortLabel: "Prev View",
    category: "map-tools",
    kind: "action",
    description: "Step backward through the last 5 saved camera extents.",
  },
  {
    id: "next-view",
    code: "MAP-10",
    name: "Next View Navigation",
    shortLabel: "Next View",
    category: "map-tools",
    kind: "action",
    description: "Step forward through the last 5 saved camera extents.",
  },

  // ── TERRAIN (3D Only) ─────────────────────────────────────────────────────
  {
    id: "elevation-slope",
    code: "TER-01",
    name: "Elevation & Slope Analysis",
    shortLabel: "Elev & Slope",
    category: "terrain",
    kind: "panel",
    requires3D: true,
    description: "Start/end terrain profile with k-factor 1.3333 and slope graph.",
  },
  {
    id: "cut-fill",
    code: "TER-02",
    name: "Cut & Fill Analysis",
    shortLabel: "Cut & Fill",
    category: "terrain",
    kind: "panel",
    requires3D: true,
    description: "Draw polygon/rectangle, pick observer point, compute cut/fill volumes.",
  },
  {
    id: "contour",
    code: "TER-03",
    name: "Contour",
    shortLabel: "Contour",
    category: "terrain",
    kind: "panel",
    requires3D: true,
    description: "Generate elevation contours over full DEM or a drawn polygon area.",
  },
  {
    id: "ballistic",
    code: "TER-04",
    name: "Ballistic Trajectory",
    shortLabel: "Ballistic",
    category: "terrain",
    kind: "panel",
    requires3D: true,
    description: "Compute and visualize 3D ballistic arc, apogee, flight time, and impact.",
  },

  // ── VISIBILITY ────────────────────────────────────────────────────────────
  {
    id: "p2p-los",
    code: "VIS-01",
    name: "Point-to-Point LOS",
    shortLabel: "P2P LOS",
    category: "visibility",
    kind: "panel",
    description: "Plot observer & multiple targets; click observer to re-plot new observer.",
  },
  {
    id: "viewshed",
    code: "VIS-02",
    name: "Viewshed Control",
    shortLabel: "Viewshed",
    category: "visibility",
    kind: "panel",
    description: "360° visible/non-visible coverage circle with observer height & legend.",
  },
  {
    id: "range-ring",
    code: "VIS-03",
    name: "Range Ring",
    shortLabel: "Range Ring",
    category: "visibility",
    kind: "panel",
    description: "Concentric range & azimuthal rings from a picked location.",
  },
  {
    id: "radar-coverage",
    code: "VIS-04",
    name: "Radar Coverage",
    shortLabel: "Radar",
    category: "visibility",
    kind: "panel",
    description: "Radar beam sector, elevation limits, and terrain-masked coverage.",
  },
  {
    id: "radio-coverage",
    code: "VIS-05",
    name: "Radio Coverage",
    shortLabel: "Radio",
    category: "visibility",
    kind: "panel",
    description: "RF transmitter coverage zones using frequency, height, and Fresnel LOS.",
  },

  // ── TACTICAL OPERATIONAL ──────────────────────────────────────────────────
  {
    id: "military-symbols",
    code: "TAC-01",
    name: "Military Symbol Selection",
    shortLabel: "Mil Symbols",
    category: "tactical",
    kind: "panel",
    description: "Plot, edit, and save Army, Enemy, Neutral, and Other tactical overlays.",
  },

  // ── NAVIGATION ────────────────────────────────────────────────────────────
  {
    id: "shortest-path",
    code: "NAV-01",
    name: "Shortest Path",
    shortLabel: "Shortest Path",
    category: "navigation",
    kind: "panel",
    description: "Compute shortest geodesic/waypoint path with optional obstacle avoidance.",
  },
  {
    id: "routing",
    code: "NAV-02",
    name: "Routing",
    shortLabel: "Routing",
    category: "navigation",
    kind: "panel",
    description: "Multi-stop road routing with distance, duration, and turn summary.",
  },
  {
    id: "place-search",
    code: "NAV-03",
    name: "Place Search",
    shortLabel: "Place Search",
    category: "navigation",
    kind: "panel",
    description: "Search places and fly to coordinates with marker placement.",
  },
  {
    id: "point-location",
    code: "NAV-04",
    name: "Point Location",
    shortLabel: "Point Loc",
    category: "navigation",
    kind: "panel",
    description: "Inspect Decimal/DMS coordinates and terrain elevation for any point.",
  },
];

export function getToolById(id: ToolId): ToolMeta | undefined {
  return TOOLS.find((t) => t.id === id);
}
