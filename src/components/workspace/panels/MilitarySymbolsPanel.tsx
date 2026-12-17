"use client";

import React, { useRef, useState } from "react";
import { Shield, Save, Trash2, Edit3, FolderCheck, Crosshair } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import {
  useWorkspaceStore,
  type SavedMilitaryOverlay,
  type SavedMilitarySymbol,
} from "@/src/store/useWorkspaceStore";
import { createClampedLabel } from "@/src/lib/workspace/cesiumHelpers";
import {
  AFFILIATION_META,
  getMilitarySymbolDataUrl,
  UNIT_TYPE_LABELS,
  type SymbolAffiliation,
  type SymbolUnitType,
} from "@/src/lib/workspace/militarySymbols";

const FEATURE_KEY = "military-symbols";
const STORAGE_KEY = "gis-playground-saved-mil-overlays-v1";

export default function MilitarySymbolsPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities, flyToEntities } =
    useWorkspace();

  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);
  const setStatusText = useWorkspaceStore((s) => s.setStatusText);
  const addLayer = useWorkspaceStore((s) => s.addLayer);
  const removeLayer = useWorkspaceStore((s) => s.removeLayer);

  const [affiliation, setAffiliation] = useState<SymbolAffiliation>("friendly");
  const [unitType, setUnitType] = useState<SymbolUnitType>("infantry");
  const [labelPrefix, setLabelPrefix] = useState("UNIT");
  const [symbols, setSymbols] = useState<SavedMilitarySymbol[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [overlayName, setOverlayName] = useState("Tactical Overlay 1");
  const [savedOverlays, setSavedOverlays] = useState<SavedMilitaryOverlay[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedMilitaryOverlay[]) : [];
    } catch {
      return [];
    }
  });
  const [plotting, setPlotting] = useState(false);

  // Refs read inside active click callback so changing affiliation/unit/prefix takes effect
  // immediately while plotting without restarting or causing effect loops
  const affiliationRef = useRef<SymbolAffiliation>(affiliation);
  const unitTypeRef = useRef<SymbolUnitType>(unitType);
  const labelPrefixRef = useRef<string>(labelPrefix);
  const plottingRef = useRef<boolean>(false);
  const counterRef = useRef(0);

  const handleAffiliationChange = (next: SymbolAffiliation) => {
    affiliationRef.current = next;
    setAffiliation(next);
    if (plottingRef.current) {
      setStatusText(
        `Military Symbol (${AFFILIATION_META[next].label} · ${UNIT_TYPE_LABELS[unitTypeRef.current]}): Click globe to plot (Right-click to stop)`
      );
    }
  };

  const handleUnitTypeChange = (next: SymbolUnitType) => {
    unitTypeRef.current = next;
    setUnitType(next);
    if (plottingRef.current) {
      setStatusText(
        `Military Symbol (${AFFILIATION_META[affiliationRef.current].label} · ${UNIT_TYPE_LABELS[next]}): Click globe to plot (Right-click to stop)`
      );
    }
  };

  const handlePrefixChange = (next: string) => {
    labelPrefixRef.current = next;
    setLabelPrefix(next);
  };

  const persistOverlays = (next: SavedMilitaryOverlay[]) => {
    setSavedOverlays(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const renderSymbolEntity = (sym: SavedMilitarySymbol) => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;

    viewer.entities.removeById(sym.id);
    viewer.entities.add({
      id: sym.id,
      position: Cesium.Cartesian3.fromDegrees(sym.lon, sym.lat),
      billboard: {
        image: getMilitarySymbolDataUrl(sym.affiliation, sym.unitType),
        width: 36,
        height: 36,
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: createClampedLabel(Cesium, sym.name, 26),
    });
    registerEntities(FEATURE_KEY, [sym.id]);
    viewer.scene.requestRender();
  };

  const syncLayerEntry = (nextSymbols: SavedMilitarySymbol[]) => {
    if (nextSymbols.length === 0) {
      removeLayer(FEATURE_KEY);
    } else {
      addLayer({
        id: FEATURE_KEY,
        groupId: "tactical",
        name: `Military Symbols (${nextSymbols.length})`,
        kind: "tactical",
        visible: true,
        opacity: 1,
        entityIds: nextSymbols.map((s) => s.id),
      });
    }
  };

  const startPlotSymbols = () => {
    plottingRef.current = true;
    setPlotting(true);
    setActiveInteraction({
      toolId: "military-symbols",
      hint: `Military Symbol (${AFFILIATION_META[affiliationRef.current].label} · ${UNIT_TYPE_LABELS[unitTypeRef.current]}): Click globe to plot (Right-click to stop)`,
      onLeftClick: (pt) => {
        counterRef.current += 1;
        const sym: SavedMilitarySymbol = {
          id: `mil-${Date.now()}-${counterRef.current}`,
          name: `${labelPrefixRef.current || "UNIT"}-${counterRef.current}`,
          affiliation: affiliationRef.current,
          unitType: unitTypeRef.current,
          lon: pt.lon,
          lat: pt.lat,
        };
        renderSymbolEntity(sym);
        setSymbols((prev) => {
          const next = [...prev, sym];
          syncLayerEntry(next);
          return next;
        });
      },
      onRightClick: () => {
        plottingRef.current = false;
        setPlotting(false);
        setActiveInteraction(null);
      },
    });
  };

  const stopPlotSymbols = () => {
    plottingRef.current = false;
    setPlotting(false);
    setActiveInteraction(null);
  };

  const updateSymbol = (id: string, patch: Partial<SavedMilitarySymbol>) => {
    setSymbols((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const updated = { ...s, ...patch };
        renderSymbolEntity(updated);
        return updated;
      })
    );
  };

  const moveSymbolOnMap = (id: string) => {
    plottingRef.current = false;
    setPlotting(false);
    setActiveInteraction({
      toolId: "military-symbols",
      hint: "Click new position on globe to move selected symbol",
      onLeftClick: (pt) => {
        updateSymbol(id, { lon: pt.lon, lat: pt.lat });
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const deleteSymbol = (id: string) => {
    viewerRef.current?.entities.removeById(id);
    viewerRef.current?.scene.requestRender();
    setSymbols((prev) => {
      const next = prev.filter((s) => s.id !== id);
      syncLayerEntry(next);
      return next;
    });
    if (editingId === id) setEditingId(null);
  };

  const handleSaveOverlay = () => {
    if (symbols.length === 0) return;
    const overlay: SavedMilitaryOverlay = {
      id: `overlay-${Date.now()}`,
      name: overlayName.trim() || `Overlay ${savedOverlays.length + 1}`,
      createdAt: new Date().toLocaleTimeString(),
      symbols,
    };
    persistOverlays([overlay, ...savedOverlays]);
  };

  const handleLoadOverlay = (ov: SavedMilitaryOverlay) => {
    clearFeatureEntities(FEATURE_KEY);
    const cloned = ov.symbols.map((s, i) => ({
      ...s,
      id: `mil-${Date.now()}-${i}`,
    }));
    cloned.forEach(renderSymbolEntity);
    setSymbols(cloned);
    syncLayerEntry(cloned);
    if (cloned.length > 0) {
      flyToEntities(cloned.map((c) => c.id));
    }
  };

  const handleReset = () => {
    stopPlotSymbols();
    clearFeatureEntities(FEATURE_KEY);
    removeLayer(FEATURE_KEY);
    setSymbols([]);
    setEditingId(null);
  };

  return (
    <FeatureCardShell
      title="MILITARY SYMBOL SELECTION"
      subtitle="Plot, edit, and save Army/Enemy/Other overlays"
      icon={<Shield className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Symbols"
      widthClass="w-[380px]"
    >
      {/* Affiliation & Unit Type */}
      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <span className="block text-[10px] font-bold uppercase text-slate-500">
          Affiliation (switches live while plotting)
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(AFFILIATION_META) as SymbolAffiliation[]).map((aff) => (
            <button
              key={aff}
              type="button"
              onClick={() => handleAffiliationChange(aff)}
              className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left font-semibold transition ${
                affiliation === aff
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              <span
                className="h-3 w-3 rounded-xs"
                style={{ backgroundColor: AFFILIATION_META[aff].fill }}
              />
              <span className="truncate">{AFFILIATION_META[aff].label}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="space-y-1">
            <span className="text-[10px] font-bold uppercase text-slate-500">Unit Type</span>
            <select
              value={unitType}
              onChange={(e) => handleUnitTypeChange(e.target.value as SymbolUnitType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-semibold text-slate-800"
            >
              {(Object.keys(UNIT_TYPE_LABELS) as SymbolUnitType[]).map((u) => (
                <option key={u} value={u}>
                  {UNIT_TYPE_LABELS[u]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-bold uppercase text-slate-500">Callsign Prefix</span>
            <input
              type="text"
              value={labelPrefix}
              onChange={(e) => handlePrefixChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-semibold text-slate-800"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => (plotting ? stopPlotSymbols() : startPlotSymbols())}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 font-bold text-white transition ${
            plotting ? "bg-amber-600 hover:bg-amber-700" : "bg-rose-600 hover:bg-rose-700"
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
          {plotting ? "Stop Plotting (Click Map)" : "Plot Symbols on Map"}
        </button>
      </div>

      {/* Plotted Symbols + Edit */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-bold uppercase text-slate-500">
          Plotted Symbols ({symbols.length})
        </span>
        {symbols.map((s) => (
          <div
            key={s.id}
            className="space-y-2 rounded-xl border border-slate-200 bg-white p-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getMilitarySymbolDataUrl(s.affiliation, s.unitType)}
                  alt={s.name}
                  className="h-6 w-6 shrink-0"
                />
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-800">{s.name}</p>
                  <p className="text-[10px] text-slate-500">
                    {AFFILIATION_META[s.affiliation].label} · {UNIT_TYPE_LABELS[s.unitType]}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setEditingId(editingId === s.id ? null : s.id)}
                  title="Edit symbol"
                  className="rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteSymbol(s.id)}
                  title="Delete symbol"
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {editingId === s.id && (
              <div className="space-y-1.5 border-t border-slate-100 pt-2">
                <input
                  type="text"
                  value={s.name}
                  onChange={(e) => updateSymbol(s.id, { name: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2 py-1 font-semibold"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={s.affiliation}
                    onChange={(e) =>
                      updateSymbol(s.id, { affiliation: e.target.value as SymbolAffiliation })
                    }
                    className="rounded border border-slate-300 px-1.5 py-1"
                  >
                    {(Object.keys(AFFILIATION_META) as SymbolAffiliation[]).map((a) => (
                      <option key={a} value={a}>
                        {AFFILIATION_META[a].label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={s.unitType}
                    onChange={(e) =>
                      updateSymbol(s.id, { unitType: e.target.value as SymbolUnitType })
                    }
                    className="rounded border border-slate-300 px-1.5 py-1"
                  >
                    {(Object.keys(UNIT_TYPE_LABELS) as SymbolUnitType[]).map((u) => (
                      <option key={u} value={u}>
                        {UNIT_TYPE_LABELS[u]}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => moveSymbolOnMap(s.id)}
                  className="w-full rounded-lg border border-cyan-200 bg-cyan-50 py-1 font-semibold text-cyan-800 hover:bg-cyan-100"
                >
                  Reposition on Map
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Save Current Overlay */}
      <div className="flex gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2">
        <input
          type="text"
          value={overlayName}
          onChange={(e) => setOverlayName(e.target.value)}
          placeholder="Overlay name..."
          className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium"
        />
        <button
          type="button"
          disabled={symbols.length === 0}
          onClick={handleSaveOverlay}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800 disabled:opacity-40"
        >
          <Save className="h-3.5 w-3.5" /> Save
        </button>
      </div>

      {/* Saved Overlays Section */}
      <div className="space-y-1.5 border-t border-slate-200 pt-2">
        <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
          <FolderCheck className="h-3.5 w-3.5 text-emerald-600" />
          Saved Overlays ({savedOverlays.length})
        </span>
        {savedOverlays.length === 0 ? (
          <p className="text-[11px] italic text-slate-400">No saved overlays yet.</p>
        ) : (
          savedOverlays.map((ov) => (
            <div
              key={ov.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
            >
              <button
                type="button"
                onClick={() => handleLoadOverlay(ov)}
                className="text-left hover:text-cyan-700"
              >
                <p className="font-bold text-slate-800">{ov.name}</p>
                <p className="text-[10px] text-slate-500">
                  {ov.symbols.length} symbols · {ov.createdAt}
                </p>
              </button>
              <button
                type="button"
                onClick={() => persistOverlays(savedOverlays.filter((x) => x.id !== ov.id))}
                className="p-1 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </FeatureCardShell>
  );
}
