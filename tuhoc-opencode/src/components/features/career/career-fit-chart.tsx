'use client';

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/utils';

export interface CareerFitDatum {
  trackId: string;
  name: string;
  fitScore: number;
  interestScore: number;
  masteryScore: number;
  colorHex: string;
}

/**
 * Biểu đồ **mức độ phù hợp theo hướng nghề** (Recharts) kèm **bảng dữ liệu thay thế**
 * cho trình đọc màn hình. Luôn được nạp động ở nơi dùng để không tăng gói ban đầu.
 */
export function CareerFitChart({
  data,
  ariaLabel,
  tableCaption,
  labels,
  height = 320,
  className,
}: {
  data: CareerFitDatum[];
  ariaLabel: string;
  tableCaption: string;
  labels: { track: string; fit: string; interest: string; mastery: string };
  height?: number;
  className?: string;
}) {
  return (
    <div className={cn('w-full', className)}>
      <div style={{ height }} role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
            <CartesianGrid stroke="hsl(var(--border))" horizontal={false} />
            <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
            <YAxis
              type="category"
              dataKey="name"
              width={112}
              tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
            />
            <Tooltip
              contentStyle={{
                borderRadius: 12,
                border: '1px solid hsl(var(--border))',
                background: 'hsl(var(--popover))',
                fontSize: 12,
              }}
              formatter={(value) => [`${Number(value)}%`, '']}
            />
            <Bar dataKey="fitScore" radius={[0, 6, 6, 0]}>
              {data.map((row) => (
                <Cell key={row.trackId} fill={row.colorHex} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <table className="sr-only">
        <caption>{tableCaption}</caption>
        <thead>
          <tr>
            <th scope="col">{labels.track}</th>
            <th scope="col">{labels.fit}</th>
            <th scope="col">{labels.interest}</th>
            <th scope="col">{labels.mastery}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.trackId}>
              <th scope="row">{row.name}</th>
              <td>{row.fitScore}</td>
              <td>{row.interestScore}</td>
              <td>{row.masteryScore}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
