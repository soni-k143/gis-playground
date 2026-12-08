"use client";

import React, { useMemo, useState } from "react";
import { Sun, Crosshair } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

/** Compact NOAA-style solar azimuth, elevation, sunrise, and sunset estimator. */
function computeSolarData(latDeg: number, lonDeg: number, dateIso: string) {
  const d = new Date(dateIso);
  const startOfYear = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((d.getTime() - startOfYear.getTime()) / 86_400_000) + 1;
  const utcHours = d.getUTCHours() + d.getUTCMinutes() / 60;

  const rad = Math.PI / 180;
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const trueSolarMin = (utcHours * 60 + eqTime + 4 * lonDeg + 1440) % 1440;
  const hourAngleDeg = trueSolarMin / 4 - 180;
  const ha = hourAngleDeg * rad;
  const lat = latDeg * rad;

  const cosZenith = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith)));
  const elevationDeg = 90 - zenith / rad;

  const azDenom = Math.cos(lat) * Math.sin(zenith);
  let azimuthDeg = 180;
  if (Math.abs(azDenom) > 1e-6) {
    const cosAz = (Math.sin(lat) * cosZenith - Math.sin(decl)) / azDenom;
    const rawAz = Math.acos(Math.min(1, Math.max(-1, cosAz))) / rad;
    azimuthDeg = hourAngleDeg > 0 ? (rawAz + 180) % 360 : (540 - rawAz) % 360;
  }

  // Sunrise / Sunset in UTC minutes
  const cosHaSunrise =
    Math.cos(90.833 * rad) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl);
  const haSunriseDeg =
    Math.abs(cosHaSunrise) <= 1 ? Math.acos(cosHaSunrise) / rad : cosHaSunrise > 1 ? 0 : 180;

  const sunriseUtcMin = 720 - 4 * (lonDeg + haSunriseDeg) - eqTime;
  const sunsetUtcMin = 720 - 4 * (lonDeg - haSunriseDeg) - eqTime;

  const fmtLocal = (utcMin: number) => {
    const offsetMin = -new Date().getTimezoneOffset();
    const total = ((Math.round(utcMin + offsetMin) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(total / 60)).padStart(2, "0");
    const mm = String(total % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  // Approximate lunar phase age (synodic month = 29.53059 days from known new moon 2000-01-06)
  const daysSinceRef = (d.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000;
  const cycle = ((daysSinceRef % 29.53059) + 29.53059) % 29.53059;
  const moonIllum = Math.round(((1 - Math.cos((2 * Math.PI * cycle) / 29.53059)) / 2) * 100);

  return {
    azimuthDeg,
    elevationDeg,
    sunriseLocal: fmtLocal(sunriseUtcMin),
    sunsetLocal: fmtLocal(sunsetUtcMin),
    solarNoonLocal: fmtLocal(720 - 4 * lonDeg - eqTime),
    moonIllum,
  };
}

export default function AlmanacPanel() {
  const cameraCenter = useWorkspaceStore((s) => s.cameraCenter);
  const almanacLighting = useWorkspaceStore((s) => s.almanacLighting);
  const setAlmanacLighting = useWorkspaceStore((s) => s.setAlmanacLighting);
  const setActiveInteraction = useWorkspaceStore((s) => s.setActiveInteraction);

  const [pickedCoord, setPickedCoord] = useState<{ lon: number; lat: number } | null>(null);
  const [dateTime, setDateTime] = useState(() => new Date().toISOString().slice(0, 16));

  const target = pickedCoord ?? { lon: cameraCenter.lon, lat: cameraCenter.lat };

  const solar = useMemo(
    () => computeSolarData(target.lat, target.lon, dateTime),
    [target.lat, target.lon, dateTime]
  );

  const handleReset = () => {
    setActiveInteraction(null);
    setAlmanacLighting(false);
    setPickedCoord(null);
    setDateTime(new Date().toISOString().slice(0, 16));
  };

  return (
    <FeatureCardShell
      title="ALMANAC"
      subtitle="Solar & lunar ephemeris + globe lighting"
      icon={<Sun className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Almanac"
    >
      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">
            Location: {target.lat.toFixed(3)}°, {target.lon.toFixed(3)}°
          </span>
          <button
            type="button"
            onClick={() =>
              setActiveInteraction({
                toolId: "almanac",
                hint: "Almanac: Click globe to inspect solar/lunar data",
                onLeftClick: (pt) => {
                  setPickedCoord({ lon: pt.lon, lat: pt.lat });
                  setActiveInteraction(null);
                },
                onRightClick: () => setActiveInteraction(null),
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2 py-1 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-100"
          >
            <Crosshair className="h-3 w-3" /> Pick Point
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Date & Time (UTC)</span>
          <input
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-800"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-200 bg-white p-2.5">
          <span className="text-[10px] font-bold uppercase text-slate-400">Sun Azimuth</span>
          <p className="text-sm font-bold text-slate-900">{solar.azimuthDeg.toFixed(1)}°</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-2.5">
          <span className="text-[10px] font-bold uppercase text-slate-400">Sun Elevation</span>
          <p className="text-sm font-bold text-slate-900">{solar.elevationDeg.toFixed(1)}°</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-2.5">
          <span className="text-[10px] font-bold uppercase text-slate-400">Sunrise / Sunset</span>
          <p className="text-xs font-bold text-slate-900">
            {solar.sunriseLocal} / {solar.sunsetLocal}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-2.5">
          <span className="text-[10px] font-bold uppercase text-slate-400">Moon Illumination</span>
          <p className="text-sm font-bold text-slate-900">{solar.moonIllum}%</p>
        </div>
      </div>

      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5">
        <span className="font-semibold text-slate-800">Enable Globe Solar Terminator</span>
        <input
          type="checkbox"
          checked={almanacLighting}
          onChange={(e) => setAlmanacLighting(e.target.checked)}
          className="h-4 w-4 accent-cyan-600"
        />
      </label>
    </FeatureCardShell>
  );
}
