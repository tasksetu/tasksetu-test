import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

/**
 * Bar Chart Component - Shows comparative data
 * Used for: Workload distribution, team comparison, user task counts
 */
const TaskBarChart = ({
  data = [],
  xKey = "name",
  bars = [],
  title,
  height = 300,
  loading = false,
  horizontal = false,
  maxBarSize,
  stacked = false,
  allowDecimals = true,
}) => {
  const defaultBars = [{ key: "tasks", color: "#3b82f6", name: "Tasks" }];

  const barsToRender = bars.length > 0 ? bars : defaultBars;

  const integerAxisProps = (() => {
    if (allowDecimals) return {};
    const maxVal = data.reduce((acc, row) => {
      if (stacked) {
        const sum = barsToRender.reduce((s, b) => s + (Number(row?.[b.key]) || 0), 0);
        return Math.max(acc, sum);
      }
      const rowMax = barsToRender.reduce((m, b) => Math.max(m, Number(row?.[b.key]) || 0), 0);
      return Math.max(acc, rowMax);
    }, 0);
    const upper = Math.max(4, Math.ceil(maxVal));
    if (upper <= 5) {
      return {
        domain: [0, upper],
        ticks: Array.from({ length: upper + 1 }, (_, i) => i),
        interval: 0,
      };
    }
    const step = Math.ceil(upper / 5);
    const ticks = [];
    for (let v = 0; v < upper; v += step) ticks.push(v);
    ticks.push(ticks[ticks.length - 1] + step);
    return {
      domain: [0, ticks[ticks.length - 1]],
      ticks,
      interval: 0,
    };
  })();

  if (loading) {
    return (
      <div className="bg-white rounded-sm shadow-sm border border-gray-200 p-4">
        {title && (
          <h3 className="text-lg font-semibold text-gray-800 mb-3">{title}</h3>
        )}
        <div className="animate-pulse">
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="bg-white rounded-sm shadow-sm border border-gray-200 p-4">
        {title && (
          <h3 className="text-lg font-semibold text-gray-800 mb-3">{title}</h3>
        )}
        <div className="flex items-center justify-center h-64 text-gray-400">
          <p>No data available</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-sm shadow-sm border border-gray-200 p-4">
      {title && (
        <h3 className="text-lg font-semibold text-gray-800 mb-3">{title}</h3>
      )}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          {horizontal ? (
            <>
              <XAxis type="number" tick={{ fontSize: 12 }} stroke="#9ca3af" />
              <YAxis
                dataKey={xKey}
                type="category"
                tick={{ fontSize: 12 }}
                stroke="#9ca3af"
                width={100}
              />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tick={{ fontSize: 12 }} stroke="#9ca3af" />
              <YAxis tick={{ fontSize: 12 }} stroke="#9ca3af" allowDecimals={allowDecimals} {...integerAxisProps} />
            </>
          )}
          <Tooltip
            contentStyle={{
              backgroundColor: "#fff",
              border: "1px solid #e5e7eb",
              borderRadius: "8px",
              boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
            }}
          />
          <Legend wrapperStyle={{ paddingTop: "20px" }} iconType="rect" />
          {barsToRender.map((bar, index) => (
            <Bar
              key={bar.key || index}
              dataKey={bar.key}
              fill={bar.color}
              name={bar.name}
              radius={stacked ? [0, 0, 0, 0] : [4, 4, 0, 0]}
              maxBarSize={maxBarSize}
              stackId={stacked ? "stack" : undefined}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default TaskBarChart;
