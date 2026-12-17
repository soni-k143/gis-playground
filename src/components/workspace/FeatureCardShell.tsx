"use client";

import React from "react";
import { RotateCcw, X } from "lucide-react";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

interface FeatureCardShellProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onReset?: () => void;
  resetLabel?: string;
  children: React.ReactNode;
  widthClass?: string;
}

/**
 * Floating card matching the LAYER CONTROL card design, adapting cleanly to
 * Light / Dark mode and custom accent color. Clicking `X` closes ONLY the card UI —
 * active overlays/results stay on the map until explicit Reset or Clear All.
 */
export default function FeatureCardShell({
  title,
  subtitle,
  icon,
  onReset,
  resetLabel = "Reset",
  children,
  widthClass = "w-[360px]",
}: FeatureCardShellProps) {
  const setOpenPanelId = useWorkspaceStore((s) => s.setOpenPanelId);
  const theme = useWorkspaceStore((s) => s.theme);
  const themeColor = useWorkspaceStore((s) => s.themeColor);
  const isDark = theme === "dark";

  return (
    <div
      className={`pointer-events-auto flex max-h-[calc(100vh-6rem)] flex-col overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-md ${
        isDark
          ? "workspace-card-dark border-slate-700 bg-[#0b182e]/95 text-slate-100"
          : "border-slate-200/80 bg-white/95 text-slate-900"
      } ${widthClass}`}
      style={{ borderTop: `3px solid ${themeColor}` }}
    >
      {/* Header */}
      <div
        className={`flex items-start justify-between gap-2 border-b px-4 py-3 ${
          isDark ? "border-slate-700/80" : "border-slate-200"
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span style={{ color: themeColor }}>{icon}</span>
            <h2
              className={`truncate text-sm font-bold tracking-wide uppercase ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            >
              {title}
            </h2>
          </div>
          {subtitle && (
            <p className={`mt-0.5 text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              {subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpenPanelId(null)}
          title="Close card (keeps active feature on map)"
          className={`rounded-lg p-1 transition ${
            isDark
              ? "text-slate-400 hover:bg-slate-800 hover:text-white"
              : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-xs">
        {children}
      </div>

      {/* Footer with explicit Reset */}
      {onReset && (
        <div
          className={`flex items-center justify-between border-t px-4 py-2.5 ${
            isDark
              ? "border-slate-700/80 bg-[#081222]/90"
              : "border-slate-200 bg-slate-50/90"
          }`}
        >
          <span className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            Closing keeps feature active on map
          </span>
          <button
            type="button"
            onClick={onReset}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              isDark
                ? "border-red-500/40 bg-red-950/60 text-red-300 hover:bg-red-900/70"
                : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {resetLabel}
          </button>
        </div>
      )}
    </div>
  );
}
