'use client';

import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import { cn } from '@/lib/utils';

export interface RadarScoreDatum {
  topic: string;
  percentage: number;
}

/**
 * Biểu đồ **radar theo chủ đề** (Recharts) kèm **bảng dữ liệu thay thế** cho
 * trình đọc màn hình — yêu cầu trợ năng của mốc 4.
 *
 * Component này luôn được nạp động (`next/dynamic` + `ssr: false`) ở nơi dùng để
 * không đưa Recharts vào gói JavaScript ban đầu.
 */
export function RadarScoreChart({
  data,
  ariaLabel,
  tableCaption,
  valueSuffix = '%',
  height = 280,
  className,
}: {
  data: RadarScoreDatum[];
  ariaLabel: string;
  tableCaption: string;
  valueSuffix?: string;
  height?: number;
  className?: string;
}) {
  return (
    <div className={cn('w-full', className)}>
      <div style={{ height }} role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
            <PolarGrid stroke="hsl(var(--border))" />
            <PolarAngleAxis
              dataKey="topic"
              tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
              tickCount={5}
            />
            <Tooltip
              contentStyle={{
                borderRadius: 12,
                border: '1px solid hsl(var(--border))',
                background: 'hsl(var(--popover))',
                fontSize: 12,
              }}
              formatter={(value) => [`${Number(value)}${valueSuffix}`, '']}
            />
            <Radar
              name={ariaLabel}
              dataKey="percentage"
              stroke="hsl(var(--primary))"
              fill="hsl(var(--primary))"
              fillOpacity={0.35}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      {/* Bảng dữ liệu thay thế: cùng thông tin cho trình đọc màn hình và khi in */}
      <table className="sr-only">
        <caption>{tableCaption}</caption>
        <thead>
          <tr>
            <th scope="col">Chủ đề</th>
            <th scope="col">Tỉ lệ đúng</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.topic}>
              <th scope="row">{row.topic}</th>
              <td>
                {row.percentage}
                {valueSuffix}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
