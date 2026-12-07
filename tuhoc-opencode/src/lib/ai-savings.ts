import type { AiUsageLog, AiSavingsBreakdown } from '@/types';
import { AI_MOCK_PRICING } from '@/lib/constants';

/**
 * **CÔNG THỨC "TIẾT KIỆM ƯỚC TÍNH"** (mốc 7a, siết lại ở 7c.2).
 *
 * Đơn vị đối chiếu: "nếu MỌI lượt gọi đều dùng model mạnh" — chi phí giả định của
 * TỪNG yêu cầu là số token của yêu cầu đó nhân giá model mạnh
 * (`AI_MOCK_PRICING['strong-v3']`). Không có tỉ lệ hay số tiền thiết kế nào được
 * gõ cứng trong dashboard: mọi con số đều chạy qua hàm thuần này.
 *
 *   hypotheticalTokens    = Σ_logs tokenGiảĐịnh(log)
 *   hypotheticalCostUsd   = (hypotheticalTokens / 1000) × priceStrong
 *   actualTokens          = Σ_logs tokenThật(log)       (chỉ lượt đi model)
 *   actualCostUsd         = Σ_logs costUsd              (lượt miễn phí = 0)
 *   savingsUsd            = hypotheticalCostUsd − actualCostUsd
 *   savingsPercent        = savingsUsd / hypotheticalCostUsd
 *   tokensSaved           = hypotheticalTokens − actualTokens
 *
 * Quy ước token:
 * - Lượt FAQ/cache/diễn đàn/truy xuất/từ chối thiếu ngữ cảnh không gọi model nên
 *   `totalTokens` thường = 0. Khi đối chiếu "luôn dùng model mạnh" ta dùng mốc
 *   tham chiếu 1.000 token (hằng số duy nhất `HYPOTHETICAL_REFERENCE_TOKENS`).
 * - Lượt bị từ chối do **vi phạm chính sách** (`origin = refused`) không được
 *   tính vào cả chi phí giả định lẫn chi phí thực tế: hệ thống nào cũng phải chặn
 *   trước khi gọi model.
 */
const PRICE_STRONG = AI_MOCK_PRICING['strong-v3'];
const PRICE_SMALL = AI_MOCK_PRICING['small-rag-v2'];

/** Kênh miễn phí: không gọi model, không tiêu token thật */
const FREE_ORIGINS: ReadonlySet<AiUsageLog['origin']> = new Set([
  'faq',
  'cache',
  'forum',
  'no-context',
  'document-retrieval',
]);

/** Số token tham chiếu cho một lượt miễn phí không ghi token thật */
export const HYPOTHETICAL_REFERENCE_TOKENS = 1_000;

/** Các origin thực sự đi qua model (có tiêu token thật) */
function isModelOrigin(origin: AiUsageLog['origin']): boolean {
  return origin === 'document-small-model' || origin === 'strong-model';
}

/** Số token dùng để đối chiếu "nếu lượt này đi model mạnh" */
export function hypotheticalTokensOf(log: AiUsageLog): number {
  if (log.origin === 'refused') return 0;
  return log.totalTokens > 0 ? log.totalTokens : HYPOTHETICAL_REFERENCE_TOKENS;
}

/** Chi phí giả định của một log nếu được gọi model mạnh */
export function hypotheticalCostOf(log: AiUsageLog): number {
  return (hypotheticalTokensOf(log) / 1000) * PRICE_STRONG;
}

/**
 * Tính phân tích "tiết kiệm ước tính" cho một danh sách nhật ký AI.
 * Hàm thuần, không đọc state — dùng được cho tổng, theo ngày, theo môn…
 */
export function estimateSavings(logs: AiUsageLog[]): AiSavingsBreakdown {
  let hypotheticalTokens = 0;
  let actualTokens = 0;
  let hypotheticalCostUsd = 0;
  let actualCostUsd = 0;
  let freeRequestCount = 0;
  let smallModelRequestCount = 0;
  let strongModelRequestCount = 0;

  logs.forEach((log) => {
    if (log.origin === 'refused') return;

    const hypothetical = hypotheticalTokensOf(log);
    const actual = isModelOrigin(log.origin) ? log.totalTokens : 0;

    hypotheticalTokens += hypothetical;
    actualTokens += actual;
    hypotheticalCostUsd += (hypothetical / 1000) * PRICE_STRONG;
    actualCostUsd += log.costUsd;

    if (FREE_ORIGINS.has(log.origin)) freeRequestCount += 1;
    else if (log.origin === 'document-small-model') smallModelRequestCount += 1;
    else if (log.origin === 'strong-model') strongModelRequestCount += 1;
  });

  hypotheticalCostUsd = Number(hypotheticalCostUsd.toFixed(6));
  actualCostUsd = Number(actualCostUsd.toFixed(6));
  const savingsUsd = Number((hypotheticalCostUsd - actualCostUsd).toFixed(6));
  const savingsPercent =
    hypotheticalCostUsd > 0 ? Number(((hypotheticalCostUsd - actualCostUsd) / hypotheticalCostUsd).toFixed(6)) : 0;

  return {
    requestCount: logs.length,
    hypotheticalCostUsd,
    actualCostUsd,
    savingsUsd,
    savingsPercent,
    hypotheticalTokens,
    actualTokens,
    tokensSaved: Math.max(0, hypotheticalTokens - actualTokens),
    freeRequestCount,
    smallModelRequestCount,
    strongModelRequestCount,
  };
}

export interface DailySavingsPoint {
  date: string;
  baselineUsd: number;
  optimizedUsd: number;
  savingsUsd: number;
  requestCount: number;
}

export interface CumulativeSavingsPoint {
  date: string;
  cumulativeBaselineUsd: number;
  cumulativeOptimizedUsd: number;
  savingsUsd: number;
}

export interface CumulativeSavingsResult {
  daily: DailySavingsPoint[];
  cumulative: CumulativeSavingsPoint[];
  totals: AiSavingsBreakdown;
}

/**
 * Dựng chuỗi ngày + tích lũy **từ chính nhật ký**.
 *
 * Đoạn cốt lõi (dùng đúng trong dashboard /admin/ai):
 *
 * ```ts
 * const day = estimateSavings(dayLogs);
 * cumulativeBaselineUsd += day.hypotheticalCostUsd;
 * cumulativeOptimizedUsd += day.actualCostUsd;
 * const savingsUsd = cumulativeBaselineUsd - cumulativeOptimizedUsd;
 * ```
 */
export function calculateCumulativeSavings(
  logs: AiUsageLog[],
  options: { days?: number; endDate?: Date } = {},
): CumulativeSavingsResult {
  const days = Math.max(1, options.days ?? 14);
  const endDate = options.endDate ?? new Date();
  const daily: DailySavingsPoint[] = [];
  const cumulative: CumulativeSavingsPoint[] = [];

  let cumulativeBaselineUsd = 0;
  let cumulativeOptimizedUsd = 0;

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(endDate);
    date.setDate(date.getDate() - offset);
    const dateStr = date.toISOString().slice(0, 10);
    const dayLogs = logs.filter((log) => log.createdAt.slice(0, 10) === dateStr);
    const day = estimateSavings(dayLogs);

    daily.push({
      date: dateStr,
      baselineUsd: day.hypotheticalCostUsd,
      optimizedUsd: day.actualCostUsd,
      savingsUsd: day.savingsUsd,
      requestCount: day.requestCount,
    });

    cumulativeBaselineUsd += day.hypotheticalCostUsd;
    cumulativeOptimizedUsd += day.actualCostUsd;

    cumulative.push({
      date: dateStr,
      cumulativeBaselineUsd: Number(cumulativeBaselineUsd.toFixed(6)),
      cumulativeOptimizedUsd: Number(cumulativeOptimizedUsd.toFixed(6)),
      savingsUsd: Number((cumulativeBaselineUsd - cumulativeOptimizedUsd).toFixed(6)),
    });
  }

  return {
    daily,
    cumulative,
    totals: estimateSavings(logs),
  };
}

/** Danh sách giá để đối chiếu trong test/báo cáo (USD/1.000 token) */
export const AI_SAVINGS_PRICING = { strong: PRICE_STRONG, small: PRICE_SMALL } as const;
