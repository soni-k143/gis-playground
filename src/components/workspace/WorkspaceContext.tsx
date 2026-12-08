"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef } from "react";
import type * as CesiumType from "cesium";
import { useCesiumViewer } from "@/src/hooks/Usecesiumviewer";
import {
  captureCameraExtent,
  flyToExtent,
  flyToIndia,
  getViewportBBox,
  INDIA_EXTENT,
  pickGlobePoint,
  resetHeadingToNorth,
  zoomCamera,
} from "@/src/lib/workspace/cesiumHelpers";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

export interface WorkspaceContextValue {
  containerRef: React.RefObject<HTMLDivElement | null>;
  viewerRef: React.RefObject<CesiumType.Viewer | null>;
  cesiumRef: React.RefObject<typeof CesiumType | null>;
  ready: boolean;
  toggleTerrain: () => void;
  /** Registers entity IDs under a feature key so feature Reset removes only its own entities. */
  registerEntities: (featureKey: string, ids: string[]) => void;
  clearFeatureEntities: (featureKey: string) => void;
  flyToEntities: (ids: string[]) => void;
  setLayerEntitiesVisible: (ids: string[], visible: boolean) => void;
  dataSourcesRef: React.RefObject<Map<string, CesiumType.DataSource>>;
  /** Global quick actions */
  goHomeIndia: () => void;
  goNorth: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  toggle2D3D: () => void;
  prevView: () => void;
  nextView: () => void;
  clearAllMap: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const {
    containerRef,
    viewerRef,
    cesiumRef,
    ready,
    terrainEnabled,
    terrainLoading,
    toggleTerrain,
  } = useCesiumViewer({
    initialDestination: { longitude: 78.9629, latitude: 20.5937, height: 3500000 },
    viewerOptions: {
      contextOptions: {
        webgl: { preserveDrawingBuffer: true },
      },
    },
  });

  const featureEntitiesRef = useRef<Map<string, Set<string>>>(new Map());
  const gridEntityIdsRef = useRef<string[]>([]);
  const dataSourcesRef = useRef<Map<string, CesiumType.DataSource>>(new Map());

  const setTerrainState = useWorkspaceStore((s) => s.setTerrainState);
  const gridVisible = useWorkspaceStore((s) => s.gridVisible);
  const exaggeration = useWorkspaceStore((s) => s.exaggeration);
  const almanacLighting = useWorkspaceStore((s) => s.almanacLighting);
  const clearAllEpoch = useWorkspaceStore((s) => s.clearAllEpoch);

  useEffect(() => {
    setTerrainState(terrainEnabled, terrainLoading);
  }, [terrainEnabled, terrainLoading, setTerrainState]);

  // Build Latitude / Longitude Graticule grid once ready
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!ready || !viewer || !Cesium) return;

    const ids: string[] = [];
    const color = Cesium.Color.BLACK.withAlpha(0.45);
    const majorColor = Cesium.Color.BLACK.withAlpha(0.75);

    // Meridians every 30 deg, equator/prime meridian thicker
    for (let lon = -180; lon < 180; lon += 30) {
      const positions: CesiumType.Cartesian3[] = [];
      for (let lat = -80; lat <= 80; lat += 5) {
        positions.push(Cesium.Cartesian3.fromDegrees(lon, lat));
      }
      const id = `graticule-lon-${lon}`;
      ids.push(id);
      viewer.entities.add({
        id,
        polyline: {
          positions,
          width: lon === 0 ? 3 : 1,
          material: lon === 0 ? majorColor : color,
        },
        show: useWorkspaceStore.getState().gridVisible,
      });
    }

    // Parallels every 30 deg
    for (let lat = -60; lat <= 60; lat += 30) {
      const positions: CesiumType.Cartesian3[] = [];
      for (let lon = -180; lon <= 180; lon += 5) {
        positions.push(Cesium.Cartesian3.fromDegrees(lon, lat));
      }
      const id = `graticule-lat-${lat}`;
      ids.push(id);
      viewer.entities.add({
        id,
        polyline: {
          positions,
          width: lat === 0 ? 3 : 1,
          material: lat === 0 ? majorColor : color,
        },
        show: useWorkspaceStore.getState().gridVisible,
      });
    }

    gridEntityIdsRef.current = ids;
    viewer.scene.requestRender();

    return () => {
      for (const id of ids) {
        viewer.entities.removeById(id);
      }
      gridEntityIdsRef.current = [];
    };
  }, [ready, viewerRef, cesiumRef]);

  // Sync grid visibility
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    for (const id of gridEntityIdsRef.current) {
      const ent = viewer.entities.getById(id);
      if (ent) ent.show = gridVisible;
    }
    viewer.scene.requestRender();
  }, [ready, gridVisible, viewerRef]);

  // Sync vertical exaggeration
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    const sceneAny = viewer.scene as unknown as { verticalExaggeration?: number };
    if ("verticalExaggeration" in sceneAny) {
      sceneAny.verticalExaggeration = exaggeration;
    }
    viewer.scene.requestRender();
  }, [ready, exaggeration, viewerRef]);

  // Sync globe solar lighting
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    viewer.scene.globe.enableLighting = almanacLighting;
    viewer.scene.requestRender();
  }, [ready, almanacLighting, viewerRef]);

  // Camera telemetry + 5-extent history tracker
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!ready || !viewer || !Cesium) return;

    const recordState = () => {
      const store = useWorkspaceStore.getState();
      const extent = captureCameraExtent(viewer, Cesium);
      if (extent) {
        const bbox = getViewportBBox(viewer, Cesium);
        store.setCameraTelemetry({
          headingDeg: (Cesium.Math.toDegrees(extent.heading) + 360) % 360,
          pitchDeg: Cesium.Math.toDegrees(extent.pitch),
          center: { lon: extent.lon, lat: extent.lat, height: extent.height },
          bbox,
        });
        if (store.isNavigatingHistory) {
          store.setIsNavigatingHistory(false);
        } else {
          store.pushViewExtent(extent);
        }
      }
    };

    recordState();
    const removeMoveEnd = viewer.camera.moveEnd.addEventListener(recordState);
    const removeChanged = viewer.camera.changed.addEventListener(() => {
      const extent = captureCameraExtent(viewer, Cesium);
      if (!extent) return;
      useWorkspaceStore.getState().setCameraTelemetry({
        headingDeg: (Cesium.Math.toDegrees(extent.heading) + 360) % 360,
        pitchDeg: Cesium.Math.toDegrees(extent.pitch),
        center: { lon: extent.lon, lat: extent.lat, height: extent.height },
        bbox: getViewportBBox(viewer, Cesium),
      });
    });

    return () => {
      removeMoveEnd();
      removeChanged();
    };
  }, [ready, viewerRef, cesiumRef]);

  // Single global ScreenSpaceEventHandler routed through store.activeInteraction
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!ready || !viewer || !Cesium) return;

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

    handler.setInputAction((click: { position: CesiumType.Cartesian2 }) => {
      const interaction = useWorkspaceStore.getState().activeInteraction;
      if (!interaction?.onLeftClick) return;
      const pt = pickGlobePoint(viewer, Cesium, click.position);
      if (pt) {
        interaction.onLeftClick({ lon: pt.lon, lat: pt.lat, height: pt.height });
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    handler.setInputAction((move: { endPosition: CesiumType.Cartesian2 }) => {
      const interaction = useWorkspaceStore.getState().activeInteraction;
      if (!interaction?.onMouseMove) return;
      const pt = pickGlobePoint(viewer, Cesium, move.endPosition);
      if (pt) {
        interaction.onMouseMove({ lon: pt.lon, lat: pt.lat, height: pt.height });
      }
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    handler.setInputAction((dbl: { position: CesiumType.Cartesian2 }) => {
      const interaction = useWorkspaceStore.getState().activeInteraction;
      if (!interaction?.onDoubleClick) return;
      const pt = pickGlobePoint(viewer, Cesium, dbl.position);
      if (pt) {
        interaction.onDoubleClick({ lon: pt.lon, lat: pt.lat, height: pt.height });
      }
    }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

    handler.setInputAction(() => {
      const interaction = useWorkspaceStore.getState().activeInteraction;
      interaction?.onRightClick?.();
    }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);

    return () => {
      handler.destroy();
    };
  }, [ready, viewerRef, cesiumRef]);

  const registerEntities = useCallback((featureKey: string, ids: string[]) => {
    let set = featureEntitiesRef.current.get(featureKey);
    if (!set) {
      set = new Set();
      featureEntitiesRef.current.set(featureKey, set);
    }
    for (const id of ids) set.add(id);
  }, []);

  const clearFeatureEntities = useCallback(
    (featureKey: string) => {
      const viewer = viewerRef.current;
      const set = featureEntitiesRef.current.get(featureKey);
      if (viewer && set) {
        for (const id of set) {
          viewer.entities.removeById(id);
        }
        viewer.scene.requestRender();
      }
      featureEntitiesRef.current.delete(featureKey);
    },
    [viewerRef]
  );

  const flyToEntities = useCallback(
    (ids: string[]) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium) return;
      const targets = ids
        .map((id) => viewer.entities.getById(id))
        .filter((e): e is CesiumType.Entity => Boolean(e));
      if (targets.length > 0) {
        viewer.flyTo(targets, { duration: 1.0 });
      } else {
        viewer.camera.flyTo({
          destination: Cesium.Rectangle.fromDegrees(
            INDIA_EXTENT.west,
            INDIA_EXTENT.south,
            INDIA_EXTENT.east,
            INDIA_EXTENT.north
          ),
        });
      }
    },
    [viewerRef, cesiumRef]
  );

  const setLayerEntitiesVisible = useCallback(
    (ids: string[], visible: boolean) => {
      const viewer = viewerRef.current;
      if (!viewer) return;
      for (const id of ids) {
        const ent = viewer.entities.getById(id);
        if (ent) ent.show = visible;
      }
      viewer.scene.requestRender();
    },
    [viewerRef]
  );

  // Global Clear All listener
  useEffect(() => {
    if (clearAllEpoch === 0) return;
    const viewer = viewerRef.current;
    if (!viewer) return;

    // Remove all tracked feature entities (keep graticule)
    for (const [key, ids] of featureEntitiesRef.current.entries()) {
      for (const id of ids) {
        viewer.entities.removeById(id);
      }
      featureEntitiesRef.current.delete(key);
    }

    // Remove imported GeoJSON dataSources
    for (const ds of dataSourcesRef.current.values()) {
      viewer.dataSources.remove(ds, true);
    }
    dataSourcesRef.current.clear();

    // Clear any contour globe material
    viewer.scene.globe.material = undefined;
    viewer.camera.lookAtTransform(
      cesiumRef.current?.Matrix4.IDENTITY ?? ({} as CesiumType.Matrix4)
    );
    viewer.scene.requestRender();
  }, [clearAllEpoch, viewerRef, cesiumRef]);

  const goHomeIndia = useCallback(() => {
    if (viewerRef.current && cesiumRef.current) {
      flyToIndia(viewerRef.current, cesiumRef.current);
    }
  }, [viewerRef, cesiumRef]);

  const goNorth = useCallback(() => {
    if (viewerRef.current && cesiumRef.current) {
      resetHeadingToNorth(viewerRef.current, cesiumRef.current);
    }
  }, [viewerRef, cesiumRef]);

  const zoomIn = useCallback(() => {
    if (viewerRef.current) {
      zoomCamera(viewerRef.current, "in");
    }
  }, [viewerRef]);

  const zoomOut = useCallback(() => {
    if (viewerRef.current) {
      zoomCamera(viewerRef.current, "out");
    }
  }, [viewerRef]);

  const toggle2D3D = useCallback(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;
    const current = useWorkspaceStore.getState().sceneMode;
    const next = current === "3D" ? "2D" : "3D";
    if (next === "2D") {
      viewer.scene.morphTo2D(0.8);
    } else {
      viewer.scene.morphTo3D(0.8);
    }
    useWorkspaceStore.getState().setSceneMode(next);
    viewer.scene.requestRender();
  }, [viewerRef, cesiumRef]);

  const prevView = useCallback(() => {
    const ext = useWorkspaceStore.getState().stepPrevView();
    if (ext && viewerRef.current && cesiumRef.current) {
      flyToExtent(viewerRef.current, cesiumRef.current, ext);
    }
  }, [viewerRef, cesiumRef]);

  const nextView = useCallback(() => {
    const ext = useWorkspaceStore.getState().stepNextView();
    if (ext && viewerRef.current && cesiumRef.current) {
      flyToExtent(viewerRef.current, cesiumRef.current, ext);
    }
  }, [viewerRef, cesiumRef]);

  const clearAllMap = useCallback(() => {
    useWorkspaceStore.getState().triggerClearAll();
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        containerRef,
        viewerRef,
        cesiumRef,
        ready,
        toggleTerrain,
        registerEntities,
        clearFeatureEntities,
        flyToEntities,
        setLayerEntitiesVisible,
        dataSourcesRef,
        goHomeIndia,
        goNorth,
        zoomIn,
        zoomOut,
        toggle2D3D,
        prevView,
        nextView,
        clearAllMap,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}
