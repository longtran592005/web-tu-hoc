import { describe, expect, it } from 'vitest';
import {
  analyzeGraph,
  analyzeGaps,
  assertAcyclic,
  descendantCounts,
  prerequisiteAncestors,
  summarizeGaps,
} from '@/lib/knowledge-gaps';
import type { Concept, ConceptMastery, ConceptRelation, MasteryLevel } from '@/types';

function concept(id: string, minutes = 60): Concept {
  return {
    id,
    slug: id,
    courseId: 'crs_dsa',
    courseName: 'Cấu trúc dữ liệu và Giải thuật',
    courseShortName: 'CTDL & GT',
    name: `Khái niệm ${id}`,
    nameEn: `Concept ${id}`,
    description: 'Mô tả',
    difficulty: 'medium',
    estimatedMinutes: minutes,
    documentIds: [],
    deckIds: [],
    weight: 1,
    tags: [],
  };
}

function prereq(source: string, target: string): ConceptRelation {
  return { source, target, kind: 'prerequisite', label: 'tiên quyết' };
}

function relation(source: string, target: string, kind: ConceptRelation['kind']): ConceptRelation {
  return { source, target, kind, label: kind };
}

function masteryOf(entries: Record<string, MasteryLevel>): Record<string, ConceptMastery> {
  return Object.fromEntries(
    Object.entries(entries).map(([conceptId, level]) => [
      conceptId,
      {
        conceptId,
        level,
        score: level === 'strong' ? 90 : level === 'learning' ? 60 : level === 'weak' ? 20 : 0,
        evidence: {
          quizAccuracy: 0,
          quizAttempts: 0,
          flashcardRetention: 0,
          flashcardReviews: 0,
          coverageRatio: 0,
        },
        weakSignals: [],
        computedAt: '2026-03-14T01:00:00.000Z',
      } satisfies ConceptMastery,
    ]),
  );
}

/**
 * Đồ thị mẫu:
 *   A → B → D
 *   A → C → D
 *   E (độc lập)
 */
const DIAMOND: ConceptRelation[] = [prereq('A', 'B'), prereq('A', 'C'), prereq('B', 'D'), prereq('C', 'D')];
const CONCEPTS = ['A', 'B', 'C', 'D', 'E'].map((id) => concept(id));

describe('knowledge-gaps — phân tích đồ thị', () => {
  it('sinh thứ tự tô-pô với tiên quyết luôn đứng trước', () => {
    const { order, cycles } = analyzeGraph(DIAMOND);
    expect(cycles).toEqual([]);
    expect(order.indexOf('A')).toBeLessThan(order.indexOf('B'));
    expect(order.indexOf('A')).toBeLessThan(order.indexOf('C'));
    expect(order.indexOf('B')).toBeLessThan(order.indexOf('D'));
    expect(order.indexOf('C')).toBeLessThan(order.indexOf('D'));
  });

  it('phát hiện chu trình và assertAcyclic từ chối dữ liệu có chu trình', () => {
    const cyclic = [prereq('A', 'B'), prereq('B', 'C'), prereq('C', 'A')];
    const analysis = analyzeGraph(cyclic);
    expect(analysis.cycles.length).toBeGreaterThan(0);
    expect(() => assertAcyclic(cyclic)).toThrow(/chu trình/i);
  });

  it('đồ thị hợp lệ thì assertAcyclic không ném lỗi', () => {
    expect(() => assertAcyclic(DIAMOND)).not.toThrow();
    expect(() => assertAcyclic([])).not.toThrow();
  });

  it('bỏ qua cạnh không phải quan hệ tiên quyết', () => {
    const withRelated = [...DIAMOND, relation('B', 'C', 'related'), relation('D', 'E', 'contains')];
    const { cycles } = analyzeGraph(withRelated);
    expect(cycles).toEqual([]);
    expect(prerequisiteAncestors('D', withRelated).sort()).toEqual(['A', 'B', 'C']);
  });

  it('node độc lập không có tiên quyết', () => {
    expect(prerequisiteAncestors('E', DIAMOND)).toEqual([]);
  });

  it('trả về tất cả tiên quyết gián tiếp theo đúng thứ tự học', () => {
    expect(prerequisiteAncestors('D', DIAMOND)).toEqual(['A', 'B', 'C']);
  });

  it('nhiều đường tiên quyết vẫn chỉ liệt kê một lần', () => {
    const ancestors = prerequisiteAncestors('D', DIAMOND);
    expect(new Set(ancestors).size).toBe(ancestors.length);
  });

  it('đếm số khái niệm bị chặn (hậu duệ trực tiếp và gián tiếp)', () => {
    const counts = descendantCounts(DIAMOND);
    expect(counts.get('A')).toBe(3); // B, C, D
    expect(counts.get('B')).toBe(1); // D
    expect(counts.get('D')).toBeUndefined();
  });
});

describe('knowledge-gaps — xếp hạng lỗ hổng', () => {
  it('không có đích: xếp khái niệm yếu theo mức ảnh hưởng giảm dần', () => {
    const mastery = masteryOf({ A: 'weak', B: 'not-started', C: 'strong', D: 'strong', E: 'weak' });
    const analysis = analyzeGaps({ concepts: CONCEPTS, relations: DIAMOND, mastery });
    expect(analysis.gaps.map((gap) => gap.nodeId).slice(0, 2)).toEqual(['A', 'B']);
    expect(analysis.gaps.find((gap) => gap.nodeId === 'A')?.blockedCount).toBe(3);
    expect(analysis.path).toBeUndefined();
  });

  it('có đích: chỉ ra các tiên quyết yếu theo thứ tự học', () => {
    const mastery = masteryOf({ A: 'weak', B: 'weak', C: 'strong', D: 'learning', E: 'strong' });
    const analysis = analyzeGaps({
      concepts: CONCEPTS,
      relations: DIAMOND,
      mastery,
      targetConceptId: 'D',
    });
    expect(analysis.gaps.map((gap) => gap.nodeId)).toEqual(['A', 'B']);
    expect(analysis.gaps.every((gap) => gap.onTargetPath)).toBe(true);
    expect(analysis.path?.targetId).toBe('D');
    expect(analysis.path?.nodeIds).toEqual(['D', 'C', 'B', 'A']);
    expect(analysis.path?.blockedNodeIds).toEqual(['A', 'B']);
  });

  it('có đích nhưng mọi tiên quyết đã vững thì không có lỗ hổng', () => {
    const mastery = masteryOf({ A: 'strong', B: 'strong', C: 'strong', D: 'learning', E: 'strong' });
    const analysis = analyzeGaps({ concepts: CONCEPTS, relations: DIAMOND, mastery, targetConceptId: 'D' });
    expect(analysis.gaps).toEqual([]);
    expect(analysis.recommendedOrder).toEqual([]);
  });

  it('giới hạn số lỗ hổng trả về', () => {
    const mastery = masteryOf({ A: 'weak', B: 'weak', C: 'weak', D: 'weak', E: 'weak' });
    const analysis = analyzeGaps({ concepts: CONCEPTS, relations: DIAMOND, mastery, limit: 2 });
    expect(analysis.gaps).toHaveLength(2);
  });

  it('summarizeGaps đếm đủ số node theo từng mức', () => {
    const mastery = masteryOf({ A: 'weak', B: 'not-started', C: 'strong', D: 'learning', E: 'strong' });
    const analysis = analyzeGaps({ concepts: CONCEPTS, relations: DIAMOND, mastery });
    const summary = summarizeGaps(CONCEPTS, mastery, analysis);
    expect(summary.totalNodes).toBe(5);
    expect(summary.strongCount).toBe(2);
    expect(summary.learningCount).toBe(1);
    expect(summary.weakCount).toBe(1);
    expect(summary.notStartedCount).toBe(1);
    expect(summary.recommendedOrder.length).toBe(summary.gaps.length);
  });
});
