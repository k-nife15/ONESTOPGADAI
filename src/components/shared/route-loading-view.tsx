"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { AppShell } from "./app-shell";

/**
 * Shared route-transition loading skeleton displayed inside AppShell
 * while dynamic server pages fetch data from PostgreSQL.
 */
export function RouteLoadingView() {
  return (
    <AppShell isRouteLoading>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white px-5 py-4 rounded-2xl border border-[#E1E5E2] shadow-xs">
          <div className="inline-flex items-center gap-2.5 text-xs font-bold text-[#084530]">
            <Loader2 className="w-4 h-4 animate-spin text-[#0B5D3B]" />
            <span>Sedang memuat data halaman...</span>
          </div>
          <div className="h-8 w-36 rounded-xl bg-[#E6F2EC] animate-pulse" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="p-5 rounded-2xl bg-white border border-[#E1E5E2] shadow-xs space-y-3 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="h-3 w-24 rounded bg-[#E1E5E2]" />
                <div className="w-8 h-8 rounded-xl bg-[#E6F2EC]" />
              </div>
              <div className="h-7 w-28 rounded bg-[#E1E5E2]" />
              <div className="h-3 w-20 rounded bg-[#F6F7F5]" />
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-[#E1E5E2] shadow-xs p-5 space-y-4 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-10 rounded-xl bg-[#F6F7F5]" />
            ))}
          </div>
          <div className="space-y-2.5 pt-2">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-11 rounded-xl bg-[#F6F7F5]" />
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
