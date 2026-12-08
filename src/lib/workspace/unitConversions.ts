export type LengthUnit = "m" | "km" | "mi" | "nm" | "ft";
export type AreaUnit = "m2" | "km2" | "ha" | "acres" | "sqmi";

const LENGTH_FACTORS: Record<LengthUnit, number> = {
  m: 1,
  km: 0.001,
  mi: 0.000621371,
  nm: 0.000539957,
  ft: 3.28084,
};

const AREA_FACTORS: Record<AreaUnit, number> = {
  m2: 1,
  km2: 1e-6,
  ha: 0.0001,
  acres: 0.000247105,
  sqmi: 3.86102e-7,
};

export const LENGTH_UNIT_LABELS: Record<LengthUnit, string> = {
  m: "m",
  km: "km",
  mi: "mi",
  nm: "nmi",
  ft: "ft",
};

export const AREA_UNIT_LABELS: Record<AreaUnit, string> = {
  m2: "m²",
  km2: "km²",
  ha: "ha",
  acres: "acres",
  sqmi: "mi²",
};

export function convertLength(meters: number, unit: LengthUnit): number {
  return meters * LENGTH_FACTORS[unit];
}

export function formatLength(meters: number, unit: LengthUnit): string {
  const value = convertLength(meters, unit);
  const decimals = unit === "m" || unit === "ft" ? 1 : 3;
  return `${value.toFixed(decimals)} ${LENGTH_UNIT_LABELS[unit]}`;
}

export function convertArea(sqMeters: number, unit: AreaUnit): number {
  return sqMeters * AREA_FACTORS[unit];
}

export function formatArea(sqMeters: number, unit: AreaUnit): string {
  const value = convertArea(sqMeters, unit);
  const decimals = unit === "m2" ? 1 : 4;
  return `${value.toFixed(decimals)} ${AREA_UNIT_LABELS[unit]}`;
}

export function formatBearingDeg(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(normalized / 45) % 8;
  return `${normalized.toFixed(1)}° (${dirs[idx]})`;
}
