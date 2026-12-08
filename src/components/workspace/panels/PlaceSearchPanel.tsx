"use client";

import React, { useState } from "react";
import { MapPin, Search } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

interface PlaceResult {
  id: string;
  name: string;
  lon: number;
  lat: number;
}

const BUILTIN_PLACES: PlaceResult[] = [
  { id: "del", name: "New Delhi, India", lon: 77.209, lat: 28.6139 },
  { id: "bom", name: "Mumbai, India", lon: 72.8777, lat: 19.076 },
  { id: "blr", name: "Bengaluru, India", lon: 77.5946, lat: 12.9716 },
  { id: "leh", name: "Leh, Ladakh, India", lon: 77.5771, lat: 34.1526 },
  { id: "srinagar", name: "Srinagar, J&K, India", lon: 74.7973, lat: 34.0837 },
  { id: "guwahati", name: "Guwahati, Assam, India", lon: 91.7362, lat: 26.1445 },
  { id: "chennai", name: "Chennai, India", lon: 80.2707, lat: 13.0827 },
];

const FEATURE_KEY = "place-search";

export default function PlaceSearchPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>(BUILTIN_PLACES);
  const [busy, setBusy] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      setResults(BUILTIN_PLACES);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(q)}`
      );
      const data = (await res.json()) as Array<{
        place_id: number;
        display_name: string;
        lon: string;
        lat: string;
      }>;
      if (Array.isArray(data) && data.length > 0) {
        setResults(
          data.map((d) => ({
            id: String(d.place_id),
            name: d.display_name,
            lon: Number(d.lon),
            lat: Number(d.lat),
          }))
        );
      } else {
        setResults(
          BUILTIN_PLACES.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
        );
      }
    } catch {
      setResults(
        BUILTIN_PLACES.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
      );
    } finally {
      setBusy(false);
    }
  };

  const flyAndPin = (place: PlaceResult) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    const id = `place-pin-${place.id}`;
    viewer.entities.removeById(id);
    viewer.entities.add({
      id,
      position: Cesium.Cartesian3.fromDegrees(place.lon, place.lat),
      point: {
        pixelSize: 12,
        color: Cesium.Color.fromCssColorString("#a855f7"),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2,
      },
      label: {
        text: place.name.split(",")[0],
        font: "bold 12px sans-serif",
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
        backgroundColor: Cesium.Color.BLACK.withAlpha(0.75),
        pixelOffset: new Cesium.Cartesian2(0, -18),
      },
    });
    registerEntities(FEATURE_KEY, [id]);
    addLayer({
      id: FEATURE_KEY,
      groupId: "navigation",
      name: "Searched Places",
      kind: "navigation",
      visible: true,
      opacity: 1,
      entityIds: [id],
    });
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(place.lon, place.lat, 50000),
      duration: 1.0,
    });
  };

  const handleReset = () => {
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    setQuery("");
    setResults(BUILTIN_PLACES);
  };

  return (
    <FeatureCardShell
      title="PLACE SEARCH"
      subtitle="Search global locations and fly to pin"
      icon={<MapPin className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Pins"
    >
      <form onSubmit={handleSearch} className="flex gap-1.5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search city or landmark..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-purple-500"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-xl bg-purple-600 px-3 py-1.5 font-bold text-white hover:bg-purple-700 disabled:opacity-40"
        >
          <Search className="h-3.5 w-3.5" />
        </button>
      </form>

      <div className="max-h-56 space-y-1.5 overflow-y-auto">
        {results.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => flyAndPin(r)}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-purple-300 hover:bg-purple-50"
          >
            <p className="line-clamp-2 font-semibold text-slate-800">{r.name}</p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-500">
              {r.lat.toFixed(4)}°, {r.lon.toFixed(4)}°
            </p>
          </button>
        ))}
      </div>
    </FeatureCardShell>
  );
}
