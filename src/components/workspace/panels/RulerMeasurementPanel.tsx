"use client";

import React, { useCallback, useRef, useState } from "react";
import * as turf from "@turf/turf";
import { Ruler, Trash2 } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import {
  AREA_UNIT_LABELS,
  formatArea,
  formatBearingDeg,
  formatLength,
  LENGTH_UNIT_LABELS,
  type AreaUnit,
  type LengthUnit,
} from "@/src/lib/workspace/unitConversions";

type RulerMode = "line" | "polyline" | "polygon" | "circle";

interface MeasurementRecord {
  id: string;
  mode: RulerMode;
  lengthM?: number;
  perimeterM?: number;
  areaM2?: number;
  bearingDeg?: number;
  radiusM?: number;
}

const FEATURE_KEY = "ruler-measurement";

export default function RulerMeasurementPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();

  const lengthUnit = useWorkspaceStore((s) => s.lengthUnit);
  const areaUnit = useWorkspaceStore((s) => s.areaUnit);
  const setLengthUnit = useWorkspaceStore((s) => s.setLengthUnit);
  const setAreaUnit = useWorkspaceStore((s) => s.setAreaUnit);
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [mode, setMode] = useState<RulerMode | null>(null);
  const [records, setRecords] = useState<MeasurementRecord[]>([]);
  const ptsRef = useRef<[number, number][]>([]);
  const previewIdRef = useRef<string | null>(null);
  const counterRef = useRef(0);

  const removePreview = useCallback(() => {
    if (viewerRef.current && previewIdRef.current) {
      viewerRef.current.entities.removeById(previewIdRef.current);
      viewerRef.current.scene.requestRender();
    }
    previewIdRef.current = null;
  }, [viewerRef]);

  const finalize = useCallback(
    (m: RulerMode, pts: [number, number][]) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || pts.length < 2) return;

      counterRef.current += 1;
      const id = `ruler-${m}-${counterRef.current}`;
      const col = Cesium.Color.fromCssColorString("#f59e0b");
      let rec: MeasurementRecord = { id, mode: m };

      if (m === "line" || m === "polyline") {
        const line = turf.lineString(pts);
        const lengthM = turf.length(line, { units: "meters" });
        const bearingDeg = turf.bearing(pts[0], pts[pts.length - 1]);
        rec = { ...rec, lengthM, bearingDeg };

        viewer.entities.add({
          id,
          polyline: {
            positions: pts.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
            width: 3,
            material: col,
            clampToGround: true,
          },
          position: Cesium.Cartesian3.fromDegrees(
            pts[pts.length - 1][0],
            pts[pts.length - 1][1]
          ),
          label: {
            text: formatLength(lengthM, useWorkspaceStore.getState().lengthUnit),
            font: "12px sans-serif",
            fillColor: Cesium.Color.WHITE,
            showBackground: true,
            backgroundColor: Cesium.Color.BLACK.withAlpha(0.7),
            pixelOffset: new Cesium.Cartesian2(0, -16),
          },
        });
      } else if (m === "polygon" && pts.length >= 3) {
        const closed = [...pts, pts[0]];
        const poly = turf.polygon([closed]);
        const areaM2 = turf.area(poly);
        const perimeterM = turf.length(turf.lineString(closed), { units: "meters" });
        rec = { ...rec, areaM2, perimeterM };

        const center = turf.centerOfMass(poly).geometry.coordinates;
        viewer.entities.add({
          id,
          polygon: {
            hierarchy: pts.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
            material: col.withAlpha(0.28),
            outline: true,
            outlineColor: col,
          },
          position: Cesium.Cartesian3.fromDegrees(center[0], center[1]),
          label: {
            text: formatArea(areaM2, useWorkspaceStore.getState().areaUnit),
            font: "12px sans-serif",
            fillColor: Cesium.Color.WHITE,
            showBackground: true,
            backgroundColor: Cesium.Color.BLACK.withAlpha(0.7),
          },
        });
      } else if (m === "circle") {
        const radiusM = Math.max(turf.distance(pts[0], pts[1], { units: "meters" }), 1);
        const areaM2 = Math.PI * radiusM * radiusM;
        const perimeterM = 2 * Math.PI * radiusM;
        rec = { ...rec, radiusM, areaM2, perimeterM };

        viewer.entities.add({
          id,
          position: Cesium.Cartesian3.fromDegrees(pts[0][0], pts[0][1]),
          ellipse: {
            semiMajorAxis: radiusM,
            semiMinorAxis: radiusM,
            material: col.withAlpha(0.28),
            outline: true,
            outlineColor: col,
          },
          label: {
            text: `r=${formatLength(radiusM, useWorkspaceStore.getState().lengthUnit)}`,
            font: "12px sans-serif",
            fillColor: Cesium.Color.WHITE,
            showBackground: true,
            backgroundColor: Cesium.Color.BLACK.withAlpha(0.7),
          },
        });
      }

      registerEntities(FEATURE_KEY, [id]);
      addLayer({
        id,
        groupId: "measurements",
        name: `Ruler ${m} #${counterRef.current}`,
        kind: "measurement",
        visible: true,
        opacity: 1,
        entityIds: [id],
      });
      setRecords((prev) => [rec, ...prev]);
      viewer.scene.requestRender();
    },
    [viewerRef, cesiumRef, registerEntities, addLayer]
  );

  const startMode = (m: RulerMode) => {
    removePreview();
    ptsRef.current = [];
    setMode(m);

    const hint =
      m === "line" || m === "circle"
        ? "Click 2 points on the globe"
        : "Click points, double-click to finish";

    setActiveInteraction({
      toolId: "ruler-measurement",
      hint: `Ruler (${m}): ${hint}`,
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        if (!viewer || !Cesium) return;

        const next = [...ptsRef.current, [pt.lon, pt.lat] as [number, number]];
        ptsRef.current = next;

        if (!previewIdRef.current) {
          previewIdRef.current = `preview-ruler-${Date.now()}`;
          viewer.entities.add({
            id: previewIdRef.current,
            polyline: {
              positions: new Cesium.CallbackProperty(
                () => ptsRef.current.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
                false
              ),
              width: 2,
              material: new Cesium.PolylineDashMaterialProperty({ color: Cesium.Color.ORANGE }),
              clampToGround: true,
            },
          });
        }

        if ((m === "line" || m === "circle") && next.length === 2) {
          removePreview();
          finalize(m, next);
          ptsRef.current = [];
          setMode(null);
          setActiveInteraction(null);
        }
      },
      onDoubleClick: () => {
        if (m === "polyline" || m === "polygon") {
          const finalPts = [...ptsRef.current];
          removePreview();
          finalize(m, finalPts);
          ptsRef.current = [];
          setMode(null);
          setActiveInteraction(null);
        }
      },
      onRightClick: () => {
        removePreview();
        ptsRef.current = [];
        setMode(null);
        setActiveInteraction(null);
      },
    });
  };

  const handleReset = () => {
    removePreview();
    setActiveInteraction(null);
    setMode(null);
    ptsRef.current = [];
    for (const r of records) removeLayer(r.id);
    clearFeatureEntities(FEATURE_KEY);
    setRecords([]);
  };

  return (
    <FeatureCardShell
      title="RULER MEASUREMENT"
      subtitle="2D measurements with unit conversions"
      icon={<Ruler className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Ruler"
    >
      {/* Unit selectors */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label className="space-y-1">
          <span className="block text-[10px] font-bold uppercase text-slate-500">
            Length Unit
          </span>
          <select
            value={lengthUnit}
            onChange={(e) => setLengthUnit(e.target.value as LengthUnit)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-semibold text-slate-800"
          >
            {(Object.keys(LENGTH_UNIT_LABELS) as LengthUnit[]).map((u) => (
              <option key={u} value={u}>
                {LENGTH_UNIT_LABELS[u]}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10px] font-bold uppercase text-slate-500">
            Area Unit
          </span>
          <select
            value={areaUnit}
            onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-semibold text-slate-800"
          >
            {(Object.keys(AREA_UNIT_LABELS) as AreaUnit[]).map((u) => (
              <option key={u} value={u}>
                {AREA_UNIT_LABELS[u]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Draw Buttons */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { id: "line", label: "2-Point Line" },
            { id: "polyline", label: "Multi Polyline" },
            { id: "polygon", label: "Area Polygon" },
            { id: "circle", label: "Circle Area" },
          ] as const
        ).map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => startMode(b.id)}
            className={`rounded-xl border px-3 py-2 font-semibold transition ${
              mode === b.id
                ? "border-amber-500 bg-amber-500 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50"
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Results with conversions */}
      <div className="space-y-2">
        {records.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-slate-400">
            Select a ruler mode and click on the map.
          </p>
        ) : (
          records.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase text-amber-700">{r.mode}</span>
                <button
                  type="button"
                  onClick={() => {
                    viewerRef.current?.entities.removeById(r.id);
                    viewerRef.current?.scene.requestRender();
                    removeLayer(r.id);
                    setRecords((prev) => prev.filter((x) => x.id !== r.id));
                  }}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {r.lengthM !== undefined && (
                <div className="flex justify-between text-slate-700">
                  <span>Distance:</span>
                  <span className="font-bold">{formatLength(r.lengthM, lengthUnit)}</span>
                </div>
              )}
              {r.bearingDeg !== undefined && (
                <div className="flex justify-between text-slate-600">
                  <span>Bearing:</span>
                  <span className="font-semibold">{formatBearingDeg(r.bearingDeg)}</span>
                </div>
              )}
              {r.radiusM !== undefined && (
                <div className="flex justify-between text-slate-700">
                  <span>Radius:</span>
                  <span className="font-bold">{formatLength(r.radiusM, lengthUnit)}</span>
                </div>
              )}
              {r.areaM2 !== undefined && (
                <div className="flex justify-between text-slate-700">
                  <span>Area ({AREA_UNIT_LABELS[areaUnit]} / km²):</span>
                  <span className="font-bold">
                    {formatArea(r.areaM2, areaUnit)} ({formatArea(r.areaM2, "km2")})
                  </span>
                </div>
              )}
              {r.perimeterM !== undefined && (
                <div className="flex justify-between text-slate-600">
                  <span>Perimeter:</span>
                  <span className="font-semibold">{formatLength(r.perimeterM, lengthUnit)}</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </FeatureCardShell>
  );
}
