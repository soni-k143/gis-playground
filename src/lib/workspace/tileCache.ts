/**
 * Shared WebMercator slippy-tile math and LRU tile image cache used by both
 * the Small Map regional overview inset and the Optical Magnifier lens.
 */

const TILE_SIZE = 256;
const MAX_MERCATOR_LAT = 85.05112878;
const MAX_CACHE_ENTRIES = 260;

export interface CachedTile {
  key: string;
  url: string;
  img: HTMLImageElement;
  status: "loading" | "ready" | "error";
  lastUsed: number;
}

const tileCache = new Map<string, CachedTile>();
let useCounter = 0;

/** Wrap longitude into [-180, 180]. */
export function wrapLon(lon: number): number {
  let l = ((lon + 180) % 360 + 360) % 360 - 180;
  if (l === -180 && lon > 0) l = 180;
  return l;
}

/** Shortest signed longitudinal delta (a - b) in [-180, 180]. */
export function wrapDeltaLon(a: number, b: number): number {
  return wrapLon(a - b);
}

/** Convert longitude in degrees to WebMercator world pixel X at `zoom`. */
export function lonToWorldPx(lon: number, zoom: number): number {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  return ((lon + 180) / 360) * scale;
}

/** Convert latitude in degrees to WebMercator world pixel Y at `zoom`. */
export function latToWorldPx(lat: number, zoom: number): number {
  const clamped = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  const rad = (clamped * Math.PI) / 180;
  const mercN =
    (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
  const scale = TILE_SIZE * Math.pow(2, zoom);
  return mercN * scale;
}

/** Convert WebMercator world pixel X at `zoom` back to longitude in degrees. */
export function worldPxToLon(px: number, zoom: number): number {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  return wrapLon((px / scale) * 360 - 180);
}

/** Convert WebMercator world pixel Y at `zoom` back to latitude in degrees. */
export function worldPxToLat(py: number, zoom: number): number {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedPy = Math.max(0, Math.min(scale, py));
  const n = Math.PI - (2 * Math.PI * clampedPy) / scale;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function getEsriTileUrl(z: number, x: number, y: number): string {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
}

function evictIfNeeded(): void {
  if (tileCache.size <= MAX_CACHE_ENTRIES) return;
  let oldestKey: string | null = null;
  let oldestTick = Infinity;
  for (const [k, entry] of tileCache.entries()) {
    if (entry.lastUsed < oldestTick) {
      oldestTick = entry.lastUsed;
      oldestKey = k;
    }
  }
  if (oldestKey) {
    tileCache.delete(oldestKey);
  }
}

/**
 * Fetch or retrieve a cached WebMercator tile. Calls `onLoad` when an
 * in-flight tile transitions to ready so the canvas can repaint.
 */
export function getOrFetchTile(
  z: number,
  tx: number,
  ty: number,
  onLoad?: () => void
): CachedTile | null {
  const numTiles = Math.pow(2, z);
  if (ty < 0 || ty >= numTiles) return null;
  const wrappedX = ((tx % numTiles) + numTiles) % numTiles;
  const key = `esri:${z}/${wrappedX}/${ty}`;

  const existing = tileCache.get(key);
  if (existing) {
    existing.lastUsed = ++useCounter;
    return existing;
  }

  const url = getEsriTileUrl(z, wrappedX, ty);
  const img = new Image();
  img.crossOrigin = "anonymous";

  const entry: CachedTile = {
    key,
    url,
    img,
    status: "loading",
    lastUsed: ++useCounter,
  };

  tileCache.set(key, entry);
  evictIfNeeded();

  img.onload = () => {
    entry.status = "ready";
    onLoad?.();
  };
  img.onerror = () => {
    entry.status = "error";
  };
  img.src = url;

  return entry;
}

/**
 * Draw an already-ready ancestor tile cropped to cover `(z, tx, ty)` so
 * zoom transitions or uncached tiles show a smooth parent fallback instead of gaps.
 */
function drawAncestorFallback(
  ctx: CanvasRenderingContext2D,
  z: number,
  tx: number,
  ty: number,
  destX: number,
  destY: number,
  destW: number,
  destH: number
): boolean {
  const numAtZ = Math.pow(2, z);
  const wrappedX = ((tx % numAtZ) + numAtZ) % numAtZ;

  for (let deltaZ = 1; deltaZ <= Math.min(4, z); deltaZ++) {
    const pz = z - deltaZ;
    const factor = Math.pow(2, deltaZ);
    const px = Math.floor(wrappedX / factor);
    const py = Math.floor(ty / factor);
    const pKey = `esri:${pz}/${px}/${py}`;
    const pEntry = tileCache.get(pKey);
    if (pEntry && pEntry.status === "ready") {
      pEntry.lastUsed = ++useCounter;
      const subW = TILE_SIZE / factor;
      const subH = TILE_SIZE / factor;
      const sx = (wrappedX % factor) * subW;
      const sy = (ty % factor) * subH;
      ctx.drawImage(pEntry.img, sx, sy, subW, subH, destX, destY, destW, destH);
      return true;
    }
  }
  return false;
}

export interface RenderSlippyOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  centerLon: number;
  centerLat: number;
  tileZoom: number;
  /** Scale multiplier applied around `tileZoom` native pixels (default 1). */
  tileScale?: number;
  /** Rotation angle in radians around the canvas center (default 0). */
  rotationRad?: number;
  /** Skip background clear if caller pre-painted a fallback canvas crop. */
  preserveBackground?: boolean;
  onTileReady?: () => void;
}

/**
 * Render WebMercator satellite tiles onto a 2D canvas centered at
 * `(centerLon, centerLat)` with optional fractional scaling and rotation.
 * Returns `true` if all visible tiles were already cached and painted.
 */
export function renderSlippyTiles({
  ctx,
  width,
  height,
  centerLon,
  centerLat,
  tileZoom,
  tileScale = 1,
  rotationRad = 0,
  preserveBackground = false,
  onTileReady,
}: RenderSlippyOptions): boolean {
  const z = Math.max(1, Math.min(18, Math.round(tileZoom)));
  const numTiles = Math.pow(2, z);
  const centerWx = lonToWorldPx(centerLon, z);
  const centerWy = latToWorldPx(centerLat, z);

  // Bounding radius in canvas pixels needed to cover rotated rectangle
  const halfDiag = Math.hypot(width, height) / 2;
  const worldHalfSpan = halfDiag / Math.max(tileScale, 0.25);

  const minTileX = Math.floor((centerWx - worldHalfSpan) / TILE_SIZE);
  const maxTileX = Math.floor((centerWx + worldHalfSpan) / TILE_SIZE);
  const minTileY = Math.max(0, Math.floor((centerWy - worldHalfSpan) / TILE_SIZE));
  const maxTileY = Math.min(
    numTiles - 1,
    Math.floor((centerWy + worldHalfSpan) / TILE_SIZE)
  );

  if (!preserveBackground) {
    ctx.fillStyle = "#0b1628";
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();
  ctx.translate(width / 2, height / 2);
  if (rotationRad !== 0) {
    ctx.rotate(rotationRad);
  }
  if (tileScale !== 1) {
    ctx.scale(tileScale, tileScale);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  let allReady = true;

  for (let ty = minTileY; ty <= maxTileY; ty++) {
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      const destX = tx * TILE_SIZE - centerWx;
      const destY = ty * TILE_SIZE - centerWy;
      const tile = getOrFetchTile(z, tx, ty, onTileReady);

      if (tile && tile.status === "ready") {
        // +0.6px bleed prevents subpixel seams under fractional scaling/rotation
        ctx.drawImage(tile.img, destX, destY, TILE_SIZE + 0.6, TILE_SIZE + 0.6);
      } else {
        allReady = false;
        if (!preserveBackground) {
          drawAncestorFallback(
            ctx,
            z,
            tx,
            ty,
            destX,
            destY,
            TILE_SIZE + 0.6,
            TILE_SIZE + 0.6
          );
        }
      }
    }
  }

  ctx.restore();
  return allReady;
}
