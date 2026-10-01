"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FeatureCollection, Feature } from "geojson";
import { useCesiumViewer } from "@/src/hooks/Usecesiumviewer";
import { useUnsavedChangesWarning } from "@/src/hooks/useUnsavedChangesWarning";
import TerrainToggle from "@/src/components/ui/TerrainToggle";

const ACCENT = "#00c4a1";

interface LoadedGeometry {
  id: string;
  feature: Feature;
  visible: boolean;
}

export default function GeoJSONLab() {
  const {
    containerRef,
    viewerRef,
    cesiumRef,
    ready,
    terrainEnabled,
    terrainLoading,
    toggleTerrain,
  } = useCesiumViewer();

  const [geojson, setGeojson] = useState<FeatureCollection | null>(null);
  const [rawJson, setRawJson] = useState<string>("");
  const [geometries, setGeometries] = useState<LoadedGeometry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const dataSourcRef = useRef<import("cesium").GeoJsonDataSource | null>(null);
  const entitiesRef = useRef<import("cesium").Entity[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useUnsavedChangesWarning(isDirty);

  // ── Render GeoJSON on globe ───────────────────────────────────────────────
  const renderGeoJSON = useCallback(
    async (fc: FeatureCollection) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium) return;

      // Clear old datasource
      if (dataSourcRef.current) {
        viewer.dataSources.remove(dataSourcRef.current, true);
      }

      try {
        const ds = await Cesium.GeoJsonDataSource.load(fc, {
          fill: Cesium.Color.fromCssColorString(ACCENT).withAlpha(0.35),
          stroke: Cesium.Color.fromCssColorString(ACCENT),
          strokeWidth: 3,
          clampToGround: true,
        });

        dataSourcRef.current = ds;
        viewer.dataSources.add(ds);

        // Capture the entities created by the data source for visibility toggling
        entitiesRef.current = [...ds.entities.values];

        viewer.scene.requestRender();

        // Populate geometries list with matching entities
        const items = fc.features.map((f, i) => ({
          id: `${i}`,
          feature: f,
          visible: true,
        }));
        setGeometries(items);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(`Failed to render GeoJSON: ${msg}`);
      }
    },
    [viewerRef, cesiumRef]
  );

  // ── Load GeoJSON from file ─────────────────────────────────────────────────
  const loadFile = useCallback(
    (file: File) => {
      // Warn if file is large (>10MB)
      const fileSizeMB = file.size / (1024 * 1024);
      if (fileSizeMB > 10) {
        setError(
          `Warning: File is ${fileSizeMB.toFixed(1)}MB. Large files may take a moment to load.`
        );
      }

      setIsLoading(true);
      const reader = new FileReader();
      reader.onload = (e) => {
        // Use setTimeout to prevent blocking the UI during parsing
        setTimeout(() => {
          try {
            const content = e.target?.result as string;
            const parsed = JSON.parse(content) as FeatureCollection | Feature;

            // Normalize to FeatureCollection
            const fc: FeatureCollection =
              parsed.type === "FeatureCollection"
                ? parsed
                : { type: "FeatureCollection", features: [parsed] };

            setGeojson(fc);
            // Truncate JSON display for very large files to avoid performance issues
            const jsonStr = JSON.stringify(fc, null, 2);
            const truncatedJson =
              jsonStr.length > 500000
                ? jsonStr.substring(0, 500000) +
                  "\n\n... (truncated for display - file is too large to show in editor)"
                : jsonStr;
            setRawJson(truncatedJson);
            setError(null);
            setIsDirty(false);
            setIsLoading(false);

            renderGeoJSON(fc);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            setError(`Failed to parse file: ${msg}`);
            setGeojson(null);
            setRawJson("");
            setGeometries([]);
            setIsLoading(false);
          }
        }, 0);
      };
      reader.onerror = () => {
        setError("Failed to read file");
        setIsLoading(false);
      };
      reader.readAsText(file);
    },
    [renderGeoJSON]
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ── Update from raw JSON editor ────────────────────────────────────────────
  const handleJsonChange = (newJson: string) => {
    setRawJson(newJson);
    setIsDirty(true);

    try {
      const parsed = JSON.parse(newJson) as FeatureCollection | Feature;
      setError(null);

      const fc: FeatureCollection =
        parsed.type === "FeatureCollection"
          ? parsed
          : { type: "FeatureCollection", features: [parsed] };

      setGeojson(fc);
      renderGeoJSON(fc);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Invalid JSON: ${msg}`);
    }
  };

  // ── Export to file ─────────────────────────────────────────────────────────
  const exportToFile = () => {
    if (!geojson) return;

    const blob = new Blob([JSON.stringify(geojson, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `geojson-export-${new Date().toISOString().slice(0, 10)}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
    setIsDirty(false);
  };

  // ── Clear ──────────────────────────────────────────────────────────────────
  const clear = () => {
    const viewer = viewerRef.current;
    if (viewer && dataSourcRef.current) {
      viewer.dataSources.remove(dataSourcRef.current, true);
    }
    dataSourcRef.current = null;
    entitiesRef.current = [];
    setGeojson(null);
    setRawJson("");
    setGeometries([]);
    setError(null);
    setIsDirty(false);
  };

  // ── Toggle visibility ──────────────────────────────────────────────────────
  const toggleVisibility = (id: string) => {
    // Convert ID to index
    const index = parseInt(id, 10);
    const entity = entitiesRef.current[index];

    if (entity) {
      entity.show = !entity.show;
      const viewer = viewerRef.current;
      if (viewer) viewer.scene.requestRender();
    }

    setGeometries((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return { ...item, visible: !item.visible };
        }
        return item;
      })
    );
  };

  // ── Zoom to feature ───────────────────────────────────────────────────────
  const zoomToFeature = (feature: Feature) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    try {
      // Get coordinates from the feature
      let coords: [number, number][] = [];

      if (feature.geometry?.type === "Point") {
        coords = [feature.geometry.coordinates as [number, number]];
      } else if (feature.geometry?.type === "LineString") {
        coords = feature.geometry.coordinates as [number, number][];
      } else if (feature.geometry?.type === "Polygon") {
        coords = feature.geometry.coordinates[0] as [number, number][];
      } else if (feature.geometry?.type === "MultiPolygon") {
        coords = (feature.geometry.coordinates[0]?.[0] || []) as [number, number][];
      }

      if (coords.length === 0) return;

      // Convert to Cartesian3 and create bounding sphere
      const positions = coords.map((c) =>
        Cesium.Cartesian3.fromDegrees(c[0], c[1], 0)
      );
      const boundingSphere = Cesium.BoundingSphere.fromPoints(positions);

      if (boundingSphere) {
        viewer.camera.flyToBoundingSphere(boundingSphere, { duration: 0.8 });
      }
    } catch (err) {
      console.error("Zoom to feature failed:", err);
    }
  };

  // ── Cleanup on unmount ─────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      const viewer = viewerRef.current;
      if (viewer && dataSourcRef.current) {
        viewer.dataSources.remove(dataSourcRef.current, true);
      }
    };
  }, [viewerRef]);

  return (
    <div className="flex h-screen min-h-0 flex-col bg-gray-950">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 bg-gray-900 px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold text-white">GeoJSON Lab</h1>
          <p className="text-sm text-gray-400">
            {isLoading
              ? "Loading file…"
              : geojson
              ? `${geometries.length} feature(s) loaded`
              : "Import a .geojson file to get started"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".geojson,.json"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="rounded-lg bg-[#00c4a1] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#00b394] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? "Loading..." : "Import File"}
          </button>

          {geojson && (
            <>
              <button
                onClick={exportToFile}
                disabled={!geojson}
                className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 transition hover:bg-gray-800 disabled:opacity-40"
              >
                Export
              </button>

              <button
                onClick={clear}
                className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 transition hover:bg-gray-800"
              >
                Clear
              </button>
            </>
          )}

          <div className="mx-1 self-stretch border-l border-gray-700" />

          <TerrainToggle
            enabled={terrainEnabled}
            loading={terrainLoading}
            disabled={!ready}
            onToggle={toggleTerrain}
          />
        </div>
      </div>

      {/* Globe + editor */}
      <div className="relative min-h-0 flex-1">
        <div ref={containerRef} className="h-full w-full" />

        {/* Side panel */}
        {geojson && (
          <div className="absolute right-5 top-5 flex max-h-[88%] w-96 flex-col gap-3 overflow-hidden">
            {/* Features list */}
            <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-gray-700 bg-gray-900/95 text-sm shadow-xl">
              <div className="shrink-0 border-b border-gray-700 px-4 py-3">
                <h2 className="font-semibold text-white">Features</h2>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="p-3 space-y-2">
                  {geometries.map((item, i) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs text-gray-400">Feature {i + 1}</div>
                          <div className="mt-0.5 text-sm font-medium text-white truncate">
                            {item.feature.properties?.name ||
                              item.feature.geometry?.type ||
                              "Unknown"}
                          </div>
                          {item.feature.properties && (
                            <div className="mt-1 text-xs text-gray-500 truncate">
                              {Object.keys(item.feature.properties)
                                .slice(0, 2)
                                .join(", ")}
                              {Object.keys(item.feature.properties).length > 2 && "…"}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            onClick={() => toggleVisibility(item.id)}
                            title={item.visible ? "Hide" : "Show"}
                            className="rounded px-1.5 py-1 text-xs text-gray-400 hover:bg-gray-700 hover:text-white"
                          >
                            {item.visible ? "👁" : "🚫"}
                          </button>
                          <button
                            onClick={() => zoomToFeature(item.feature)}
                            title="Zoom to feature"
                            className="rounded px-1.5 py-1 text-xs text-gray-400 hover:bg-gray-700 hover:text-[#00c4a1]"
                          >
                            🔍
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* JSON editor */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-700 bg-gray-900/95 text-sm shadow-xl">
              <div className="flex shrink-0 items-center justify-between border-b border-gray-700 px-4 py-3">
                <h2 className="font-semibold text-white">Raw JSON</h2>
                {isDirty && (
                  <span className="text-xs text-yellow-400">● Unsaved</span>
                )}
              </div>
              <textarea
                value={rawJson}
                onChange={(e) => handleJsonChange(e.target.value)}
                className="min-h-0 flex-1 resize-none bg-gray-950 px-4 py-3 font-mono text-xs text-gray-300 placeholder-gray-600 focus:outline-none"
                placeholder="Edit GeoJSON here…"
                spellCheck="false"
              />
            </div>

            {/* Error */}
            {error && (
              <div className="rounded-xl border border-red-500/50 bg-red-950/30 px-4 py-3 text-xs text-red-400 shadow-xl">
                {error}
              </div>
            )}
          </div>
        )}

        {/* Empty state */}
        {!geojson && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="max-w-xs rounded-xl border border-gray-700 bg-gray-900/90 px-6 py-8 text-center">
              <div className="text-2xl">📄</div>
              <h2 className="mt-3 text-lg font-semibold text-white">
                Import a GeoJSON file
              </h2>
              <p className="mt-2 text-sm text-gray-400">
                Click the Import button in the header to load a .geojson or .json file.
                It will render on the globe and you can edit it live.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}