"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

/**
 * Shared Segarkan button that triggers an optional client reload callback
 * plus router.refresh() and notification sync.
 */
export function RefreshButton({
  onRefresh,
  className = "",
}: {
  onRefresh?: () => Promise<void> | void;
  className?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  const spinning = busy || isPending;

  const handleClick = async () => {
    setBusy(true);
    try {
      if (onRefresh) {
        await onRefresh();
      }
      startTransition(() => {
        router.refresh();
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("osg:refresh-notifications"));
      }
    } finally {
      setTimeout(() => setBusy(false), 350);
    }
  };

  return (
    <button
      type="button"
      disabled={spinning}
      onClick={handleClick}
      title="Muat ulang data terbaru"
      className={`h-9 px-3.5 rounded-xl border border-[#E1E5E2] bg-white hover:bg-[#F6F7F5] text-xs font-bold text-[#1B2420] inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs disabled:opacity-60 ${className}`}
    >
      <RefreshCw className={`w-3.5 h-3.5 text-[#0B5D3B] ${spinning ? "animate-spin" : ""}`} />
      Segarkan
    </button>
  );
}
