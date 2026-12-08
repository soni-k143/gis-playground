import * as turf from "@turf/turf";
import { DEFAULT_K_FACTOR, EARTH_RADIUS_M } from "./terrainMath";

export interface LosEvaluation {
  visible: boolean;
  totalDistanceM: number;
  obstructionPoint?: { lon: number; lat: number; elevationM: number; distanceM: number };
}

/**
 * Evaluates Point-to-Point Line of Sight along sampled terrain points
 * accounting for observer/target heights above ground and k-factor curvature.
 */
export function evaluateLineOfSight(
  samples: { lon: number; lat: number; terrainM: number }[],
  observerHeightM: number,
  targetHeightM: number,
  kFactor = DEFAULT_K_FACTOR
): LosEvaluation {
  if (samples.length < 2) {
    return { visible: true, totalDistanceM: 0 };
  }

  const totalDistanceM = turf.distance(
    [samples[0].lon, samples[0].lat],
    [samples[samples.length - 1].lon, samples[samples.length - 1].lat],
    { units: "meters" }
  );
  if (totalDistanceM < 1) {
    return { visible: true, totalDistanceM: 0 };
  }

  const startAlt = samples[0].terrainM + observerHeightM;
  const endAlt = samples[samples.length - 1].terrainM + targetHeightM;
  const effectiveRadius = EARTH_RADIUS_M * Math.max(kFactor, 0.1);

  for (let i = 1; i < samples.length - 1; i++) {
    const s = samples[i];
    const d = turf.distance([samples[0].lon, samples[0].lat], [s.lon, s.lat], {
      units: "meters",
    });
    const frac = d / totalDistanceM;
    const losAlt = startAlt + (endAlt - startAlt) * frac;
    // Earth bulge relative to chord between observer and target
    const bulgeM = (d * (totalDistanceM - d)) / (2 * effectiveRadius);
    const effectiveTerrainM = s.terrainM + bulgeM;

    if (effectiveTerrainM > losAlt) {
      return {
        visible: false,
        totalDistanceM,
        obstructionPoint: {
          lon: s.lon,
          lat: s.lat,
          elevationM: s.terrainM,
          distanceM: d,
        },
      };
    }
  }

  return { visible: true, totalDistanceM };
}

export interface ViewshedSector {
  azimuthDeg: number;
  startDistM: number;
  endDistM: number;
  visible: boolean;
  polygonRing: [number, number][];
}

export function buildViewshedGridCoordinates(
  center: [number, number],
  radiusKm: number,
  azSteps = 36,
  radialSteps = 10
): {
  azimuths: number[];
  distancesM: number[];
  samplePoints: [number, number][];
} {
  const azimuths: number[] = [];
  for (let a = 0; a < azSteps; a++) {
    azimuths.push((a * 360) / azSteps);
  }
  const distancesM: number[] = [];
  const stepM = (radiusKm * 1000) / radialSteps;
  for (let r = 1; r <= radialSteps; r++) {
    distancesM.push(r * stepM);
  }

  const samplePoints: [number, number][] = [center];
  for (const az of azimuths) {
    for (const dM of distancesM) {
      const dest = turf.destination(center, dM / 1000, az, { units: "kilometers" });
      samplePoints.push(dest.geometry.coordinates as [number, number]);
    }
  }

  return { azimuths, distancesM, samplePoints };
}

/**
 * Evaluates a radial viewshed from sampled terrain elevations (center at index 0,
 * followed by azSteps * radialSteps points) and builds visible/non-visible wedge polygons.
 */
export function computeViewshedSectors(
  center: [number, number],
  centerTerrainM: number,
  observerHeightM: number,
  azimuths: number[],
  distancesM: number[],
  elevationsM: number[]
): { sectors: ViewshedSector[]; visibleRatio: number } {
  const obsAlt = centerTerrainM + observerHeightM;
  const azStepDeg = 360 / azimuths.length;
  const sectors: ViewshedSector[] = [];
  let visibleCount = 0;

  let idx = 1;
  for (let a = 0; a < azimuths.length; a++) {
    const az = azimuths[a];
    const azStart = az - azStepDeg / 2;
    const azEnd = az + azStepDeg / 2;
    let maxSlopeAngle = -Infinity;

    for (let r = 0; r < distancesM.length; r++) {
      const distM = distancesM[r];
      const terrM = elevationsM[idx++] ?? centerTerrainM;
      // Add slight earth-curvature drop
      const bulgeM = (distM * distM) / (2 * EARTH_RADIUS_M * DEFAULT_K_FACTOR);
      const angle = Math.atan2(terrM + bulgeM - obsAlt, distM);
      const visible = angle >= maxSlopeAngle;
      if (visible) {
        maxSlopeAngle = angle;
        visibleCount += 1;
      }

      const prevDistKm = (r === 0 ? 0 : distancesM[r - 1]) / 1000;
      const curDistKm = distM / 1000;

      const p1 =
        prevDistKm === 0
          ? center
          : (turf.destination(center, prevDistKm, azStart, { units: "kilometers" }).geometry
              .coordinates as [number, number]);
      const p2 = turf.destination(center, curDistKm, azStart, { units: "kilometers" }).geometry
        .coordinates as [number, number];
      const p3 = turf.destination(center, curDistKm, azEnd, { units: "kilometers" }).geometry
        .coordinates as [number, number];
      const p4 =
        prevDistKm === 0
          ? center
          : (turf.destination(center, prevDistKm, azEnd, { units: "kilometers" }).geometry
              .coordinates as [number, number]);

      const ring: [number, number][] =
        prevDistKm === 0 ? [center, p2, p3, center] : [p1, p2, p3, p4, p1];

      sectors.push({
        azimuthDeg: az,
        startDistM: prevDistKm * 1000,
        endDistM: distM,
        visible,
        polygonRing: ring,
      });
    }
  }

  return {
    sectors,
    visibleRatio: sectors.length > 0 ? visibleCount / sectors.length : 0,
  };
}

/** Computes Free-Space Path Loss in dB for Radio Coverage estimation. */
export function computeFreeSpacePathLossDb(distanceKm: number, frequencyMhz: number): number {
  const d = Math.max(distanceKm, 0.01);
  const f = Math.max(frequencyMhz, 1);
  return 32.44 + 20 * Math.log10(d) + 20 * Math.log10(f);
}
