import type { AiUsageLog } from '@/types';

export interface AiAnalyticsSummary {
  totalRequests: number;
  totalTokens: number;
  totalCostUsd: number;
  cacheHitCount: number;
  cacheHitRate: number; // 0 - 100%
  p95LatencyMs: number;
  routingDistribution: Record<
    AiUsageLog['origin'],
    { count: number; percentage: number }
  >;
  budgetAlert: {
    spentUsd: number;
    budgetLimitUsd: number;
    usagePercent: number; // 0 - 100%
    status: 'normal' | 'warn-70' | 'critical-90' | 'exhausted-100';
    message: string;
  };
}

/**
 * Tính P95 (95th percentile) của độ trễ
 */
export function calculateP95(latencies: number[]): number {
  if (latencies.length === 0) return 0;
  const sorted = [...latencies].sort((a, b) => a - b);
  const index = Math.ceil(0.95 * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(index, sorted.length - 1))]!;
}

/**
 * Đánh giá mức trần chi tiêu theo ngưỡng 70% / 90% / 100% (Mốc 7a)
 */
export function assessBudgetAlert(spentUsd: number, budgetLimitUsd: number) {
  if (budgetLimitUsd <= 0) {
    return {
      spentUsd,
      budgetLimitUsd,
      usagePercent: 0,
      status: 'normal' as const,
      message: 'Chưa thiết lập ngân sách chi tiêu.',
    };
  }

  const usagePercent = Number(((spentUsd / budgetLimitUsd) * 100).toFixed(2));

  if (usagePercent >= 100) {
    return {
      spentUsd,
      budgetLimitUsd,
      usagePercent,
      status: 'exhausted-100' as const,
      message: `Đã dùng ${usagePercent}% ngân sách — chạm hoặc vượt trần ngân sách tháng ($${spentUsd}/$${budgetLimitUsd}).`,
    };
  }
  if (usagePercent >= 90) {
    return {
      spentUsd,
      budgetLimitUsd,
      usagePercent,
      status: 'critical-90' as const,
      message: `Cảnh báo nghiêm trọng: Đã dùng ${usagePercent}% ngân sách ($${spentUsd}/$${budgetLimitUsd}).`,
    };
  }
  if (usagePercent >= 70) {
    return {
      spentUsd,
      budgetLimitUsd,
      usagePercent,
      status: 'warn-70' as const,
      message: `Cảnh báo chi tiêu: Đã dùng ${usagePercent}% ngân sách ($${spentUsd}/$${budgetLimitUsd}).`,
    };
  }

  return {
    spentUsd,
    budgetLimitUsd,
    usagePercent,
    status: 'normal' as const,
    message: `Ngân sách an toàn (${usagePercent}%).`,
  };
}

/**
 * Phân tích chỉ số hiệu năng và chi phí AI (Mốc 7a)
 */
export function analyzeAiLogs(
  logs: AiUsageLog[],
  budgetLimitUsd = 50,
): AiAnalyticsSummary {
  const totalRequests = logs.length;
  if (totalRequests === 0) {
    return {
      totalRequests: 0,
      totalTokens: 0,
      totalCostUsd: 0,
      cacheHitCount: 0,
      cacheHitRate: 0,
      p95LatencyMs: 0,
      routingDistribution: {
        faq: { count: 0, percentage: 0 },
        cache: { count: 0, percentage: 0 },
        forum: { count: 0, percentage: 0 },
        'document-small-model': { count: 0, percentage: 0 },
        'strong-model': { count: 0, percentage: 0 },
        'no-context': { count: 0, percentage: 0 },
        refused: { count: 0, percentage: 0 },
        'document-retrieval': { count: 0, percentage: 0 },
      },
      budgetAlert: assessBudgetAlert(0, budgetLimitUsd),
    };
  }

  let totalTokens = 0;
  let totalCostUsd = 0;
  let cacheHitCount = 0;
  const latencies: number[] = [];

  const originCounts: Record<AiUsageLog['origin'], number> = {
    faq: 0,
    cache: 0,
    forum: 0,
    'document-small-model': 0,
    'strong-model': 0,
    'no-context': 0,
    refused: 0,
    'document-retrieval': 0,
  };

  logs.forEach((log) => {
    totalTokens += log.totalTokens;
    totalCostUsd += log.costUsd;
    if (log.cacheHit || log.origin === 'cache') {
      cacheHitCount += 1;
    }
    latencies.push(log.latencyMs);
    originCounts[log.origin] = (originCounts[log.origin] ?? 0) + 1;
  });

  totalCostUsd = Number(totalCostUsd.toFixed(6));
  const cacheHitRate = Number(((cacheHitCount / totalRequests) * 100).toFixed(2));
  const p95LatencyMs = calculateP95(latencies);

  const routingDistribution: Record<
    AiUsageLog['origin'],
    { count: number; percentage: number }
  > = {
    faq: { count: originCounts.faq, percentage: Number(((originCounts.faq / totalRequests) * 100).toFixed(2)) },
    cache: { count: originCounts.cache, percentage: Number(((originCounts.cache / totalRequests) * 100).toFixed(2)) },
    forum: { count: originCounts.forum, percentage: Number(((originCounts.forum / totalRequests) * 100).toFixed(2)) },
    'document-small-model': {
      count: originCounts['document-small-model'],
      percentage: Number(((originCounts['document-small-model'] / totalRequests) * 100).toFixed(2)),
    },
    'strong-model': {
      count: originCounts['strong-model'],
      percentage: Number(((originCounts['strong-model'] / totalRequests) * 100).toFixed(2)),
    },
    'no-context': {
      count: originCounts['no-context'],
      percentage: Number(((originCounts['no-context'] / totalRequests) * 100).toFixed(2)),
    },
    refused: {
      count: originCounts.refused,
      percentage: Number(((originCounts.refused / totalRequests) * 100).toFixed(2)),
    },
    'document-retrieval': {
      count: originCounts['document-retrieval'],
      percentage: Number(((originCounts['document-retrieval'] / totalRequests) * 100).toFixed(2)),
    },
  };

  return {
    totalRequests,
    totalTokens,
    totalCostUsd,
    cacheHitCount,
    cacheHitRate,
    p95LatencyMs,
    routingDistribution,
    budgetAlert: assessBudgetAlert(totalCostUsd, budgetLimitUsd),
  };
}
