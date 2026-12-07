import { describe, expect, it } from 'vitest';
import { estimateSavings, HYPOTHETICAL_REFERENCE_TOKENS } from '../ai-savings';
import type { AiUsageLog } from '@/types';
import { AI_MOCK_PRICING } from '@/lib/constants';

/**
 * **CÔNG THỨC "TIẾT KIỆM ƯỚC TÍNH"** (mốc 7a) — test cho đúng ví dụ số tính tay
 * trong báo cáo:
 *
 * 10 yêu cầu (mỗi lượt 1.000 token):
 *   - 4 lượt FAQ/cache  → miễn phí (cost $0)
 *   - 1 lượt từ chối (no-context) → $0
 *   - 3 lượt model nhỏ  → 3 × 0,0012 = $0,0036
 *   - 2 lượt model mạnh → 2 × 0,009  = $0,018
 *
 * Giả định đối chiếu: cả 10 lượt đều dùng model mạnh → 10 × 0,009 = $0,09.
 *   actual  = $0,0216
 *   savings = 0,09 − 0,0216 = $0,0684  (76%)
 */

const PRICE_STRONG = AI_MOCK_PRICING['strong-v3'];
const PRICE_SMALL = AI_MOCK_PRICING['small-rag-v2'];

function log(index: number, origin: AiUsageLog['origin'], model: string, costUsd: number): AiUsageLog {
  return {
    id: `ailog_${index}`,
    userId: 'usr_student_01',
    userName: 'Trần Văn Long',
    role: 'student',
    origin,
    model,
    promptTokens: 600,
    completionTokens: 400,
    totalTokens: 1_000,
    /* Giá theo bảng AI_MOCK_PRICING (USD/1.000 token) — trùng công thức ai.mock */
    costUsd,
    latencyMs: 300,
    cacheHit: costUsd === 0,
    createdAt: new Date().toISOString(),
    feature: 'chat',
  };
}

/** Đúng ví dụ số của báo cáo: 4 FAQ/cache + 1 từ chối vi phạm (refused) + 3 nhỏ + 2 mạnh */
function exampleTenRequests(): AiUsageLog[] {
  return [
    log(1, 'faq', 'n/a', 0),
    log(2, 'faq', 'n/a', 0),
    log(3, 'cache', 'n/a', 0),
    log(4, 'cache', 'n/a', 0),
    log(5, 'refused', 'n/a', 0), // Từ chối do vi phạm chính sách -> KHÔNG tính chi phí giả định
    log(6, 'document-small-model', 'small-rag-v2', PRICE_SMALL),
    log(7, 'document-small-model', 'small-rag-v2', PRICE_SMALL),
    log(8, 'document-small-model', 'small-rag-v2', PRICE_SMALL),
    log(9, 'strong-model', 'strong-v3', PRICE_STRONG),
    log(10, 'strong-model', 'strong-v3', PRICE_STRONG),
  ];
}

describe('estimateSavings · ví dụ số 10 yêu cầu của báo cáo (tính tay độc lập)', () => {
  const breakdown = estimateSavings(exampleTenRequests());

  // Tính tay độc lập: 9 câu cần đối chiếu × $0,009 = $0,0810 (câu refused = $0)
  it('tổng chi phí giả định = 9 × 0,009 = $0,0810', () => {
    expect(breakdown.hypotheticalCostUsd).toBe(0.081);
  });

  // Tính tay độc lập: 3 × 0,0012 + 2 × 0,009 = 0,0036 + 0,0180 = $0,0216
  it('chi phí thực tế = 3 × 0,0012 + 2 × 0,009 = $0,0216', () => {
    expect(breakdown.actualCostUsd).toBe(0.0216);
  });

  // Tính tay độc lập: 0,0810 − 0,0216 = $0,0594; tỉ lệ = 0,0594 / 0,0810 = 11/15 ≈ 73,3333%
  it('tiết kiệm = 0,0810 − 0,0216 = $0,0594 (73,33%)', () => {
    expect(breakdown.savingsUsd).toBe(0.0594);
    expect(breakdown.savingsPercent).toBeCloseTo(0.0594 / 0.081, 6);
  });

  it('đếm đúng kênh: 4 FAQ/cache miễn phí, 3 nhỏ, 2 mạnh', () => {
    expect(breakdown.requestCount).toBe(10);
    expect(breakdown.freeRequestCount).toBe(4);
    expect(breakdown.smallModelRequestCount).toBe(3);
    expect(breakdown.strongModelRequestCount).toBe(2);
  });

  it('câu từ chối do thiếu ngữ cảnh (no-context) CÓ tính vào chi phí giả định', () => {
    const noContextLog = log(11, 'no-context', 'n/a', 0);
    const result = estimateSavings([noContextLog]);
    // Giả định nếu không có tối ưu, hệ thống ngây thơ vẫn gọi model mạnh: 1.000 token × 0,009 = $0,0090
    expect(result.hypotheticalCostUsd).toBe(0.009);
    expect(result.actualCostUsd).toBe(0);
    expect(result.savingsUsd).toBe(0.009);
    expect(result.savingsPercent).toBe(1);
  });

  it('câu từ chối do vi phạm chính sách (refused) KHÔNG tính vào chi phí giả định', () => {
    const refusedLog = log(12, 'refused', 'n/a', 0);
    const result = estimateSavings([refusedLog]);
    expect(result.hypotheticalCostUsd).toBe(0);
    expect(result.actualCostUsd).toBe(0);
    expect(result.savingsUsd).toBe(0);
    expect(result.savingsPercent).toBe(0);
  });

  it('danh sách rỗng → tất cả về 0', () => {
    const empty = estimateSavings([]);
    expect(empty.hypotheticalCostUsd).toBe(0);
    expect(empty.actualCostUsd).toBe(0);
    expect(empty.savingsUsd).toBe(0);
    expect(empty.savingsPercent).toBe(0);
    expect(empty.requestCount).toBe(0);
  });
});
