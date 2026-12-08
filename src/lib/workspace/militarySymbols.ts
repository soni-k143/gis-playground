export type SymbolAffiliation = "friendly" | "hostile" | "neutral" | "unknown";

export type SymbolUnitType =
  | "infantry"
  | "armor"
  | "artillery"
  | "air-defense"
  | "command"
  | "radar"
  | "aviation"
  | "logistics"
  | "recon";

export const AFFILIATION_META: Record<
  SymbolAffiliation,
  { label: string; fill: string; stroke: string }
> = {
  friendly: { label: "Army / Friendly", fill: "#38bdf8", stroke: "#0369a1" },
  hostile: { label: "Enemy / Hostile", fill: "#f87171", stroke: "#991b1b" },
  neutral: { label: "Neutral", fill: "#4ade80", stroke: "#166534" },
  unknown: { label: "Unknown / Other", fill: "#facc15", stroke: "#854d0e" },
};

export const UNIT_TYPE_LABELS: Record<SymbolUnitType, string> = {
  infantry: "Infantry",
  armor: "Armor",
  artillery: "Artillery",
  "air-defense": "Air Defense",
  command: "Command Post",
  radar: "Radar / Sensor",
  aviation: "Aviation",
  logistics: "Logistics",
  recon: "Reconnaissance",
};

function frameShape(affiliation: SymbolAffiliation, fill: string, stroke: string): string {
  if (affiliation === "friendly") {
    return `<rect x="8" y="12" width="48" height="40" rx="4" fill="${fill}" fill-opacity="0.88" stroke="${stroke}" stroke-width="3"/>`;
  }
  if (affiliation === "hostile") {
    return `<polygon points="32,6 58,32 32,58 6,32" fill="${fill}" fill-opacity="0.88" stroke="${stroke}" stroke-width="3"/>`;
  }
  if (affiliation === "neutral") {
    return `<rect x="12" y="12" width="40" height="40" fill="${fill}" fill-opacity="0.88" stroke="${stroke}" stroke-width="3"/>`;
  }
  return `<path d="M32 6 C46 6 58 18 58 32 C58 46 46 58 32 58 C18 58 6 46 6 32 C6 18 18 6 32 6 Z" fill="${fill}" fill-opacity="0.88" stroke="${stroke}" stroke-width="3" stroke-dasharray="5 3"/>`;
}

function unitGlyph(unit: SymbolUnitType): string {
  const ink = "#0f172a";
  switch (unit) {
    case "infantry":
      return `<line x1="16" y1="20" x2="48" y2="44" stroke="${ink}" stroke-width="3"/><line x1="48" y1="20" x2="16" y2="44" stroke="${ink}" stroke-width="3"/>`;
    case "armor":
      return `<rect x="17" y="24" width="30" height="16" rx="8" fill="none" stroke="${ink}" stroke-width="3"/>`;
    case "artillery":
      return `<circle cx="32" cy="32" r="7" fill="${ink}"/>`;
    case "air-defense":
      return `<path d="M18 42 Q32 18 46 42" fill="none" stroke="${ink}" stroke-width="3"/>`;
    case "command":
      return `<text x="32" y="38" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="bold" fill="${ink}">HQ</text>`;
    case "radar":
      return `<path d="M20 40 Q32 22 44 40 M25 35 Q32 25 39 35" fill="none" stroke="${ink}" stroke-width="2.5"/><circle cx="32" cy="42" r="3" fill="${ink}"/>`;
    case "aviation":
      return `<polygon points="16,26 32,32 16,38" fill="${ink}"/><polygon points="48,26 32,32 48,38" fill="${ink}"/>`;
    case "logistics":
      return `<line x1="18" y1="40" x2="46" y2="40" stroke="${ink}" stroke-width="3"/><text x="32" y="34" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="bold" fill="${ink}">LOG</text>`;
    case "recon":
      return `<line x1="16" y1="44" x2="48" y2="20" stroke="${ink}" stroke-width="3"/>`;
  }
}

const symbolCache = new Map<string, string>();

/** Generates a crisp MIL-STD-inspired SVG data URL for Cesium BillboardGraphics. */
export function getMilitarySymbolDataUrl(
  affiliation: SymbolAffiliation,
  unit: SymbolUnitType
): string {
  const key = `${affiliation}:${unit}`;
  const cached = symbolCache.get(key);
  if (cached) return cached;

  const { fill, stroke } = AFFILIATION_META[affiliation];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${frameShape(
    affiliation,
    fill,
    stroke
  )}${unitGlyph(unit)}</svg>`;
  const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  symbolCache.set(key, url);
  return url;
}
