"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { MapPin, Search } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import {
  createClampedLabel,
  createPinBillboard,
} from "@/src/lib/workspace/cesiumHelpers";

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
  
  // Debounce ref for search
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const performSearch = useCallback(async (searchQuery: string) => {
    const q = searchQuery.trim();
    if (!q) {
      setResults(BUILTIN_PLACES);
      setBusy(false);
      return;
    }

    // Cancel any pending request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    setBusy(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(q)}`,
        { signal: abortControllerRef.current.signal }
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
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setResults(
          BUILTIN_PLACES.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
        );
      }
    } finally {
      setBusy(false);
    }
  }, []);

  // Handle input change with debounce
  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    
    // Clear previous debounce timer
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    
    // Debounce the search
    debounceRef.current = setTimeout(() => {
      performSearch(value);
    }, 300); // 300ms debounce
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const flyAndPin = (place: PlaceResult) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    const id = `place-pin-${place.id}`;
    viewer.entities.removeById(id);
    viewer.entities.add({
      id,
      position: Cesium.Cartesian3.fromDegrees(place.lon, place.lat),
      billboard: createPinBillboard(Cesium, "#2563eb"),
      label: createClampedLabel(Cesium, place.name.split(",")[0]),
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
      <div className="flex gap-1.5">
        <input
          type="text"
          value={query}
          onChange={handleQueryChange}
          placeholder="Search city or landmark..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-purple-500"
        />
        {busy && (
          <div className="inline-flex items-center gap-1 rounded-xl bg-purple-600 px-3 py-1.5 font-bold text-white">
            <Search className="h-3.5 w-3.5 animate-spin" />
          </div>
        )}
      </div>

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
