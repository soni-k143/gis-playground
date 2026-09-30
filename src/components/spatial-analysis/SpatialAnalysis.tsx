"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as turf from "@turf/turf";
import type { Feature, Polygon, MultiPolygon, LineString } from "geojson";
import { useCesiumViewer } from "@/src/hooks/Usecesiumviewer";
import { useDrawing, type DrawnFeature } from "@/src/hooks/useDrawing";
import { useUnsavedChangesWarning } from "@/src/hooks/useUnsavedChangesWarning";
import TerrainToggle from "@/src/components/ui/TerrainToggle";
import { TOOL_LABELS, type GeometryType } from "@/src/lib/geometryBuilder";

// ─── Types ────────────────────────────────────────────────────────────────────

type Operation = "buffer" | "intersect" | "union" | "difference";

interface ResultFeature {
  id: string;
  label: string;
  geojson: Feature;
}

const OP_LABELS: Record<Operation, string> = {
  buffer: "Buffer",
  intersect: "Intersect",
  union: "Union",
  difference: "Difference",
};

// Buffer needs 1 input (+ a radius slider).
// The rest need exactly 2 polygon inputs.
const OP_NEEDS_TWO: Record<Operation, boolean> = {
  buffer: false,
  intersect: true,
  union: true,
  difference: true,
};

const OP_DESCRIPTIONS: Record<Operation, string> = {
  buffer: "Expands a geometry outward by a given radius.",
  intersect: "Returns the overlapping area of two polygons.",
  union: "Merges two polygons into one shape.",
  difference: "Subtracts polygon B from polygon A.",
};

const ACCENT = "#00c4a1";
const RESULT_COLOR = "#a78bfa"; // purple — visually distinct from drawn geometries
let resultCounter = 0;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isPolygonLike(f: DrawnFeature): boolean {
  return f.type === "polygon" || f.type === "circle" || f.type === "rectangle";
}

function toTurfPolygon(
  f: DrawnFeature,
  Cesium: typeof import("cesium")
): Feature<Polygon | MultiPolygon> | null {
  // The stored geojson is already a turf-compatible Feature produced by
  // buildGeometryFeature — circles are approximated as 64-point polygons,
  // rectangles as bboxPolygons — so we can use them directly.
  const g = f.geojson as Feature<Polygon | MultiPolygon>;
  if (
    g.geometry?.type === "Polygon" ||
    g.geometry?.type === "MultiPolygon"
  ) {
    return g;
  }
  void Cesium; // Cesium ref available for future terrain-aware conversions
  return null;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function SpatialAnalysis() {
  const {
    containerRef,
    viewerRef,
    cesiumRef,
    ready,
    terrainEnabled,
    terrainLoading,
    toggleTerrain,
  } = useCesiumViewer();

  const {
    features,
    activeTool,
    statusMessage: drawStatus,
    startTool,
    cancelDrawing,
    clearAll,
    removeFeature,
  } = useDrawing(viewerRef, cesiumRef);

  useUnsavedChangesWarning(features.length > 0);

  // ── Selection ──
  const [selectedIds, setSelectedIds] = useState<[string?, string?]>([]);
  const [activeOp, setActiveOp] = useState<Operation>("buffer");
  const [bufferRadius, setBufferRadius] = useState(10); // km
  const [results, setResults] = useState<ResultFeature[]>([]);
  const [error, setError] = useState<string | null>(null);
  const resultEntityIdsRef = useRef<string[]>([]);

  const selectedA = features.find((f) => f.id === selectedIds[0]);
  const selectedB = features.find((f) => f.id === selectedIds[1]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev[0] === id) return [prev[1], undefined];
      if (prev[1] === id) return [prev[0], undefined];
      if (!prev[0]) return [id, prev[1]];
      if (!prev[1]) return [prev[0], id];
      // Both slots filled — drop oldest (A), shift B→A, put new in B
      return [prev[1], id];
    });
    setError(null);
  };

  // Clean up deselected features from selectedIds if they get removed
  useEffect(() => {
    setSelectedIds((prev) => {
      const ids = features.map((f) => f.id);
      return [
        prev[0] && ids.includes(prev[0]) ? prev[0] : undefined,
        prev[1] && ids.includes(prev[1]) ? prev[1] : undefined,
      ];
    });
  }, [features]);

  // ── Result entity rendering ────────────────────────────────────────────────
  const addResultEntity = useCallback(
    (id: string, geojson: Feature) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium) return;

      const color = Cesium.Color.fromCssColorString(RESULT_COLOR).withAlpha(0.45);
      const outline = Cesium.Color.fromCssColorString(RESULT_COLOR);

      try {
        const ds = new Cesium.GeoJsonDataSource();
        ds.name = id;
        ds.load(geojson, {
          fill: color,
          stroke: outline,
          strokeWidth: 3,
          clampToGround: true,
        }).then(() => {
          viewer.dataSources.add(ds);
          viewer.scene.requestRender();
        });
        resultEntityIdsRef.current.push(id);
      } catch (e) {
        console.error("Result render error:", e);
      }
    },
    [viewerRef, cesiumRef]
  );

  const removeResultEntity = useCallback(
    (id: string) => {
      const viewer = viewerRef.current;
      if (!viewer) return;
      // GeoJsonDataSource is stored by name
      const ds = viewer.dataSources.getByName(id)[0];
      if (ds) viewer.dataSources.remove(ds, true);
      viewer.scene.requestRender();
      resultEntityIdsRef.current = resultEntityIdsRef.current.filter((x) => x !== id);
    },
    [viewerRef]
  );

  const clearResults = useCallback(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    resultEntityIdsRef.current.forEach((id) => {
      const ds = viewer.dataSources.getByName(id)[0];
      if (ds) viewer.dataSources.remove(ds, true);
    });
    resultEntityIdsRef.current = [];
    viewer.scene.requestRender();
    setResults([]);
  }, [viewerRef]);

  // ── Highlight rings on selected geometries ─────────────────────────────────
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || !ready) return;

    const HIGHLIGHT_IDS = ["highlight-a", "highlight-b"];
    HIGHLIGHT_IDS.forEach((id) => viewer.entities.removeById(id));

    const picks = [selectedA, selectedB].filter(Boolean) as DrawnFeature[];
    const colors = ["#facc15", "#60a5fa"];

    picks.forEach((f, i) => {
      const pos = f.controlPoints[0];
      if (!pos) return;
      viewer.entities.add({
        id: HIGHLIGHT_IDS[i],
        position: Cesium.Cartesian3.fromDegrees(pos[0], pos[1]),
        point: {
          pixelSize: 22,
          color: Cesium.Color.TRANSPARENT,
          outlineColor: Cesium.Color.fromCssColorString(colors[i]),
          outlineWidth: 3,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    });

    viewer.scene.requestRender();
    return () => {
      HIGHLIGHT_IDS.forEach((id) => viewer.entities.removeById(id));
      viewer.scene.requestRender();
    };
  }, [selectedA, selectedB, ready, viewerRef, cesiumRef]);

  // ── Run operation ──────────────────────────────────────────────────────────
  const runOperation = useCallback(() => {
    const Cesium = cesiumRef.current;
    if (!Cesium) return;
    setError(null);

    try {
      let resultGeojson: Feature | null = null;
      let label = "";

      if (activeOp === "buffer") {
        if (!selectedA) {
          setError("Select a geometry to buffer.");
          return;
        }
        const input = selectedA.geojson as Feature<Polygon | LineString>;
        resultGeojson = turf.buffer(input, bufferRadius, { units: "kilometers" }) ?? null;
        label = `Buffer ${bufferRadius} km — ${TOOL_LABELS[selectedA.type]}`;
      } else {
        if (!selectedA || !selectedB) {
          setError(`Select two polygon-type geometries for ${OP_LABELS[activeOp]}.`);
          return;
        }
        if (!isPolygonLike(selectedA) || !isPolygonLike(selectedB)) {
          setError(`${OP_LABELS[activeOp]} only works on polygons, circles, and rectangles.`);
          return;
        }
        const polyA = toTurfPolygon(selectedA, Cesium);
        const polyB = toTurfPolygon(selectedB, Cesium);
        if (!polyA || !polyB) {
          setError("Could not convert geometries to polygons.");
          return;
        }

        if (activeOp === "intersect") {
          resultGeojson = turf.intersect(
            turf.featureCollection([polyA, polyB])
          ) ?? null;
          if (!resultGeojson) {
            setError("The two geometries do not overlap — no intersection exists.");
            return;
          }
          label = `Intersect — ${TOOL_LABELS[selectedA.type]} ∩ ${TOOL_LABELS[selectedB.type]}`;
        } else if (activeOp === "union") {
          resultGeojson = turf.union(
            turf.featureCollection([polyA, polyB])
          ) ?? null;
          label = `Union — ${TOOL_LABELS[selectedA.type]} ∪ ${TOOL_LABELS[selectedB.type]}`;
        } else if (activeOp === "difference") {
          resultGeojson = turf.difference(
            turf.featureCollection([polyA, polyB])
          ) ?? null;
          if (!resultGeojson) {
            setError("Polygon B fully contains polygon A — the difference is empty.");
            return;
          }
          label = `Difference — A minus B`;
        }
      }

      if (!resultGeojson) {
        setError("Operation returned no result.");
        return;
      }

      resultCounter += 1;
      const id = `result-${resultCounter}`;
      const newResult: ResultFeature = { id, label, geojson: resultGeojson };
      setResults((prev) => [...prev, newResult]);
      addResultEntity(id, resultGeojson);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(`Operation failed: ${msg}`);
    }
  }, [activeOp, selectedA, selectedB, bufferRadius, cesiumRef, addResultEntity]);

  // ── Clear all ──────────────────────────────────────────────────────────────
  const handleClearAll = useCallback(() => {
    clearAll();
    clearResults();
    setSelectedIds([]);
    setError(null);
  }, [clearAll, clearResults]);

  // ─── UI ───────────────────────────────────────────────────────────────────

  const needsTwo = OP_NEEDS_TWO[activeOp];
  const canRun = activeOp === "buffer" ? !!selectedA : !!selectedA && !!selectedB;

  return (
    <div className="flex h-screen min-h-0 flex-col bg-gray-950">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 bg-gray-900 px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Spatial Analysis</h1>
          <p className="text-sm text-gray-400">
            {activeTool
              ? drawStatus
              : "Draw geometries, select them in the panel, then run an operation."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(Object.keys(TOOL_LABELS) as GeometryType[]).map((tool) => (
            <button
              key={tool}
              onClick={() => startTool(tool)}
              disabled={!ready}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                activeTool === tool
                  ? "bg-white text-gray-900"
                  : "bg-[#00c4a1] text-white hover:bg-[#00b394]"
              }`}
            >
              {TOOL_LABELS[tool]}
            </button>
          ))}

          {activeTool && (
            <button
              onClick={cancelDrawing}
              className="rounded-lg border border-gray-700 px-3 py-2 text-sm text-gray-300 transition hover:bg-gray-800"
            >
              Cancel
            </button>
          )}

          <button
            onClick={handleClearAll}
            className="rounded-lg border border-gray-700 px-3 py-2 text-sm text-gray-300 transition hover:bg-gray-800"
          >
            Clear all
          </button>

          <div className="mx-1 self-stretch border-l border-gray-700" />

          <TerrainToggle
            enabled={terrainEnabled}
            loading={terrainLoading}
            disabled={!ready}
            onToggle={toggleTerrain}
          />
        </div>
      </div>

      {/* Globe + side panel */}
      <div className="relative min-h-0 flex-1">
        <div ref={containerRef} className="h-full w-full" />

        {/* Side panel */}
        <div className="absolute right-5 top-5 flex max-h-[88%] w-80 flex-col gap-3 overflow-y-auto">

          {/* Operation picker */}
          <div className="rounded-xl border border-gray-700 bg-gray-900/95 p-4 text-sm shadow-xl">
            <h2 className="mb-3 font-semibold text-white">Operation</h2>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(OP_LABELS) as Operation[]).map((op) => (
                <button
                  key={op}
                  onClick={() => { setActiveOp(op); setError(null); }}
                  className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                    activeOp === op
                      ? "border-[#00c4a1] bg-[#00c4a1]/10 text-[#00c4a1]"
                      : "border-gray-700 text-gray-300 hover:bg-gray-800"
                  }`}
                >
                  {OP_LABELS[op]}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-gray-500">{OP_DESCRIPTIONS[activeOp]}</p>

            {activeOp === "buffer" && (
              <div className="mt-3">
                <label className="mb-1 flex items-center justify-between text-xs text-gray-400">
                  <span>Radius</span>
                  <span className="text-[#00c4a1]">{bufferRadius} km</span>
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={500}
                  step={0.1}
                  value={bufferRadius}
                  onChange={(e) => setBufferRadius(Number(e.target.value))}
                  className="w-full accent-[#00c4a1]"
                />
              </div>
            )}
          </div>

          {/* Geometry selection */}
          <div className="rounded-xl border border-gray-700 bg-gray-900/95 p-4 text-sm shadow-xl">
            <h2 className="mb-1 font-semibold text-white">
              {needsTwo ? "Select A and B" : "Select geometry"}
            </h2>
            <p className="mb-3 text-xs text-gray-500">
              {needsTwo
                ? "Click two geometries below. Order matters for Difference (A − B)."
                : "Click one geometry to buffer."}
            </p>

            {features.length === 0 ? (
              <p className="text-gray-500">No geometries drawn yet.</p>
            ) : (
              <div className="space-y-2">
                {features.map((f) => {
                  const isA = selectedIds[0] === f.id;
                  const isB = selectedIds[1] === f.id;
                  const isSelected = isA || isB;
                  return (
                    <div
                      key={f.id}
                      onClick={() => toggleSelect(f.id)}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-left transition ${
                        isSelected
                          ? "border-[#00c4a1] bg-gray-800"
                          : "border-gray-700 bg-gray-800/60 hover:border-gray-600"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-white">
                          {TOOL_LABELS[f.type]}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isA && (
                            <span className="rounded bg-yellow-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-yellow-300">
                              A
                            </span>
                          )}
                          {isB && (
                            <span className="rounded bg-blue-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                              B
                            </span>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              removeFeature(f.id);
                            }}
                            className="text-[10px] text-gray-500 hover:text-red-400"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                      {f.measurement && (
                        <p className="mt-0.5 text-xs text-gray-400">{f.measurement}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Run button + error */}
          <div className="rounded-xl border border-gray-700 bg-gray-900/95 p-4 text-sm shadow-xl">
            {error && (
              <p className="mb-3 rounded-lg bg-red-950/50 px-3 py-2 text-xs text-red-400">
                {error}
              </p>
            )}
            <button
              onClick={runOperation}
              disabled={!canRun}
              className="w-full rounded-lg bg-[#00c4a1] py-2.5 text-sm font-semibold text-white transition hover:bg-[#00b394] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Run {OP_LABELS[activeOp]}
            </button>
          </div>

          {/* Results */}
          {results.length > 0 && (
            <div className="rounded-xl border border-gray-700 bg-gray-900/95 p-4 text-sm shadow-xl">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-white">Results ({results.length})</h2>
                <button
                  onClick={clearResults}
                  className="text-xs text-gray-500 hover:text-red-400"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-2">
                {results.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
                        style={{ backgroundColor: RESULT_COLOR }}
                      />
                      <span className="text-xs text-gray-300">{r.label}</span>
                    </div>
                    <button
                      onClick={() => {
                        setResults((prev) => prev.filter((x) => x.id !== r.id));
                        removeResultEntity(r.id);
                      }}
                      className="ml-2 flex-shrink-0 text-[10px] text-gray-500 hover:text-red-400"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Legend */}
        <div className="absolute bottom-5 left-5 flex items-center gap-4 rounded-lg border border-gray-700 bg-gray-900/90 px-3 py-2 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ACCENT }} />
            Drawn geometry
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: RESULT_COLOR }} />
            Operation result
          </span>
        </div>
      </div>
    </div>
  );
}