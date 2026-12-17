"use client";

import React, { useCallback, useRef, useState } from "react";
import * as turf from "@turf/turf";
import { PencilRuler, Trash2, Check, Crosshair } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import {
  createClampedLabel,
  createPinBillboard,
  getMapPinDataUrl,
  sampleTerrainSafe,
} from "@/src/lib/workspace/cesiumHelpers";
import {
  buildDonutRings,
  buildEllipseFeature,
  buildSectorRing,
  buildSquareRing,
  computePolygonMetrics,
  regularPolygonRing,
  SHAPE_DEFINITIONS,
  type DrawShapeType,
} from "@/src/lib/workspace/geometry2d3d";

interface DrawnItem {
  id: string;
  shape: DrawShapeType;
  label: string;
  color: string;
  is3D: boolean;
  extrudeHeightM: number;
  summary: string;
}

const FEATURE_KEY = "draw-selection";

export default function DrawSelectionPanel() {
  const {
    viewerRef,
    cesiumRef,
    registerEntities,
    clearFeatureEntities,
    flyToEntities,
  } = useWorkspace();

  const sceneMode = useWorkspaceStore((s) => s.sceneMode);
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [tab, setTab] = useState<"draw" | "selected">("draw");
  const [activeShape, setActiveShape] = useState<DrawShapeType | null>(null);
  const [color, setColor] = useState("#00c4a1");
  const [extrudeHeight, setExtrudeHeight] = useState(800);
  const [items, setItems] = useState<DrawnItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Refs read inside Cesium CallbackProperty & event handlers so mid-draw color changes apply immediately
  const colorRef = useRef(color);
  const extrudeHeightRef = useRef(extrudeHeight);
  const pointsRef = useRef<[number, number][]>([]);
  const hoverPtRef = useRef<[number, number] | null>(null);
  const freehandActiveRef = useRef(false);
  const previewIdRef = useRef<string | null>(null);
  const counterRef = useRef(0);

  const handleColorChange = (nextColor: string) => {
    colorRef.current = nextColor;
    setColor(nextColor);
    viewerRef.current?.scene.requestRender();
  };

  const handleHeightChange = (nextH: number) => {
    const val = Math.max(10, nextH);
    extrudeHeightRef.current = val;
    setExtrudeHeight(val);
  };

  const removePreview = useCallback(() => {
    const viewer = viewerRef.current;
    if (viewer && previewIdRef.current) {
      viewer.entities.removeById(previewIdRef.current);
      viewer.scene.requestRender();
    }
    previewIdRef.current = null;
    hoverPtRef.current = null;
  }, [viewerRef]);

  const commitShape = useCallback(
    async (shape: DrawShapeType, pts: [number, number][]) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || pts.length === 0) return;

      counterRef.current += 1;
      const id = `draw-${shape}-${counterRef.current}`;
      const activeColor = colorRef.current;
      const col = Cesium.Color.fromCssColorString(activeColor);
      const fill = col.withAlpha(0.38);
      const def = SHAPE_DEFINITIONS.find((d) => d.type === shape)!;
      const is3D = def.is3D && sceneMode === "3D";
      const extH = extrudeHeightRef.current;

      let summary = "";

      if (shape === "point") {
        viewer.entities.add({
          id,
          position: Cesium.Cartesian3.fromDegrees(pts[0][0], pts[0][1]),
          billboard: createPinBillboard(Cesium, activeColor),
          label: createClampedLabel(Cesium, `${def.label} #${counterRef.current}`),
        });
        summary = `${pts[0][1].toFixed(4)}°, ${pts[0][0].toFixed(4)}°`;
      } else if (shape === "polyline" || shape === "freehand") {
        if (pts.length < 2) return;
        const positions = pts.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
        viewer.entities.add({
          id,
          polyline: { positions, width: 4, material: col, clampToGround: true },
        });
        const lenKm = turf.length(turf.lineString(pts), { units: "kilometers" });
        summary = `${lenKm.toFixed(3)} km`;
      } else if (shape === "polygon" || shape === "triangle" || shape === "prism3d") {
        if (pts.length < 3) return;
        const positions = pts.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
        const baseElev = is3D ? (await sampleTerrainSafe(viewer, Cesium, [pts[0]]))[0] ?? 0 : 0;
        viewer.entities.add({
          id,
          polygon: {
            hierarchy: positions,
            material: fill,
            outline: true,
            outlineColor: col,
            ...(is3D
              ? { height: baseElev, extrudedHeight: baseElev + extH }
              : {}),
          },
          ...(is3D
            ? {}
            : {
                polyline: {
                  positions: [...positions, positions[0]],
                  width: 2.5,
                  material: col,
                  clampToGround: true,
                },
              }),
        });
        const m = computePolygonMetrics(pts);
        summary = `${(m.areaM2 / 1e6).toFixed(3)} km²`;
      } else if (shape === "square" || shape === "pentagon" || shape === "hexagon") {
        if (pts.length < 2) return;
        const sides = shape === "square" ? 4 : shape === "pentagon" ? 5 : 6;
        const ring =
          shape === "square"
            ? buildSquareRing(pts[0], pts[1])
            : regularPolygonRing(pts[0], pts[1], sides);
        const positions = ring
          .slice(0, -1)
          .map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
        viewer.entities.add({
          id,
          polygon: {
            hierarchy: positions,
            material: fill,
          },
          polyline: {
            positions: [...positions, positions[0]],
            width: 2.5,
            material: col,
            clampToGround: true,
          },
        });
        const m = computePolygonMetrics(ring);
        summary = `${(m.areaM2 / 1e6).toFixed(3)} km²`;
      } else if (shape === "rectangle" || shape === "box3d") {
        if (pts.length < 2) return;
        const [a, b] = pts;
        const west = Math.min(a[0], b[0]);
        const east = Math.max(a[0], b[0]);
        const south = Math.min(a[1], b[1]);
        const north = Math.max(a[1], b[1]);
        const rect = Cesium.Rectangle.fromDegrees(west, south, east, north);
        const baseElev = is3D
          ? (await sampleTerrainSafe(viewer, Cesium, [[(west + east) / 2, (south + north) / 2]]))[0] ?? 0
          : 0;
        const borderPositions = [
          Cesium.Cartesian3.fromDegrees(west, south),
          Cesium.Cartesian3.fromDegrees(east, south),
          Cesium.Cartesian3.fromDegrees(east, north),
          Cesium.Cartesian3.fromDegrees(west, north),
          Cesium.Cartesian3.fromDegrees(west, south),
        ];
        viewer.entities.add({
          id,
          rectangle: {
            coordinates: rect,
            material: fill,
            outline: is3D,
            outlineColor: col,
            ...(is3D ? { height: baseElev, extrudedHeight: baseElev + extH } : {}),
          },
          ...(is3D
            ? {}
            : {
                polyline: {
                  positions: borderPositions,
                  width: 2.5,
                  material: col,
                  clampToGround: true,
                },
              }),
        });
        const poly = turf.bboxPolygon([west, south, east, north]);
        summary = `${(turf.area(poly) / 1e6).toFixed(3)} km²`;
      } else if (shape === "circle" || shape === "cylinder3d" || shape === "cone3d") {
        if (pts.length < 2) return;
        const radiusM = Math.max(turf.distance(pts[0], pts[1], { units: "meters" }), 10);
        if (shape === "cylinder3d" || shape === "cone3d") {
          const baseElev = (await sampleTerrainSafe(viewer, Cesium, [pts[0]]))[0] ?? 0;
          viewer.entities.add({
            id,
            position: Cesium.Cartesian3.fromDegrees(pts[0][0], pts[0][1], baseElev + extH / 2),
            cylinder: {
              length: extH,
              topRadius: shape === "cone3d" ? 0 : radiusM,
              bottomRadius: radiusM,
              material: fill,
              outline: true,
              outlineColor: col,
            },
          });
        } else {
          const circleRing = (
            turf.circle(pts[0], radiusM / 1000, { units: "kilometers", steps: 64 }).geometry
              .coordinates[0] as [number, number][]
          ).map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
          viewer.entities.add({
            id,
            position: Cesium.Cartesian3.fromDegrees(pts[0][0], pts[0][1]),
            ellipse: {
              semiMajorAxis: radiusM,
              semiMinorAxis: radiusM,
              material: fill,
            },
            polyline: {
              positions: circleRing,
              width: 2.5,
              material: col,
              clampToGround: true,
            },
          });
        }
        summary = `r = ${(radiusM / 1000).toFixed(2)} km`;
      } else if (shape === "sphere3d") {
        if (pts.length < 2) return;
        const radiusM = Math.max(turf.distance(pts[0], pts[1], { units: "meters" }), 10);
        const baseElev = (await sampleTerrainSafe(viewer, Cesium, [pts[0]]))[0] ?? 0;
        viewer.entities.add({
          id,
          position: Cesium.Cartesian3.fromDegrees(pts[0][0], pts[0][1], baseElev + radiusM),
          ellipsoid: {
            radii: new Cesium.Cartesian3(radiusM, radiusM, radiusM),
            material: fill,
            outline: true,
            outlineColor: col,
          },
        });
        summary = `r = ${(radiusM / 1000).toFixed(2)} km`;
      } else if (shape === "ellipse") {
        if (pts.length < 3) return;
        const { feature, semiMajorM, semiMinorM } = buildEllipseFeature(pts[0], pts[1], pts[2]);
        const ring = feature.geometry.coordinates[0] as [number, number][];
        const positions = ring
          .slice(0, -1)
          .map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
        viewer.entities.add({
          id,
          polygon: {
            hierarchy: positions,
            material: fill,
          },
          polyline: {
            positions: [...positions, positions[0]],
            width: 2.5,
            material: col,
            clampToGround: true,
          },
        });
        summary = `${(semiMajorM / 1000).toFixed(2)} × ${(semiMinorM / 1000).toFixed(2)} km`;
      } else if (shape === "donut") {
        if (pts.length < 3) return;
        const { outer, inner, outerRadiusM, innerRadiusM } = buildDonutRings(
          pts[0],
          pts[1],
          pts[2]
        );
        const outerPos = outer
          .slice(0, -1)
          .map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
        const innerPos = inner
          .slice(0, -1)
          .map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
        viewer.entities.add({
          id,
          polygon: {
            hierarchy: new Cesium.PolygonHierarchy(outerPos, [
              new Cesium.PolygonHierarchy(innerPos),
            ]),
            material: fill,
          },
          polyline: {
            positions: [...outerPos, outerPos[0]],
            width: 2.5,
            material: col,
            clampToGround: true,
          },
        });
        summary = `${(innerRadiusM / 1000).toFixed(2)}–${(outerRadiusM / 1000).toFixed(2)} km`;
      } else if (shape === "sector") {
        if (pts.length < 3) return;
        const ring = buildSectorRing(pts[0], pts[1], pts[2]);
        const positions = ring
          .slice(0, -1)
          .map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
        viewer.entities.add({
          id,
          polygon: {
            hierarchy: positions,
            material: fill,
          },
          polyline: {
            positions: [...positions, positions[0]],
            width: 2.5,
            material: col,
            clampToGround: true,
          },
        });
        const m = computePolygonMetrics(ring);
        summary = `${(m.areaM2 / 1e6).toFixed(3)} km²`;
      }

      registerEntities(FEATURE_KEY, [id]);
      const item: DrawnItem = {
        id,
        shape,
        label: `${def.label} #${counterRef.current}`,
        color: activeColor,
        is3D,
        extrudeHeightM: is3D ? extH : 0,
        summary,
      };
      setItems((prev) => [...prev, item]);
      setSelectedId(id);

      addLayer({
        id,
        groupId: "drawings",
        name: item.label,
        kind: "draw",
        visible: true,
        opacity: 1,
        entityIds: [id],
      });

      viewer.scene.requestRender();
    },
    [viewerRef, cesiumRef, sceneMode, registerEntities, addLayer]
  );

  const startShape = (shape: DrawShapeType) => {
    const def = SHAPE_DEFINITIONS.find((d) => d.type === shape)!;
    if (def.is3D && sceneMode === "2D") return;

    removePreview();
    pointsRef.current = [];
    hoverPtRef.current = null;
    freehandActiveRef.current = false;
    setActiveShape(shape);

    const ensurePreviewEntity = () => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || previewIdRef.current) return;

      previewIdRef.current = `preview-draw-${Date.now()}`;
      viewer.entities.add({
        id: previewIdRef.current,
        polyline: {
          positions: new Cesium.CallbackProperty(() => {
            const pts = [...pointsRef.current];
            if (def.gesture !== "drag" && hoverPtRef.current) {
              pts.push(hoverPtRef.current);
            }
            return pts.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
          }, false),
          width: 3,
          material: new Cesium.PolylineDashMaterialProperty({
            color: new Cesium.CallbackProperty(
              () => Cesium.Color.fromCssColorString(colorRef.current),
              false
            ),
          }),
          clampToGround: true,
        },
      });
    };

    setActiveInteraction({
      toolId: "draw-selection",
      hint: `${def.label}: ${def.hint}`,
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;

        if (def.gesture === "drag") {
          if (!freehandActiveRef.current) {
            freehandActiveRef.current = true;
            pointsRef.current = [[pt.lon, pt.lat]];
            ensurePreviewEntity();
          } else {
            freehandActiveRef.current = false;
            const finalPts = [...pointsRef.current, [pt.lon, pt.lat] as [number, number]];
            removePreview();
            void commitShape(shape, finalPts);
            pointsRef.current = [];
            setActiveShape(null);
            setActiveInteraction(null);
          }
          return;
        }

        const nextPts = [...pointsRef.current, [pt.lon, pt.lat] as [number, number]];
        pointsRef.current = nextPts;

        if (def.gesture !== 1) {
          ensurePreviewEntity();
        }

        if (typeof def.gesture === "number" && nextPts.length >= def.gesture) {
          removePreview();
          void commitShape(shape, nextPts);
          pointsRef.current = [];
          setActiveShape(null);
          setActiveInteraction(null);
        }
      },
      onMouseMove: (pt) => {
        if (def.gesture === "drag" && freehandActiveRef.current) {
          const last = pointsRef.current[pointsRef.current.length - 1];
          if (!last || turf.distance(last, [pt.lon, pt.lat], { units: "meters" }) > 50) {
            pointsRef.current = [...pointsRef.current, [pt.lon, pt.lat]];
            viewerRef.current?.scene.requestRender();
          }
        } else if (def.gesture !== 1 && pointsRef.current.length > 0) {
          hoverPtRef.current = [pt.lon, pt.lat];
          viewerRef.current?.scene.requestRender();
        }
      },
      onDoubleClick: () => {
        if (def.gesture === "double" && pointsRef.current.length >= 2) {
          const finalPts = [...pointsRef.current];
          removePreview();
          void commitShape(shape, finalPts);
          pointsRef.current = [];
          setActiveShape(null);
          setActiveInteraction(null);
        }
      },
      onRightClick: () => {
        removePreview();
        pointsRef.current = [];
        freehandActiveRef.current = false;
        setActiveShape(null);
        setActiveInteraction(null);
      },
    });
  };

  const handleUpdateSelectedColor = (newColor: string) => {
    if (!selectedId) return;
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (viewer && Cesium) {
      const ent = viewer.entities.getById(selectedId);
      const col = Cesium.Color.fromCssColorString(newColor);
      if (ent?.polygon) {
        ent.polygon.material = new Cesium.ColorMaterialProperty(col.withAlpha(0.38));
        ent.polygon.outlineColor = new Cesium.ConstantProperty(col);
      }
      if (ent?.polyline) {
        ent.polyline.material = new Cesium.ColorMaterialProperty(col);
      }
      if (ent?.ellipse) {
        ent.ellipse.material = new Cesium.ColorMaterialProperty(col.withAlpha(0.38));
      }
      if (ent?.rectangle) {
        ent.rectangle.material = new Cesium.ColorMaterialProperty(col.withAlpha(0.38));
        ent.rectangle.outlineColor = new Cesium.ConstantProperty(col);
      }
      if (ent?.cylinder) {
        ent.cylinder.material = new Cesium.ColorMaterialProperty(col.withAlpha(0.38));
        ent.cylinder.outlineColor = new Cesium.ConstantProperty(col);
      }
      if (ent?.ellipsoid) {
        ent.ellipsoid.material = new Cesium.ColorMaterialProperty(col.withAlpha(0.38));
        ent.ellipsoid.outlineColor = new Cesium.ConstantProperty(col);
      }
      if (ent?.billboard) {
        ent.billboard.image = new Cesium.ConstantProperty(getMapPinDataUrl(newColor));
      }
      viewer.scene.requestRender();
    }
    setItems((prev) => prev.map((it) => (it.id === selectedId ? { ...it, color: newColor } : it)));
  };

  const handleRemoveItem = (id: string) => {
    viewerRef.current?.entities.removeById(id);
    viewerRef.current?.scene.requestRender();
    removeLayer(id);
    setItems((prev) => prev.filter((it) => it.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleReset = () => {
    removePreview();
    setActiveInteraction(null);
    setActiveShape(null);
    pointsRef.current = [];
    for (const it of items) {
      removeLayer(it.id);
    }
    clearFeatureEntities(FEATURE_KEY);
    setItems([]);
    setSelectedId(null);
  };

  const shapes2D = SHAPE_DEFINITIONS.filter((s) => !s.is3D);
  const shapes3DOnly = SHAPE_DEFINITIONS.filter((s) => s.is3D); // 3D Box .. 3D Prism (no redundant 3D copies of 2D shapes)
  const selectedItem = items.find((i) => i.id === selectedId) ?? null;

  return (
    <FeatureCardShell
      title="DRAW & SELECTION"
      subtitle="2D vector shapes, 3D primitives & property editor"
      icon={<PencilRuler className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Drawings"
    >
      {/* Mode Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setTab("draw")}
          className={`rounded-lg py-1.5 text-[11px] font-bold uppercase transition ${
            tab === "draw"
              ? "bg-white text-cyan-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Draw Tools
        </button>
        <button
          type="button"
          onClick={() => setTab("selected")}
          className={`rounded-lg py-1.5 text-[11px] font-bold uppercase transition ${
            tab === "selected"
              ? "bg-white text-cyan-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Items ({items.length})
        </button>
      </div>

      {/* Color & 3D Height controls */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
        <label className="flex items-center gap-2 font-semibold text-slate-700">
          Color
          <input
            type="color"
            value={color}
            onChange={(e) => handleColorChange(e.target.value)}
            className="h-6 w-8 cursor-pointer rounded border border-slate-300"
          />
        </label>
        <label className="flex items-center gap-1.5 font-semibold text-slate-700">
          3D Height (m)
          <input
            type="number"
            min={50}
            max={50000}
            step={100}
            value={extrudeHeight}
            onChange={(e) => handleHeightChange(Number(e.target.value))}
            className="w-20 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right"
          />
        </label>
      </div>

      {/* Clean Single Shape Grid (13 2D + 5 True 3D Primitives) */}
      {tab === "draw" && (
        <div className="space-y-3">
          <div>
            <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              2D Shapes
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {shapes2D.map((s) => (
                <button
                  key={s.type}
                  type="button"
                  onClick={() => startShape(s.type)}
                  className={`rounded-lg border px-2 py-2 text-center font-semibold transition ${
                    activeShape === s.type
                      ? "border-cyan-500 bg-cyan-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-cyan-300 hover:bg-cyan-50"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              3D Volumetric Shapes {sceneMode === "2D" ? "(3D Mode Only)" : ""}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {shapes3DOnly.map((s) => (
                <button
                  key={s.type}
                  type="button"
                  disabled={sceneMode === "2D"}
                  onClick={() => startShape(s.type)}
                  className={`rounded-lg border px-2 py-2 text-center font-semibold transition ${
                    activeShape === s.type
                      ? "border-cyan-500 bg-cyan-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-cyan-300 hover:bg-cyan-50 disabled:opacity-40"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "selected" && (
        <div className="space-y-2">
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-slate-400">
              No drawn shapes yet. Pick a 2D or 3D tool to draw on the globe.
            </p>
          ) : (
            items.map((it) => (
              <div
                key={it.id}
                onClick={() => setSelectedId(it.id)}
                className={`cursor-pointer rounded-xl border p-2.5 transition ${
                  selectedId === it.id
                    ? "border-cyan-500 bg-cyan-50/70"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full border border-slate-300"
                      style={{ backgroundColor: it.color }}
                    />
                    <span className="font-semibold text-slate-800">{it.label}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        flyToEntities([it.id]);
                      }}
                      title="Fly to shape"
                      className="rounded p-1 text-slate-500 hover:bg-slate-200/70"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveItem(it.id);
                      }}
                      title="Delete shape"
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{it.summary}</p>
              </div>
            ))
          )}

          {selectedItem && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700">Edit Selected</span>
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                  <Check className="h-3 w-3" /> {selectedItem.label}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Change Color</span>
                <input
                  type="color"
                  value={selectedItem.color}
                  onChange={(e) => handleUpdateSelectedColor(e.target.value)}
                  className="h-6 w-10 cursor-pointer rounded border border-slate-300"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </FeatureCardShell>
  );
}
