"use client";

interface TerrainToggleProps {
  enabled: boolean;
  loading: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

/**
 * Drop this in any tool page's header, wired to the terrainEnabled /
 * terrainLoading / toggleTerrain values from useCesiumViewer(). Every page
 * that calls useCesiumViewer gets this capability for free — this component
 * is just the shared UI for it, so the toggle looks and behaves the same
 * everywhere instead of each page reinventing it.
 */
export default function TerrainToggle({ enabled, loading, disabled, onToggle }: TerrainToggleProps) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled || loading}
      title={enabled ? "Switch back to flat ellipsoid" : "Load real-world terrain elevation"}
      className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
        enabled
          ? "border-[#00c4a1] bg-[#00c4a1]/10 text-[#00c4a1]"
          : "border-gray-700 bg-gray-900 text-gray-300 hover:bg-gray-800"
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          loading ? "animate-pulse bg-yellow-400" : enabled ? "bg-[#00c4a1]" : "bg-gray-600"
        }`}
      />
      {loading ? "Loading terrain…" : enabled ? "Terrain: On" : "Terrain: Off"}
    </button>
  );
}