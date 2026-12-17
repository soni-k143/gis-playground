"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Sun, Crosshair, Info } from "lucide-react";
import FeatureCardShell from "../FeatureCardShell";
import { useWorkspace } from "../WorkspaceContext";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";
import {
  createClampedLabel,
  createPinBillboard,
} from "@/src/lib/workspace/cesiumHelpers";

const FEATURE_KEY = "almanac";

function getMoonPhaseName(cycleDay: number): string {
  if (cycleDay < 1.8) return "New Moon";
  if (cycleDay < 5.5) return "Waxing Crescent";
  if (cycleDay < 9.2) return "First Quarter";
  if (cycleDay < 12.9) return "Waxing Gibbous";
  if (cycleDay < 16.6) return "Full Moon";
  if (cycleDay < 20.3) return "Waning Gibbous";
  if (cycleDay < 24.0) return "Last Quarter";
  if (cycleDay < 27.7) return "Waning Crescent";
  return "New Moon";
}

/** NOAA-style solar azimuth, elevation, sunrise, sunset, daylight & lunar phase calculator. */
function computeSolarData(latDeg: number, lonDeg: number, utcIsoNoZ: string) {
  const d = new Date(utcIsoNoZ.endsWith("Z") ? utcIsoNoZ : `${utcIsoNoZ}Z`);
  const validDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const startOfYear = new Date(Date.UTC(validDate.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((validDate.getTime() - startOfYear.getTime()) / 86_400_000) + 1;
  const utcHours = validDate.getUTCHours() + validDate.getUTCMinutes() / 60;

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

  const cosHaSunrise =
    Math.cos(90.833 * rad) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl);
  const haSunriseDeg =
    Math.abs(cosHaSunrise) <= 1 ? Math.acos(cosHaSunrise) / rad : cosHaSunrise > 1 ? 0 : 180;

  const sunriseUtcMin = 720 - 4 * (lonDeg + haSunriseDeg) - eqTime;
  const sunsetUtcMin = 720 - 4 * (lonDeg - haSunriseDeg) - eqTime;
  const daylightMin = Math.max(0, sunsetUtcMin - sunriseUtcMin);

  const fmtLocal = (utcMin: number) => {
    const offsetMin = -new Date().getTimezoneOffset();
    const total = ((Math.round(utcMin + offsetMin) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(total / 60)).padStart(2, "0");
    const mm = String(total % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  const daysSinceRef = (validDate.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000;
  const cycle = ((daysSinceRef % 29.53059) + 29.53059) % 29.53059;
  const moonIllum = Math.round(((1 - Math.cos((2 * Math.PI * cycle) / 29.53059)) / 2) * 100);

  return {
    dateObj: validDate,
    azimuthDeg,
    elevationDeg,
    sunriseLocal: fmtLocal(sunriseUtcMin),
    sunsetLocal: fmtLocal(sunsetUtcMin),
    solarNoonLocal: fmtLocal(720 - 4 * lonDeg - eqTime),
    daylightStr: `${Math.floor(daylightMin / 60)}h ${Math.round(daylightMin % 60)}m`,
    moonIllum,
    moonPhase: getMoonPhaseName(cycle),
    isDaylight: elevationDeg > 0,
  };
}

export default function AlmanacPanel() {
  const { viewerRef, cesiumRef, registerEntities, clearFeatureEntities } = useWorkspace();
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

  // Sync Cesium clock time so the globe's day/night terminator matches selected UTC time
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium) return;
    viewer.clock.currentTime = Cesium.JulianDate.fromDate(solar.dateObj);
    viewer.scene.requestRender();
  }, [solar.dateObj, almanacLighting, viewerRef, cesiumRef]);

  const handlePickPoint = () => {
    setActiveInteraction({
      toolId: "almanac",
      hint: "Almanac: Click globe to inspect solar/lunar ephemeris",
      onLeftClick: (pt) => {
        const viewer = viewerRef.current;
        const Cesium = cesiumRef.current;
        setPickedCoord({ lon: pt.lon, lat: pt.lat });
        if (viewer && Cesium) {
          clearFeatureEntities(FEATURE_KEY);
          viewer.entities.add({
            id: "almanac-pin",
            position: Cesium.Cartesian3.fromDegrees(pt.lon, pt.lat),
            billboard: createPinBillboard(Cesium, "#f59e0b"),
            label: createClampedLabel(Cesium, `Almanac (${pt.lat.toFixed(2)}°, ${pt.lon.toFixed(2)}°)`),
          });
          registerEntities(FEATURE_KEY, ["almanac-pin"]);
          viewer.scene.requestRender();
        }
        setActiveInteraction(null);
      },
      onRightClick: () => setActiveInteraction(null),
    });
  };

  const handleReset = () => {
    setActiveInteraction(null);
    clearFeatureEntities(FEATURE_KEY);
    setAlmanacLighting(false);
    setPickedCoord(null);
    setDateTime(new Date().toISOString().slice(0, 16));
  };

  // Compass coordinates for Sun Azimuth / Elevation dial
  const azRad = ((solar.azimuthDeg - 90) * Math.PI) / 180;
  const rDist = Math.max(0, (90 - Math.max(0, solar.elevationDeg)) / 90) * 34;
  const sunX = 48 + rDist * Math.cos(azRad);
  const sunY = 48 + rDist * Math.sin(azRad);

  return (
    <FeatureCardShell
      title="ALMANAC"
      subtitle="Solar/lunar sky position, daylight & terminator shadow"
      icon={<Sun className="h-4 w-4" />}
      onReset={handleReset}
      resetLabel="Reset Almanac"
    >
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-2.5 py-2 text-[11px] text-amber-900">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
        <span>
          Computes sun azimuth/elevation, sunrise–sunset, daylight window & moon phase for any coordinate & UTC time. Enable terminator below to see live Earth shadow.
        </span>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">
            Location: {target.lat.toFixed(3)}°, {target.lon.toFixed(3)}°
          </span>
          <button
            type="button"
            onClick={handlePickPoint}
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

      {/* Sky Compass + Daylight Badge */}
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-950 p-3 text-slate-100">
        <svg width={96} height={96} viewBox="0 0 96 96" className="shrink-0">
          <circle cx={48} cy={48} r={40} fill="#0f172a" stroke="#334155" strokeWidth={1.5} />
          <circle cx={48} cy={48} r={22} fill="none" stroke="#1e293b" strokeDasharray="3 3" />
          <text x={48} y={14} textAnchor="middle" fontSize={8} fill="#94a3b8" fontWeight="bold">N</text>
          <text x={83} y={51} textAnchor="middle" fontSize={8} fill="#94a3b8" fontWeight="bold">E</text>
          <text x={48} y={88} textAnchor="middle" fontSize={8} fill="#94a3b8" fontWeight="bold">S</text>
          <text x={13} y={51} textAnchor="middle" fontSize={8} fill="#94a3b8" fontWeight="bold">W</text>
          <line x1={48} y1={48} x2={sunX} y2={sunY} stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="2 2" />
          <circle
            cx={sunX}
            cy={sunY}
            r={6}
            fill={solar.isDaylight ? "#fbbf24" : "#64748b"}
            stroke="#ffffff"
            strokeWidth={1.5}
          />
        </svg>

        <div className="flex-1 space-y-1 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Condition:</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                solar.isDaylight ? "bg-amber-500/20 text-amber-300" : "bg-indigo-500/20 text-indigo-300"
              }`}
            >
              {solar.isDaylight ? "Daylight" : "Night / Twilight"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Solar Noon:</span>
            <strong>{solar.solarNoonLocal}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Day Length:</span>
            <strong>{solar.daylightStr}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Lunar Phase:</span>
            <strong className="text-cyan-300">{solar.moonPhase}</strong>
          </div>
        </div>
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
