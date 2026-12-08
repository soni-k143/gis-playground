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
 * Floating card matching the light LAYER CONTROL card design.
 * Clicking `X` closes ONLY the card UI — active overlays/results stay on the map
 * until the user explicitly triggers Reset or Clear All.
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

  return (
    <div
      className={`pointer-events-auto flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-md ${widthClass}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-slate-800">{icon}</span>
            <h2 className="truncate text-sm font-bold tracking-wide text-slate-900 uppercase">
              {title}
            </h2>
          </div>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpenPanelId(null)}
          title="Close card (keeps active feature on map)"
          className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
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
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/90 px-4 py-2.5">
          <span className="text-[11px] text-slate-500">
            Closing keeps feature active on map
          </span>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {resetLabel}
          </button>
        </div>
      )}
    </div>
  );
}
