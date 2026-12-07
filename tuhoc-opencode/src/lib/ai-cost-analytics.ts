import type { AdminUser, AiCostAnalytics } from '@/types/admin';
import type { AiUsageLog } from '@/types';
import { analyzeAiLogs } from '@/lib/ai-analytics';
import {
  AI_SAVINGS_PRICING,
  HYPOTHETICAL_REFERENCE_TOKENS,
  calculateCumulativeSavings,
  estimateSavings,
} from '@/lib/ai-savings';

interface CostGroup {
  costUsd: number;
  baselineCostUsd: number;
  savingsUsd: number;
}

function groupCosts(
  logs: AiUsageLog[],
  keyOf: (log: AiUsageLog) => string | null,
): Map<string, CostGroup & { logs: AiUsageLog[] }> {
  const groups = new Map<string, { logs: AiUsageLog[] }>();
  for (const log of logs) {
    const key = keyOf(log);
    if (!key) continue;
    const group = groups.get(key) ?? { logs: [] };
    group.logs.push(log);
    groups.set(key, group);
  }

  const result = new Map<string, CostGroup & { logs: AiUsageLog[] }>();
  for (const [key, group] of groups) {
    const savings = estimateSavings(group.logs);
    result.set(key, {
      logs: group.logs,
      baselineCostUsd: savings.hypotheticalCostUsd,
      costUsd: savings.actualCostUsd,
      savingsUsd: savings.savingsUsd,
    });
  }
  return result;
}

function percentOf(value: number, total: number): number {
  return total > 0 ? Number(((value / total) * 100).toFixed(1)) : 0;
}

/**
 * Tính toàn bộ số liệu `/admin/ai` từ nhật ký `AiUsageLog`.
 *
 * Hàm thuần, không đọc state: admin.mock chỉ truyền log + người dùng + trần ngân
 * sách vào. Nhờ vậy test có thể dựng đúng 100 log và so khớp số tính tay.
 */
export function buildAiCostAnalytics(
  logs: AiUsageLog[],
  options: {
    budgetLimitUsd: number;
    users: AdminUser[];
    now?: Date;
  },
): AiCostAnalytics {
  const { budgetLimitUsd, users, now = new Date() } = options;
  const totals = estimateSavings(logs);
  const analytics = analyzeAiLogs(logs, budgetLimitUsd);
  const trend = calculateCumulativeSavings(logs, { days: 14, endDate: now });

  const userById = new Map(users.map((user) => [user.id, user]));

  const courseGroups = groupCosts(logs, (log) => log.courseId || 'crs_other');
  const costByCourse = Array.from(courseGroups.entries())
    .map(([courseId, group]) => ({
      courseId,
      courseName: group.logs[0]?.courseName || 'Khác',
      costUsd: Number(group.costUsd.toFixed(2)),
      baselineCostUsd: Number(group.baselineCostUsd.toFixed(2)),
      savingsUsd: Number(group.savingsUsd.toFixed(2)),
      percentage: percentOf(group.costUsd, totals.actualCostUsd),
    }))
    .sort((a, b) => b.costUsd - a.costUsd);

  const featureGroups = groupCosts(logs, (log) => log.feature || 'chat');
  const costByFeature = Array.from(featureGroups.entries())
    .map(([feature, group]) => ({
      feature,
      costUsd: Number(group.costUsd.toFixed(2)),
      baselineCostUsd: Number(group.baselineCostUsd.toFixed(2)),
      savingsUsd: Number(group.savingsUsd.toFixed(2)),
      percentage: percentOf(group.costUsd, totals.actualCostUsd),
    }))
    .sort((a, b) => b.costUsd - a.costUsd);

  const classGroups = groupCosts(logs, (log) => {
    const user = userById.get(log.userId);
    return user?.role === 'student' ? user.className ?? null : null;
  });
  const costByClass = Array.from(classGroups.entries())
    .map(([className, group]) => ({
      className,
      costUsd: Number(group.costUsd.toFixed(2)),
      baselineCostUsd: Number(group.baselineCostUsd.toFixed(2)),
      savingsUsd: Number(group.savingsUsd.toFixed(2)),
      percentage: percentOf(group.costUsd, totals.actualCostUsd),
    }))
    .sort((a, b) => b.costUsd - a.costUsd);

  const costByCohort = costByClass.map((row) => ({
    cohort: row.className,
    costUsd: row.costUsd,
    baselineCostUsd: row.baselineCostUsd,
    savingsUsd: row.savingsUsd,
    percentage: row.percentage,
  }));

  const userGroups = groupCosts(logs, (log) => log.userId);
  const topUsers = Array.from(userGroups.entries())
    .map(([userId, group]) => {
      const user = userById.get(userId);
      return {
        userId,
        maskedName: user ? `SV${user.code.slice(-4)}` : `SV${userId.slice(-4)}`,
        tokenCount: group.logs.reduce((sum, log) => sum + log.totalTokens, 0),
        costUsd: Number(group.costUsd.toFixed(2)),
        requestCount: group.logs.length,
      };
    })
    .sort((a, b) => b.costUsd - a.costUsd)
    .slice(0, 5);

  const dailyStats = new Map(
    trend.daily.map((day) => [day.date, analyzeAiLogs(
      logs.filter((log) => log.createdAt.slice(0, 10) === day.date),
    )]),
  );

  const dailyTrends = trend.daily.map((day) => ({
    date: day.date,
    baselineUsd: Number(day.baselineUsd.toFixed(6)),
    optimizedUsd: Number(day.optimizedUsd.toFixed(6)),
    savingsUsd: Number(day.savingsUsd.toFixed(6)),
    cacheHits: dailyStats.get(day.date)?.cacheHitCount ?? 0,
    totalRequests: day.requestCount,
  }));

  const cumulativeTrends = trend.cumulative.map((point) => ({
    date: point.date,
    cumulativeBaselineUsd: point.cumulativeBaselineUsd,
    cumulativeOptimizedUsd: point.cumulativeOptimizedUsd,
    savingsUsd: point.savingsUsd,
  }));

  const routingBreakdown = Object.fromEntries(
    Object.entries(analytics.routingDistribution).map(([origin, value]) => [
      origin,
      Number((value.percentage / 100).toFixed(4)),
    ]),
  );

  /**
   * Gom các lượt bị từ chối theo chủ đề/khái niệm + lý do.
   *
   * Chỉ dùng nhãn học phần (đã có trong log) làm chủ đề hiển thị; KHÔNG đọc
   * `promptPreview`/`question` và KHÔNG trả mã sinh viên. Nhờ vậy admin thấy
   * được điểm nghẽn nội dung mà không xem được hội thoại của người học.
   */
  const refusedGroups = new Map<
    string,
    { topic: string; reason: 'out_of_corpus' | 'policy_violation'; count: number; lastAt: string }
  >();
  for (const log of logs) {
    if (log.origin !== 'refused' && log.origin !== 'no-context') continue;
    const reason = log.origin === 'refused' ? ('policy_violation' as const) : ('out_of_corpus' as const);
    const topic = log.courseName?.trim() ?? '';
    const key = `${topic}|${reason}`;
    const current = refusedGroups.get(key);
    if (current) {
      current.count += 1;
      if (log.createdAt > current.lastAt) current.lastAt = log.createdAt;
    } else {
      refusedGroups.set(key, { topic, reason, count: 1, lastAt: log.createdAt });
    }
  }
  const refusedQuestions = Array.from(refusedGroups.values())
    .sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt))
    .slice(0, 20);

  const ceiling = budgetLimitUsd;

  return {
    totalTokens: analytics.totalTokens,
    tokensSaved: totals.tokensSaved,
    costBaselineUsd: totals.hypotheticalCostUsd,
    costOptimizedUsd: totals.actualCostUsd,
    amountSavedUsd: totals.savingsUsd,
    percentageSaved: Number((totals.savingsPercent * 100).toFixed(2)),
    cacheHitRate: analytics.totalRequests > 0 ? analytics.cacheHitCount / analytics.totalRequests : 0,
    p95LatencyMs: analytics.p95LatencyMs,
    routingBreakdown,
    dailyTrends,
    cumulativeTrends,
    costByCourse,
    costByFeature,
    costByClass,
    costByCohort,
    refusedQuestions,
    budgetCeilingUsd: ceiling,
    currentSpendUsd: totals.actualCostUsd,
    thresholds: [
      { level: 70, thresholdUsd: ceiling * 0.7, isTriggered: totals.actualCostUsd >= ceiling * 0.7, action: 'warn_email' },
      { level: 90, thresholdUsd: ceiling * 0.9, isTriggered: totals.actualCostUsd >= ceiling * 0.9, action: 'soft_throttle' },
      { level: 100, thresholdUsd: ceiling, isTriggered: totals.actualCostUsd >= ceiling, action: 'hard_cutoff' },
    ],
    formula: {
      name: 'Tiết kiệm AI (tính từng yêu cầu trong AiUsageLog)',
      description:
        'Chi phí cơ sở = Σ số token của từng yêu cầu × giá model mạnh. Chi phí tối ưu = Σ costUsd thực tế. ' +
        'Tiết kiệm = chi phí cơ sở − chi phí tối ưu. Câu bị từ chối do vi phạm chính sách không được tính.',
      assumptions: [
        `Giá model mạnh (strong-v3): $${AI_SAVINGS_PRICING.strong}/1.000 token`,
        `Giá model nhỏ (small-rag-v2): $${AI_SAVINGS_PRICING.small}/1.000 token`,
        `Lượt miễn phí (FAQ/Cache/Diễn đàn/truy xuất) không ghi token thật được quy đổi ${HYPOTHETICAL_REFERENCE_TOKENS.toLocaleString('vi-VN')} token tham chiếu khi đối chiếu`,
        'Mọi số liệu lấy trực tiếp từ AiUsageLog; không dùng tỉ lệ tiết kiệm thiết kế',
        'P95, cache hit và phân luồng lấy từ ai-analytics.ts',
      ],
    },
    topUsers,
  };
}
