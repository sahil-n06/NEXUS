// src/components/dashboard/ModelUsagePieChart.tsx

import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';

interface ModelUsageData {
  name: string;
  value: number;
}

interface ModelUsagePieChartProps {
  data: ModelUsageData[];
}

const COLORS = [
  'hsl(180 84% 31%)',  // primary
  'hsl(43 96% 51%)',   // accent
  'hsl(243 75% 59%)',  // indigo
  'hsl(258 90% 66%)',  // violet
  'hsl(160 84% 39%)',  // emerald
];

const normalizeModelName = (name: string): string => {
  if (!name) return 'Unknown';

  const jsonStart = name.indexOf('[{');
  if (jsonStart !== -1) {
    try {
      const jsonPart = name.substring(jsonStart);
      const parsed = JSON.parse(jsonPart);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const names = parsed
          .map((item: any) => item.display_name || item.name)
          .filter((value: any) => value);

        if (names.length > 0) {
          return names.join(' & ');
        }
      }
    } catch {
      return name;
    }
  }

  return name;
};

export const ModelUsagePieChart: React.FC<ModelUsagePieChartProps> = ({ data }) => {
  const normalizedData = data.map((item) => ({
    ...item,
    name: normalizeModelName(item.name),
  }));

  return (
    <ResponsiveContainer width="100%" height={300}>
      <PieChart>
        <Pie
          data={normalizedData}
          cx="50%"
          cy="50%"
          labelLine={false}
          label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
          outerRadius={80}
          fill="hsl(var(--primary))"
          dataKey="value"
        >
          {normalizedData.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{
            backgroundColor: 'hsl(var(--popover))',
            border: '1px solid hsl(var(--border))',
            borderRadius: '8px',
            color: 'hsl(var(--popover-foreground))',
          }}
          formatter={(value, name) => [value, normalizeModelName(String(name))]}
        />
        <Legend 
          verticalAlign="bottom" 
          height={36}
          formatter={(value) => (
            <span style={{ color: 'hsl(var(--foreground))' }}>
              {normalizeModelName(String(value))}
            </span>
          )}
        />
      </PieChart>
    </ResponsiveContainer>
  );
};
