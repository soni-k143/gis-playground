"use client";

import React, { useRef, useState } from "react";
import {
  Layers,
  Search,
  Folder,
  FolderOpen,
  Crosshair,
  Eye,
  EyeOff,
  GripVertical,
  Trash2,
  Upload,
} from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

export default function LayersTreePanel() {
  const {
    viewerRef,
    cesiumRef,
    flyToEntities,
    setLayerEntitiesVisible,
    dataSourcesRef,
    goHomeIndia,
  } = useWorkspace();

  const layerGroups = useWorkspaceStore((s) => s.layerGroups);
  const layers = useWorkspaceStore((s) => s.layers);
  const toggleGroupExpanded = useWorkspaceStore((s) => s.toggleGroupExpanded);
  const toggleLayerVisible = useWorkspaceStore((s) => s.toggleLayerVisible);
  const toggleGroupVisible = useWorkspaceStore((s) => s.toggleGroupVisible);
  const setLayerOpacity = useWorkspaceStore((s) => s.setLayerOpacity);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const reorderOrMoveLayer = useWorkspaceStore((s) => s.reorderOrMoveLayer);
  const clearUserLayers = useWorkspaceStore((s) => s.clearUserLayers);
  const setGridVisible = useWorkspaceStore((s) => s.setGridVisible);

  const [query, setQuery] = useState("");
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [opacityLayerId, setOpacityLayerId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const q = query.trim().toLowerCase();

  const handleToggleLayer = (layerId: string) => {
    const target = layers.find((l) => l.id === layerId);
    if (!target) return;
    const nextVis = !target.visible;
    toggleLayerVisible(layerId);

    const viewer = viewerRef.current;
    if (!viewer) return;

    if (target.kind === "basemap") {
      const base = viewer.imageryLayers.get(0);
      if (base) base.show = nextVis;
      viewer.scene.requestRender();
    } else if (target.dataSourceId) {
      const ds = dataSourcesRef.current.get(target.dataSourceId);
      if (ds) ds.show = nextVis;
      viewer.scene.requestRender();
    } else if (target.entityIds.length > 0) {
      setLayerEntitiesVisible(target.entityIds, nextVis);
    }
  };

  const handleToggleGroup = (groupId: string) => {
    const groupLayers = layers.filter((l) => l.groupId === groupId);
    const anyVisible = groupLayers.some((l) => l.visible);
    const nextVis = !anyVisible;
    toggleGroupVisible(groupId);

    const viewer = viewerRef.current;
    if (!viewer) return;
    for (const l of groupLayers) {
      if (l.kind === "basemap") {
        const base = viewer.imageryLayers.get(0);
        if (base) base.show = nextVis;
      } else if (l.dataSourceId) {
        const ds = dataSourcesRef.current.get(l.dataSourceId);
        if (ds) ds.show = nextVis;
      } else if (l.entityIds.length > 0) {
        setLayerEntitiesVisible(l.entityIds, nextVis);
      }
    }
    viewer.scene.requestRender();
  };

  const handleZoomLayer = (layerId: string) => {
    const target = layers.find((l) => l.id === layerId);
    if (!target) return;
    const viewer = viewerRef.current;
    if (!viewer) return;

    if (target.dataSourceId) {
      const ds = dataSourcesRef.current.get(target.dataSourceId);
      if (ds) {
        viewer.flyTo(ds, { duration: 1 });
        return;
      }
    }
    if (target.entityIds.length > 0) {
      flyToEntities(target.entityIds);
    } else {
      goHomeIndia();
    }
  };

  const handleZoomGroup = (groupId: string) => {
    const groupLayers = layers.filter((l) => l.groupId === groupId);
    const ids = groupLayers.flatMap((l) => l.entityIds);
    if (ids.length > 0) flyToEntities(ids);
    else goHomeIndia();
  };

  const handleDeleteLayer = (layerId: string) => {
    const target = layers.find((l) => l.id === layerId);
    if (!target || target.kind === "basemap" || target.kind === "grid") return;

    const viewer = viewerRef.current;
    if (viewer) {
      if (target.dataSourceId) {
        const ds = dataSourcesRef.current.get(target.dataSourceId);
        if (ds) {
          viewer.dataSources.remove(ds, true);
          dataSourcesRef.current.delete(target.dataSourceId);
        }
      }
      for (const eid of target.entityIds) {
        viewer.entities.removeById(eid);
      }
      viewer.scene.requestRender();
    }
    removeLayer(layerId);
  };

  const handleGeoJSONUpload = async (file: File) => {
    setUploadError(null);
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const dsId = `geojson-${Date.now()}`;
      const ds = await Cesium.GeoJsonDataSource.load(parsed, {
        fill: Cesium.Color.fromCssColorString("#00c4a1").withAlpha(0.35),
        stroke: Cesium.Color.fromCssColorString("#00c4a1"),
        strokeWidth: 3,
        clampToGround: true,
      });
      dataSourcesRef.current.set(dsId, ds);
      viewer.dataSources.add(ds);
      viewer.flyTo(ds, { duration: 1 });

      addLayer({
        id: dsId,
        groupId: "drawings",
        name: file.name,
        kind: "geojson",
        visible: true,
        opacity: 1,
        entityIds: [],
        dataSourceId: dsId,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Invalid GeoJSON file");
    }
  };

  const handleReset = () => {
    const viewer = viewerRef.current;
    if (viewer) {
      const base = viewer.imageryLayers.get(0);
      if (base) {
        base.show = true;
        base.alpha = 1;
      }
      for (const l of layers) {
        if (l.kind === "basemap" || l.kind === "grid") continue;
        if (l.dataSourceId) {
          const ds = dataSourcesRef.current.get(l.dataSourceId);
          if (ds) viewer.dataSources.remove(ds, true);
          dataSourcesRef.current.delete(l.dataSourceId);
        }
        for (const eid of l.entityIds) {
          viewer.entities.removeById(eid);
        }
      }
      viewer.scene.requestRender();
    }
    setGridVisible(true);
    clearUserLayers();
    setQuery("");
  };

  return (
    <FeatureCardShell
      title="LAYER CONTROL"
      subtitle="Manage map layers and groups"
      icon={<Layers className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Layers"
    >
      {/* Search bar matching screenshot */}
      <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#122036] px-3 py-2 text-slate-100">
        <Search className="h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search layers or groups..."
          className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-400 outline-none"
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500">
          Drag a handle to reorder. Drop on another layer to join its group.
        </p>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-100"
        >
          <Upload className="h-3 w-3" />
          GeoJSON
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".geojson,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleGeoJSONUpload(f);
            e.target.value = "";
          }}
        />
      </div>

      {uploadError && (
        <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
          {uploadError}
        </p>
      )}

      {/* Groups Tree */}
      <div className="space-y-2">
        {layerGroups.map((group) => {
          const groupLayers = layers.filter((l) => {
            if (l.groupId !== group.id) return false;
            if (!q) return true;
            return (
              l.name.toLowerCase().includes(q) ||
              group.name.toLowerCase().includes(q)
            );
          });

          if (q && groupLayers.length === 0 && !group.name.toLowerCase().includes(q)) {
            return null;
          }

          const anyVisible = groupLayers.some((l) => l.visible);

          return (
            <div
              key={group.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragLayerId) {
                  reorderOrMoveLayer(dragLayerId, "", group.id);
                  setDragLayerId(null);
                }
              }}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleGroupExpanded(group.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  {group.expanded ? (
                    <FolderOpen className="h-4 w-4 shrink-0 text-amber-500" />
                  ) : (
                    <Folder className="h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  <span className="truncate text-xs font-bold tracking-wide text-slate-800">
                    {group.name}
                  </span>
                </button>

                <div className="flex items-center gap-2 text-slate-600">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {groupLayers.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleZoomGroup(group.id)}
                    title="Zoom to group"
                    className="rounded p-1 hover:bg-slate-200/70"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleGroup(group.id)}
                    title="Toggle group visibility"
                    className="rounded p-1 hover:bg-slate-200/70"
                  >
                    {anyVisible ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </button>
                </div>
              </div>

              {group.expanded && (
                <div className="mt-2 space-y-1.5 border-l-2 border-slate-200 pl-2.5">
                  {groupLayers.length === 0 ? (
                    <p className="py-1 text-[11px] italic text-slate-400">
                      No layers in this group
                    </p>
                  ) : (
                    groupLayers.map((layer) => (
                      <div
                        key={layer.id}
                        draggable
                        onDragStart={() => setDragLayerId(layer.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.stopPropagation();
                          if (dragLayerId && dragLayerId !== layer.id) {
                            reorderOrMoveLayer(dragLayerId, layer.id, group.id);
                          }
                          setDragLayerId(null);
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-slate-400" />
                            <span className="truncate font-medium text-slate-800">
                              {layer.name}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1 text-slate-600">
                            <button
                              type="button"
                              onClick={() => handleZoomLayer(layer.id)}
                              title="Zoom to layer"
                              className="rounded p-1 hover:bg-slate-100"
                            >
                              <Crosshair className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleLayer(layer.id)}
                              title="Toggle visibility"
                              className="rounded p-1 hover:bg-slate-100"
                            >
                              {layer.visible ? (
                                <Eye className="h-3.5 w-3.5" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setOpacityLayerId(
                                  opacityLayerId === layer.id ? null : layer.id
                                )
                              }
                              title="Layer opacity"
                              className="rounded px-1.5 py-0.5 text-[10px] font-semibold hover:bg-slate-100"
                            >
                              {Math.round(layer.opacity * 100)}%
                            </button>
                            {layer.kind !== "basemap" && layer.kind !== "grid" && (
                              <button
                                type="button"
                                onClick={() => handleDeleteLayer(layer.id)}
                                title="Remove layer"
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {opacityLayerId === layer.id && (
                          <div className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-1.5">
                            <span className="text-[10px] text-slate-500">Opacity</span>
                            <input
                              type="range"
                              min={0.1}
                              max={1}
                              step={0.05}
                              value={layer.opacity}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setLayerOpacity(layer.id, val);
                                if (layer.kind === "basemap" && viewerRef.current) {
                                  const base = viewerRef.current.imageryLayers.get(0);
                                  if (base) base.alpha = val;
                                  viewerRef.current.scene.requestRender();
                                }
                              }}
                              className="flex-1 accent-cyan-600"
                            />
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </FeatureCardShell>
  );
}
