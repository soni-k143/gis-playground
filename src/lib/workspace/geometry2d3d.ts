import * as turf from "@turf/turf";
import type { Feature, Polygon } from "geojson";

export type Shape2DType =
  | "point"
  | "polyline"
  | "freehand"
  | "polygon"
  | "triangle"
  | "square"
  | "rectangle"
  | "pentagon"
  | "hexagon"
  | "circle"
  | "ellipse"
  | "donut"
  | "sector";

export type Shape3DType =
  | "box3d"
  | "sphere3d"
  | "cylinder3d"
  | "cone3d"
  | "prism3d";

export type DrawShapeType = Shape2DType | Shape3DType;

export interface ShapeDefinition {
  type: DrawShapeType;
  label: string;
  is3D: boolean;
  /** Number of clicks to finish automatically, or "double" for multi-vertex, or "drag" for freehand. */
  gesture: 1 | 2 | 3 | "double" | "drag";
  hint: string;
}

export const SHAPE_DEFINITIONS: ShapeDefinition[] = [
  { type: "point", label: "Point", is3D: false, gesture: 1, hint: "Click once on globe" },
  { type: "polyline", label: "Polyline", is3D: false, gesture: "double", hint: "Click vertices, double-click to finish" },
  { type: "freehand", label: "Freehand", is3D: false, gesture: "drag", hint: "Click start, move, click again to finish" },
  { type: "polygon", label: "Polygon", is3D: false, gesture: "double", hint: "Click vertices, double-click to finish" },
  { type: "triangle", label: "Triangle", is3D: false, gesture: 3, hint: "Click 3 corners" },
  { type: "square", label: "Square", is3D: false, gesture: 2, hint: "Click center then corner/edge" },
  { type: "rectangle", label: "Rectangle", is3D: false, gesture: 2, hint: "Click two opposite corners" },
  { type: "pentagon", label: "Pentagon", is3D: false, gesture: 2, hint: "Click center then outer vertex" },
  { type: "hexagon", label: "Hexagon", is3D: false, gesture: 2, hint: "Click center then outer vertex" },
  { type: "circle", label: "Circle", is3D: false, gesture: 2, hint: "Click center then radius edge" },
  { type: "ellipse", label: "Ellipse", is3D: false, gesture: 3, hint: "Click center, major axis, minor axis" },
  { type: "donut", label: "Donut", is3D: false, gesture: 3, hint: "Click center, inner radius, outer radius" },
  { type: "sector", label: "Sector", is3D: false, gesture: 3, hint: "Click center, start angle edge, end angle edge" },
  // 3D primitives
  { type: "box3d", label: "3D Box", is3D: true, gesture: 2, hint: "Click center then corner (3D)" },
  { type: "sphere3d", label: "3D Sphere", is3D: true, gesture: 2, hint: "Click center then radius (3D)" },
  { type: "cylinder3d", label: "3D Cylinder", is3D: true, gesture: 2, hint: "Click center then radius (3D)" },
  { type: "cone3d", label: "3D Cone", is3D: true, gesture: 2, hint: "Click center then base radius (3D)" },
  { type: "prism3d", label: "3D Prism", is3D: true, gesture: "double", hint: "Click base vertices, double-click to extrude" },
];

export function regularPolygonRing(
  center: [number, number],
  edge: [number, number],
  sides: number
): [number, number][] {
  const radiusKm = Math.max(turf.distance(center, edge, { units: "kilometers" }), 0.01);
  const startBearing = turf.bearing(center, edge);
  const ring: [number, number][] = [];
  for (let i = 0; i <= sides; i++) {
    const angle = startBearing + (i * 360) / sides;
    const pt = turf.destination(center, radiusKm, angle, { units: "kilometers" });
    ring.push(pt.geometry.coordinates as [number, number]);
  }
  return ring;
}

export function buildSquareRing(
  center: [number, number],
  edge: [number, number]
): [number, number][] {
  const radiusKm = Math.max(turf.distance(center, edge, { units: "kilometers" }), 0.01);
  const baseBearing = turf.bearing(center, edge);
  const ring: [number, number][] = [];
  for (let i = 0; i <= 4; i++) {
    const pt = turf.destination(center, radiusKm, baseBearing + i * 90, {
      units: "kilometers",
    });
    ring.push(pt.geometry.coordinates as [number, number]);
  }
  return ring;
}

export function buildSectorRing(
  center: [number, number],
  p1: [number, number],
  p2: [number, number],
  steps = 40
): [number, number][] {
  const r1 = turf.distance(center, p1, { units: "kilometers" });
  const r2 = turf.distance(center, p2, { units: "kilometers" });
  const radiusKm = Math.max(r1, r2, 0.01);
  const a1 = turf.bearing(center, p1);
  let a2 = turf.bearing(center, p2);
  let sweep = (a2 - a1 + 360) % 360;
  if (sweep < 1) sweep = 45;
  a2 = a1 + sweep;

  const ring: [number, number][] = [center];
  for (let i = 0; i <= steps; i++) {
    const ang = a1 + (sweep * i) / steps;
    const pt = turf.destination(center, radiusKm, ang, { units: "kilometers" });
    ring.push(pt.geometry.coordinates as [number, number]);
  }
  ring.push(center);
  return ring;
}

export function buildDonutRings(
  center: [number, number],
  p1: [number, number],
  p2: [number, number]
): { outer: [number, number][]; inner: [number, number][]; outerRadiusM: number; innerRadiusM: number } {
  const d1 = Math.max(turf.distance(center, p1, { units: "meters" }), 5);
  const d2 = Math.max(turf.distance(center, p2, { units: "meters" }), 5);
  const innerRadiusM = Math.min(d1, d2);
  const outerRadiusM = Math.max(d1, d2, innerRadiusM + 5);

  const outerPoly = turf.circle(center, outerRadiusM / 1000, { units: "kilometers", steps: 64 });
  const innerPoly = turf.circle(center, innerRadiusM / 1000, { units: "kilometers", steps: 64 });
  return {
    outer: outerPoly.geometry.coordinates[0] as [number, number][],
    inner: innerPoly.geometry.coordinates[0] as [number, number][],
    outerRadiusM,
    innerRadiusM,
  };
}

export function buildEllipseFeature(
  center: [number, number],
  majorPt: [number, number],
  minorPt: [number, number]
): { feature: Feature<Polygon>; semiMajorM: number; semiMinorM: number; bearingDeg: number } {
  const semiMajorM = Math.max(turf.distance(center, majorPt, { units: "meters" }), 10);
  const semiMinorM = Math.max(turf.distance(center, minorPt, { units: "meters" }), 10);
  const bearingDeg = turf.bearing(center, majorPt);
  const feature = turf.ellipse(center, semiMajorM / 1000, semiMinorM / 1000, {
    units: "kilometers",
    steps: 64,
    angle: bearingDeg,
  });
  return { feature, semiMajorM, semiMinorM, bearingDeg };
}

export function computePolygonMetrics(ring: [number, number][]): {
  areaM2: number;
  perimeterM: number;
} {
  if (ring.length < 3) return { areaM2: 0, perimeterM: 0 };
  const closed =
    ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring
      : [...ring, ring[0]];
  const poly = turf.polygon([closed]);
  const areaM2 = turf.area(poly);
  const perimeterM = turf.length(turf.lineString(closed), { units: "meters" });
  return { areaM2, perimeterM };
}
