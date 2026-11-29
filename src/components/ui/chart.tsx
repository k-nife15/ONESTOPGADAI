"use client";

import * as React from "react";
import * as RechartsPrimitive from "recharts";

export type ChartConfig = {
  [k in string]: {
    label?: React.ReactNode;
    color?: string;
  };
};

type ChartContextProps = {
  config: ChartConfig;
};

const ChartContext = React.createContext<ChartContextProps | null>(null);

export function useChart() {
  const context = React.useContext(ChartContext);
  if (!context) {
    throw new Error("useChart must be used within a <ChartContainer />");
  }
  return context;
}

export function ChartContainer({
  id,
  className = "",
  children,
  config,
}: {
  id?: string;
  className?: string;
  config: ChartConfig;
  children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"];
}) {
  const uniqueId = React.useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, "")}`;

  const cssVars = Object.entries(config).reduce<Record<string, string>>((acc, [key, value]) => {
    if (value.color) {
      acc[`--color-${key}`] = value.color;
    }
    return acc;
  }, {});

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-chart={chartId}
        style={cssVars as React.CSSProperties}
        className={`w-full text-xs [&_.recharts-cartesian-axis-tick_text]:fill-[#5F6B65] [&_.recharts-cartesian-grid_line]:stroke-[#E1E5E2] [&_.recharts-curve.recharts-tooltip-cursor]:stroke-[#0B5D3B]/35 [&_.recharts-surface]:outline-none ${className}`}
      >
        <RechartsPrimitive.ResponsiveContainer width="100%" height="100%">
          {children}
        </RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

export const ChartTooltip = RechartsPrimitive.Tooltip;
