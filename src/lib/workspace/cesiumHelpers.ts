import type * as CesiumType from "cesium";

export interface CameraExtent {
  lon: number;
  lat: number;
  height: number;
  heading: number;
  pitch: number;
  roll: number;
}

export const INDIA_EXTENT = {
  west: 68.1,
  south: 6.5,
  east: 97.4,
  north: 35.7,
};

/**
 * Picks a geographic [lon, lat, height] on the globe using pickPosition when
 * depth picking is supported (3D terrain), falling back to ellipsoid pick (2D/flat).
 */
export function pickGlobePoint(
  viewer: CesiumType.Viewer,
  Cesium: typeof CesiumType,
  screenPos: CesiumType.Cartesian2
): { cartesian: CesiumType.Cartesian3; lon: number; lat: number; height: number } | null {
  const scene = viewer.scene;
  let cartesian: CesiumType.Cartesian3 | undefined;

  if (scene.mode === Cesium.SceneMode.SCENE3D && scene.pickPositionSupported) {
    const picked = scene.pickPosition(screenPos);
    if (picked && Cesium.Cartesian3.magnitude(picked) > 1000) {
      cartesian = picked;
    }
  }
  if (!cartesian) {
    cartesian = viewer.camera.pickEllipsoid(screenPos, scene.globe.ellipsoid) ?? undefined;
  }
  if (!cartesian) return null;

  const carto = Cesium.Cartographic.fromCartesian(cartesian);
  return {
    cartesian,
    lon: Cesium.Math.toDegrees(carto.longitude),
    lat: Cesium.Math.toDegrees(carto.latitude),
    height: Number.isFinite(carto.height) ? carto.height : 0,
  };
}

/**
 * Samples terrain elevations in safe chunks. Returns 0 when running on flat
 * EllipsoidTerrainProvider so terrain-dependent tools still work cleanly without Ion.
 */
export async function sampleTerrainSafe(
  viewer: CesiumType.Viewer,
  Cesium: typeof CesiumType,
  lonLatPoints: [number, number][]
): Promise<number[]> {
  if (lonLatPoints.length === 0) return [];

  const provider = viewer.terrainProvider;
  if (provider instanceof Cesium.EllipsoidTerrainProvider) {
    return lonLatPoints.map(() => 0);
  }

  const results: number[] = [];
  const CHUNK_SIZE = 250;

  for (let i = 0; i < lonLatPoints.length; i += CHUNK_SIZE) {
    const slice = lonLatPoints.slice(i, i + CHUNK_SIZE);
    const cartographics = slice.map(([lon, lat]) => Cesium.Cartographic.fromDegrees(lon, lat));
    try {
      const updated = await Cesium.sampleTerrainMostDetailed(provider, cartographics);
      for (const c of updated) {
        results.push(Number.isFinite(c.height) ? c.height : 0);
      }
    } catch {
      for (const c of cartographics) {
        const h = viewer.scene.globe.getHeight(c);
        results.push(h !== undefined && Number.isFinite(h) ? h : 0);
      }
    }
  }

  return results;
}

export function flyToIndia(viewer: CesiumType.Viewer, Cesium: typeof CesiumType) {
  viewer.camera.flyTo({
    destination: Cesium.Rectangle.fromDegrees(
      INDIA_EXTENT.west,
      INDIA_EXTENT.south,
      INDIA_EXTENT.east,
      INDIA_EXTENT.north
    ),
    duration: 1.2,
  });
}

export function resetHeadingToNorth(viewer: CesiumType.Viewer, Cesium: typeof CesiumType) {
  const cam = viewer.camera;
  cam.flyTo({
    destination: cam.positionWC.clone(),
    orientation: {
      heading: 0,
      pitch: cam.pitch,
      roll: 0,
    },
    duration: 0.6,
  });
  // Ensure 2D/3D render updates
  viewer.scene.requestRender();
}

export function zoomCamera(
  viewer: CesiumType.Viewer,
  direction: "in" | "out"
) {
  const cam = viewer.camera;
  const carto = cam.positionCartographic;
  const height = Math.max(carto ? carto.height : 100_000, 100);
  const amount = direction === "in" ? height * 0.35 : height * 0.55;

  if (direction === "in") cam.zoomIn(amount);
  else cam.zoomOut(amount);
  viewer.scene.requestRender();
}

export function captureCameraExtent(
  viewer: CesiumType.Viewer,
  Cesium: typeof CesiumType
): CameraExtent | null {
  const carto = viewer.camera.positionCartographic;
  if (!carto) return null;
  return {
    lon: Cesium.Math.toDegrees(carto.longitude),
    lat: Cesium.Math.toDegrees(carto.latitude),
    height: Math.max(carto.height, 50),
    heading: viewer.camera.heading,
    pitch: viewer.camera.pitch,
    roll: viewer.camera.roll,
  };
}

export function flyToExtent(
  viewer: CesiumType.Viewer,
  Cesium: typeof CesiumType,
  extent: CameraExtent
) {
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(extent.lon, extent.lat, extent.height),
    orientation: {
      heading: extent.heading,
      pitch: extent.pitch,
      roll: extent.roll,
    },
    duration: 0.7,
  });
}

export function getViewportBBox(
  viewer: CesiumType.Viewer,
  Cesium: typeof CesiumType
): [number, number, number, number] {
  const rect = viewer.camera.computeViewRectangle(viewer.scene.globe.ellipsoid);
  if (!rect) return [-180, -85, 180, 85];
  return [
    Cesium.Math.toDegrees(rect.west),
    Cesium.Math.toDegrees(rect.south),
    Cesium.Math.toDegrees(rect.east),
    Cesium.Math.toDegrees(rect.north),
  ];
}

export function formatDMS(deg: number, isLat: boolean): string {
  const hemi = isLat ? (deg >= 0 ? "N" : "S") : deg >= 0 ? "E" : "W";
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = (mFloat - m) * 60;
  return `${d}° ${m}' ${s.toFixed(2)}" ${hemi}`;
}
