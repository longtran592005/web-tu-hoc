import { describe, expect, it } from 'vitest';
import { analyzeAiLogs, calculateP95, assessBudgetAlert } from '../ai-analytics';
import type { AiUsageLog } from '@/types';

function createLog(index: number, origin: AiUsageLog['origin'], costUsd: number, latencyMs: number, cacheHit = false): AiUsageLog {
  return {
    id: `log_${index}`,
    userId: 'usr_student_01',
    userName: 'Trần Văn Long',
    role: 'student',
    origin,
    model: costUsd > 0 ? 'model' : 'n/a',
    promptTokens: 500,
    completionTokens: 500,
    totalTokens: 1000,
    costUsd,
    latencyMs,
    cacheHit,
    createdAt: new Date().toISOString(),
    feature: 'chat',
  };
}

describe('ai-analytics · tính toán P95 độ trễ', () => {
  it('tính đúng P95 cho mảng độ trễ', () => {
    // 20 giá trị từ 100 đến 2000
    const latencies = Array.from({ length: 20 }, (_, i) => (i + 1) * 100);
    // 95% của 20 phần tử là phần tử thứ 19 (index 18) = 1900ms
    expect(calculateP95(latencies)).toBe(1900);
  });

  it('xử lý mảng rỗng và mảng 1 phần tử', () => {
    expect(calculateP95([])).toBe(0);
    expect(calculateP95([350])).toBe(350);
  });
});

describe('ai-analytics · trần chi tiêu theo ngưỡng 70% / 90% / 100%', () => {
  const budget = 100; // $100

  it('dưới 70% ngân sách: trạng thái normal', () => {
    const alert = assessBudgetAlert(65, budget);
    expect(alert.status).toBe('normal');
    expect(alert.usagePercent).toBe(65);
  });

  it('từ 70% đến <90%: trạng thái warn-70', () => {
    const alert = assessBudgetAlert(75, budget);
    expect(alert.status).toBe('warn-70');
    expect(alert.usagePercent).toBe(75);
  });

  it('từ 90% đến <100%: trạng thái critical-90', () => {
    const alert = assessBudgetAlert(95, budget);
    expect(alert.status).toBe('critical-90');
    expect(alert.usagePercent).toBe(95);
  });

  it('từ 100% trở lên: trạng thái exhausted-100', () => {
    const alert = assessBudgetAlert(102, budget);
    expect(alert.status).toBe('exhausted-100');
    expect(alert.usagePercent).toBe(102);
  });
});

describe('ai-analytics · phân tích tổng hợp nhật ký AI', () => {
  it('tính toán chính xác cache hit rate, tỉ lệ phân luồng và chi phí', () => {
    const logs: AiUsageLog[] = [
      createLog(1, 'faq', 0, 100, true),
      createLog(2, 'cache', 0, 150, true),
      createLog(3, 'forum', 0, 200, true),
      createLog(4, 'document-small-model', 0.0012, 800, false),
      createLog(5, 'strong-model', 0.0090, 1500, false),
    ];

    const result = analyzeAiLogs(logs, 10);
    expect(result.totalRequests).toBe(5);
    expect(result.totalTokens).toBe(5000);
    expect(result.totalCostUsd).toBeCloseTo(0.0102, 4);

    // 3/5 câu trúng cache/faq/forum -> cache hit rate = 60%
    expect(result.cacheHitCount).toBe(3);
    expect(result.cacheHitRate).toBe(60);

    // Phân luồng: mỗi kênh 1 câu = 20%
    expect(result.routingDistribution.faq.count).toBe(1);
    expect(result.routingDistribution.faq.percentage).toBe(20);
    expect(result.routingDistribution.cache.count).toBe(1);
    expect(result.routingDistribution.cache.percentage).toBe(20);
    expect(result.routingDistribution['strong-model'].count).toBe(1);
    expect(result.routingDistribution['strong-model'].percentage).toBe(20);

    // Ngân sách $0.0102 / $10 = 0.1% -> normal
    expect(result.budgetAlert.status).toBe('normal');
  });

  it('xử lý danh sách rỗng an toàn', () => {
    const empty = analyzeAiLogs([]);
    expect(empty.totalRequests).toBe(0);
    expect(empty.cacheHitRate).toBe(0);
    expect(empty.p95LatencyMs).toBe(0);
  });
});
