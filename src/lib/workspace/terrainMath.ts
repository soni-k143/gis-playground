import * as turf from "@turf/turf";

export const EARTH_RADIUS_M = 6_371_000;
export const DEFAULT_K_FACTOR = 1.3333;

export interface ElevationSample {
  distanceM: number;
  lon: number;
  lat: number;
  elevationM: number;
  adjustedElevationM: number;
  slopePct: number;
  slopeDeg: number;
}

export interface ElevationSlopeSummary {
  samples: ElevationSample[];
  totalDistanceM: number;
  minElevM: number;
  maxElevM: number;
  maxSlopeDeg: number;
  maxSlopePct: number;
  gainM: number;
  lossM: number;
  kFactor: number;
}

/**
 * Computes terrain profile metrics including Earth curvature + atmospheric
 * refraction correction (k-factor, standard 4/3 = 1.3333).
 */
export function buildElevationSlopeSummary(
  points: { lon: number; lat: number; elevationM: number }[],
  kFactor = DEFAULT_K_FACTOR
): ElevationSlopeSummary {
  if (points.length === 0) {
    return {
      samples: [],
      totalDistanceM: 0,
      minElevM: 0,
      maxElevM: 0,
      maxSlopeDeg: 0,
      maxSlopePct: 0,
      gainM: 0,
      lossM: 0,
      kFactor,
    };
  }

  const effectiveRadius = EARTH_RADIUS_M * Math.max(kFactor, 0.1);
  const samples: ElevationSample[] = [];
  let cumulativeM = 0;
  let gainM = 0;
  let lossM = 0;
  let maxSlopeDeg = 0;
  let maxSlopePct = 0;
  let minElevM = Infinity;
  let maxElevM = -Infinity;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    let stepM = 0;
    let slopePct = 0;
    let slopeDeg = 0;

    if (i > 0) {
      const prev = points[i - 1];
      stepM = turf.distance([prev.lon, prev.lat], [p.lon, p.lat], { units: "meters" });
      cumulativeM += stepM;
      const dH = p.elevationM - prev.elevationM;
      if (dH > 0) gainM += dH;
      else lossM += Math.abs(dH);

      if (stepM > 0.1) {
        slopePct = (dH / stepM) * 100;
        slopeDeg = (Math.atan2(Math.abs(dH), stepM) * 180) / Math.PI;
        if (slopeDeg > maxSlopeDeg) maxSlopeDeg = slopeDeg;
        if (Math.abs(slopePct) > maxSlopePct) maxSlopePct = Math.abs(slopePct);
      }
    }

    // Curvature drop relative to start tangent plane adjusted by k-factor
    const curvatureOffset = (cumulativeM * cumulativeM) / (2 * effectiveRadius);
    const adjustedElevationM = p.elevationM - curvatureOffset;

    if (p.elevationM < minElevM) minElevM = p.elevationM;
    if (p.elevationM > maxElevM) maxElevM = p.elevationM;

    samples.push({
      distanceM: cumulativeM,
      lon: p.lon,
      lat: p.lat,
      elevationM: p.elevationM,
      adjustedElevationM,
      slopePct,
      slopeDeg,
    });
  }

  return {
    samples,
    totalDistanceM: cumulativeM,
    minElevM: minElevM === Infinity ? 0 : minElevM,
    maxElevM: maxElevM === -Infinity ? 0 : maxElevM,
    maxSlopeDeg,
    maxSlopePct,
    gainM,
    lossM,
    kFactor,
  };
}

export interface CutFillCell {
  lon: number;
  lat: number;
  elevationM: number;
  deltaM: number; // positive = cut (above target), negative = fill (below target)
  volumeM3: number;
}

export interface CutFillResult {
  targetElevationM: number;
  cutVolumeM3: number;
  fillVolumeM3: number;
  netVolumeM3: number;
  cellAreaM2: number;
  cells: CutFillCell[];
}

export function generateGridInsidePolygon(
  ring: [number, number][],
  targetCells = 18
): { points: [number, number][]; cellWidthDeg: number; cellHeightDeg: number; cellAreaM2: number } {
  const closed =
    ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring
      : [...ring, ring[0]];
  const poly = turf.polygon([closed]);
  const [minX, minY, maxX, maxY] = turf.bbox(poly);
  const dx = (maxX - minX) / targetCells;
  const dy = (maxY - minY) / targetCells;

  const midLat = (minY + maxY) / 2;
  const widthM = turf.distance([minX, midLat], [minX + dx, midLat], { units: "meters" });
  const heightM = turf.distance([minX, minY], [minX, minY + dy], { units: "meters" });
  const cellAreaM2 = Math.max(widthM * heightM, 1);

  const points: [number, number][] = [];
  for (let r = 0; r < targetCells; r++) {
    for (let c = 0; c < targetCells; c++) {
      const lon = minX + (c + 0.5) * dx;
      const lat = minY + (r + 0.5) * dy;
      if (turf.booleanPointInPolygon([lon, lat], poly)) {
        points.push([lon, lat]);
      }
    }
  }
  return { points, cellWidthDeg: dx, cellHeightDeg: dy, cellAreaM2 };
}

export function computeCutFillFromSamples(
  samples: { lon: number; lat: number; elevationM: number }[],
  targetElevationM: number,
  cellAreaM2: number
): CutFillResult {
  let cutVolumeM3 = 0;
  let fillVolumeM3 = 0;
  const cells: CutFillCell[] = samples.map((s) => {
    const deltaM = s.elevationM - targetElevationM;
    const volumeM3 = Math.abs(deltaM) * cellAreaM2;
    if (deltaM > 0) cutVolumeM3 += volumeM3;
    else fillVolumeM3 += volumeM3;
    return {
      lon: s.lon,
      lat: s.lat,
      elevationM: s.elevationM,
      deltaM,
      volumeM3,
    };
  });

  return {
    targetElevationM,
    cutVolumeM3,
    fillVolumeM3,
    netVolumeM3: cutVolumeM3 - fillVolumeM3,
    cellAreaM2,
    cells,
  };
}

export interface ContourSegment {
  levelM: number;
  coords: [[number, number], [number, number]];
}

/**
 * Marching-squares contour extraction over a regular lat/lon DEM grid clipped
 * to a polygon.
 */
export function extractContoursFromGrid(
  lons: number[],
  lats: number[],
  elevGrid: (number | null)[][],
  intervalM: number
): ContourSegment[] {
  const rows = lats.length;
  const cols = lons.length;
  if (rows < 2 || cols < 2 || intervalM <= 0) return [];

  let minE = Infinity;
  let maxE = -Infinity;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = elevGrid[r][c];
      if (v !== null) {
        if (v < minE) minE = v;
        if (v > maxE) maxE = v;
      }
    }
  }
  if (!Number.isFinite(minE) || !Number.isFinite(maxE)) return [];

  const startLevel = Math.ceil(minE / intervalM) * intervalM;
  const segments: ContourSegment[] = [];

  const interp = (
    x1: number,
    y1: number,
    v1: number,
    x2: number,
    y2: number,
    v2: number,
    level: number
  ): [number, number] => {
    const denom = v2 - v1;
    const t = Math.abs(denom) < 1e-6 ? 0.5 : (level - v1) / denom;
    return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  };

  for (let level = startLevel; level <= maxE; level += intervalM) {
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const bl = elevGrid[r][c];
        const br = elevGrid[r][c + 1];
        const tr = elevGrid[r + 1][c + 1];
        const tl = elevGrid[r + 1][c];
        if (bl === null || br === null || tr === null || tl === null) continue;

        const pts: [number, number][] = [];
        const x0 = lons[c];
        const x1 = lons[c + 1];
        const y0 = lats[r];
        const y1 = lats[r + 1];

        if ((bl < level) !== (br < level)) pts.push(interp(x0, y0, bl, x1, y0, br, level));
        if ((br < level) !== (tr < level)) pts.push(interp(x1, y0, br, x1, y1, tr, level));
        if ((tr < level) !== (tl < level)) pts.push(interp(x1, y1, tr, x0, y1, tl, level));
        if ((tl < level) !== (bl < level)) pts.push(interp(x0, y1, tl, x0, y0, bl, level));

        if (pts.length >= 2) {
          segments.push({ levelM: level, coords: [pts[0], pts[1]] });
        }
        if (pts.length === 4) {
          segments.push({ levelM: level, coords: [pts[2], pts[3]] });
        }
      }
    }
  }
  return segments;
}

export interface BallisticPoint {
  lon: number;
  lat: number;
  altM: number;
  timeS: number;
  groundRangeM: number;
}

export interface BallisticSolution {
  points: BallisticPoint[];
  maxApogeeM: number;
  flightTimeS: number;
  rangeM: number;
  impactLon: number;
  impactLat: number;
  launchAzimuthDeg: number;
}

/**
 * Solves a 3D ballistic trajectory with optional quadratic air drag from a
 * launch point, elevation angle, azimuth, and muzzle velocity.
 */
export function computeBallisticTrajectory(params: {
  launchLon: number;
  launchLat: number;
  launchAltM: number;
  azimuthDeg: number;
  elevationAngleDeg: number;
  muzzleVelocityMs: number;
  dragCoeff?: number;
  gravity?: number;
}): BallisticSolution {
  const g = params.gravity ?? 9.80665;
  const drag = params.dragCoeff ?? 0.00004;
  const theta = (params.elevationAngleDeg * Math.PI) / 180;
  let vx = params.muzzleVelocityMs * Math.cos(theta);
  let vz = params.muzzleVelocityMs * Math.sin(theta);

  const dt = 0.25;
  let x = 0;
  let z = params.launchAltM;
  let t = 0;
  let maxApogeeM = z;

  const rawSteps: { groundRangeM: number; altM: number; timeS: number }[] = [
    { groundRangeM: 0, altM: z, timeS: 0 },
  ];

  // Integrate until projectile returns to launch altitude (or max 240s)
  while (t < 240 && (t === 0 || z >= params.launchAltM - 5)) {
    const speed = Math.hypot(vx, vz);
    const ax = -drag * speed * vx;
    const az = -g - drag * speed * vz;
    vx += ax * dt;
    vz += az * dt;
    x += vx * dt;
    z += vz * dt;
    t += dt;
    if (z > maxApogeeM) maxApogeeM = z;
    rawSteps.push({ groundRangeM: x, altM: Math.max(z, params.launchAltM), timeS: t });
    if (z <= params.launchAltM && t > dt) break;
  }

  const points: BallisticPoint[] = rawSteps.map((s) => {
    const dest = turf.destination(
      [params.launchLon, params.launchLat],
      s.groundRangeM / 1000,
      params.azimuthDeg,
      { units: "kilometers" }
    );
    const [lon, lat] = dest.geometry.coordinates;
    return {
      lon,
      lat,
      altM: s.altM,
      timeS: s.timeS,
      groundRangeM: s.groundRangeM,
    };
  });

  const last = points[points.length - 1];
  return {
    points,
    maxApogeeM,
    flightTimeS: last.timeS,
    rangeM: last.groundRangeM,
    impactLon: last.lon,
    impactLat: last.lat,
    launchAzimuthDeg: params.azimuthDeg,
  };
}
