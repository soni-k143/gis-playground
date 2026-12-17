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
  if (viewer.scene.mode === Cesium.SceneMode.MORPHING) return;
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
  if (viewer.scene.mode === Cesium.SceneMode.MORPHING) return null;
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
  if (viewer.scene.mode === Cesium.SceneMode.MORPHING) return;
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

function pickEllipsoidLonLat(
  viewer: CesiumType.Viewer,
  Cesium: typeof CesiumType,
  px: number,
  py: number
): { lon: number; lat: number } | null {
  try {
    const cart = viewer.camera.pickEllipsoid(
      new Cesium.Cartesian2(px, py),
      viewer.scene.globe.ellipsoid
    );
    if (!cart) return null;
    const c = Cesium.Cartographic.fromCartesian(cart);
    return {
      lon: Cesium.Math.toDegrees(c.longitude),
      lat: Cesium.Math.toDegrees(c.latitude),
    };
  } catch {
    return null;
  }
}

export function getViewportBBox(
  viewer: CesiumType.Viewer,
  Cesium: typeof CesiumType
): [number, number, number, number] {
  if (viewer.scene.mode === Cesium.SceneMode.MORPHING) {
    return [-180, -85, 180, 85];
  }
  try {
    const canvas = viewer.scene.canvas;
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    const camHeight = viewer.camera.positionCartographic?.height ?? 1000000;

    // In 3D tilted view below 5,000 km altitude, computeViewRectangle includes far
    // horizon rays that make the rectangle look huge. Sample the inner 50% around
    // the screen center instead so the Small Map rectangle matches the real area.
    if (
      viewer.scene.mode === Cesium.SceneMode.SCENE3D &&
      camHeight < 5_000_000 &&
      w > 0 &&
      h > 0
    ) {
      const center =
        pickEllipsoidLonLat(viewer, Cesium, w * 0.5, h * 0.5) ??
        pickEllipsoidLonLat(viewer, Cesium, w * 0.5, h * 0.72);

      if (center) {
        const left = pickEllipsoidLonLat(viewer, Cesium, w * 0.25, h * 0.5);
        const right = pickEllipsoidLonLat(viewer, Cesium, w * 0.75, h * 0.5);
        const top = pickEllipsoidLonLat(viewer, Cesium, w * 0.5, h * 0.25);
        const bottom = pickEllipsoidLonLat(viewer, Cesium, w * 0.5, h * 0.75);

        const wrapDiff = (a: number, b: number) => {
          const d = Math.abs(a - b);
          return d > 180 ? 360 - d : d;
        };

        const cosLat = Math.max(0.2, Math.cos(Cesium.Math.toRadians(center.lat)));
        let lonSpan =
          left && right
            ? wrapDiff(right.lon, left.lon) * 2
            : (camHeight * 1.15 * (w / h)) / (111320 * cosLat);

        let latSpan: number;
        if (top && bottom) {
          latSpan = Math.abs(top.lat - bottom.lat) * 2;
        } else if (bottom) {
          latSpan = Math.abs(center.lat - bottom.lat) * 4;
        } else {
          latSpan = lonSpan * (h / w) * cosLat;
        }

        lonSpan = Math.max(0.0004, Math.min(180, lonSpan));
        latSpan = Math.max(0.0004, Math.min(140, latSpan));

        return [
          center.lon - lonSpan / 2,
          Math.max(-85, center.lat - latSpan / 2),
          center.lon + lonSpan / 2,
          Math.min(85, center.lat + latSpan / 2),
        ];
      }
    }

    const rect = viewer.camera.computeViewRectangle(viewer.scene.globe.ellipsoid);
    if (!rect) return [-180, -85, 180, 85];
    return [
      Cesium.Math.toDegrees(rect.west),
      Math.max(-85, Cesium.Math.toDegrees(rect.south)),
      Cesium.Math.toDegrees(rect.east),
      Math.min(85, Cesium.Math.toDegrees(rect.north)),
    ];
  } catch {
    return [-180, -85, 180, 85];
  }
}

const pinCache = new Map<string, string>();

/**
 * Generates a crisp SVG teardrop map pin marker (data URL) in any CSS color.
 * Cached by color + optional inner label character for fast reuse across tools.
 */
export function getMapPinDataUrl(colorHex: string, glyph?: string): string {
  const key = `${colorHex}:${glyph ?? ""}`;
  const cached = pinCache.get(key);
  if (cached) return cached;

  const safeColor = colorHex || "#2563eb";
  const inner = glyph
    ? `<text x="16" y="16" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="bold" fill="#0f172a">${glyph.slice(0, 2)}</text>`
    : `<circle cx="16" cy="13" r="4.5" fill="#ffffff"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42">
    <path d="M16 1C8.82 1 3 6.82 3 14c0 9.75 13 26 13 26s13-16.25 13-26C29 6.82 23.18 1 16 1z" fill="${safeColor}" stroke="#ffffff" stroke-width="2"/>
    ${glyph ? `<circle cx="16" cy="13" r="6.5" fill="#ffffff"/>${inner}` : inner}
  </svg>`;

  const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  pinCache.set(key, url);
  return url;
}

/**
 * Builds a Cesium BillboardGraphics config for a terrain-clamped teardrop pin
 * that never gets occluded beneath 3D terrain.
 */
export function createPinBillboard(
  Cesium: typeof CesiumType,
  colorHex: string,
  glyph?: string,
  scale = 1
): CesiumType.BillboardGraphics.ConstructorOptions {
  return {
    image: getMapPinDataUrl(colorHex, glyph),
    width: Math.round(28 * scale),
    height: Math.round(37 * scale),
    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
    disableDepthTestDistance: Number.POSITIVE_INFINITY,
  };
}

/**
 * Builds a terrain-clamped LabelGraphics config that stays readable above terrain.
 */
export function createClampedLabel(
  Cesium: typeof CesiumType,
  text: string,
  pixelOffsetY = -42
): CesiumType.LabelGraphics.ConstructorOptions {
  return {
    text,
    font: "bold 11px sans-serif",
    fillColor: Cesium.Color.WHITE,
    showBackground: true,
    backgroundColor: Cesium.Color.BLACK.withAlpha(0.75),
    pixelOffset: new Cesium.Cartesian2(0, pixelOffsetY),
    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
    disableDepthTestDistance: Number.POSITIVE_INFINITY,
  };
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
