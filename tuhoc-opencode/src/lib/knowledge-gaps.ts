import type { Concept, ConceptMastery, ConceptRelation, ID, KnowledgeGapSummary, MasteryLevel } from '@/types';

/**
 * Phân tích đồ thị khái niệm và tìm **lỗ hổng kiến thức** (mốc 4, mục 5).
 *
 * Quan hệ `prerequisite` tạo thành đồ thị có hướng. Ta yêu cầu nó là **DAG**
 * (không có chu trình): nếu dữ liệu có chu trình, `analyzeGraph` phát hiện và
 * `assertAcyclic` từ chối để tránh lộ trình bất khả thi.
 *
 * Chế độ "Lỗ hổng kiến thức": từ một khái niệm đích, đi ngược các cạnh tiên
 * quyết để tìm những khái niệm yếu/chưa học đang chặn đường, rồi xếp hạng theo
 * **mức ảnh hưởng** (số khái niệm bị chặn, trực tiếp và gián tiếp).
 */

export interface GraphAnalysis {
  /** Thứ tự tô-pô: khái niệm tiên quyết luôn đứng trước */
  order: ID[];
  /** Các chu trình phát hiện được (rỗng nếu dữ liệu hợp lệ) */
  cycles: ID[][];
  /** Cạnh tiên quyết đã chuẩn hoá: target → danh sách source */
  prerequisiteMap: Map<ID, ID[]>;
  /** source → danh sách target (khái niệm mở ra sau) */
  dependentMap: Map<ID, ID[]>;
}

function prerequisiteEdges(relations: ConceptRelation[]): Array<{ source: ID; target: ID }> {
  return relations
    .filter((relation) => relation.kind === 'prerequisite')
    .map((relation) => ({ source: relation.source, target: relation.target }));
}

/**
 * Phân tích đồ thị: dựng bản đồ tiên quyết, phát hiện chu trình (DFS ba màu)
 * và sinh thứ tự tô-pô.
 */
export function analyzeGraph(relations: ConceptRelation[]): GraphAnalysis {
  const edges = prerequisiteEdges(relations);
  const prerequisiteMap = new Map<ID, ID[]>();
  const dependentMap = new Map<ID, ID[]>();

  edges.forEach(({ source, target }) => {
    prerequisiteMap.set(target, [...(prerequisiteMap.get(target) ?? []), source]);
    dependentMap.set(source, [...(dependentMap.get(source) ?? []), target]);
  });

  const nodes = new Set<ID>([...prerequisiteMap.keys(), ...dependentMap.keys()]);
  const state = new Map<ID, 0 | 1 | 2>();
  const cycles: ID[][] = [];
  const stack: ID[] = [];

  const visit = (node: ID): void => {
    state.set(node, 1);
    stack.push(node);
    (dependentMap.get(node) ?? []).forEach((next) => {
      const nextState = state.get(next) ?? 0;
      if (nextState === 1) {
        const start = stack.indexOf(next);
        cycles.push(stack.slice(start >= 0 ? start : 0).concat(next));
      } else if (nextState === 0) {
        visit(next);
      }
    });
    stack.pop();
    state.set(node, 2);
  };

  [...nodes].forEach((node) => {
    if ((state.get(node) ?? 0) === 0) visit(node);
  });

  // Thứ tự tô-pô bằng Kahn
  const inDegree = new Map<ID, number>();
  nodes.forEach((node) => inDegree.set(node, 0));
  edges.forEach(({ target }) => inDegree.set(target, (inDegree.get(target) ?? 0) + 1));

  const queue = [...nodes].filter((node) => (inDegree.get(node) ?? 0) === 0).sort();
  const order: ID[] = [];
  while (queue.length > 0) {
    const node = queue.shift() as ID;
    order.push(node);
    (dependentMap.get(node) ?? []).forEach((next) => {
      const remaining = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, remaining);
      if (remaining === 0) queue.push(next);
    });
    queue.sort();
  }

  return { order, cycles, prerequisiteMap, dependentMap };
}

/** Ném lỗi nếu đồ thị tiên quyết có chu trình (gọi khi nạp dữ liệu khái niệm) */
export function assertAcyclic(relations: ConceptRelation[]): GraphAnalysis {
  const analysis = analyzeGraph(relations);
  if (analysis.cycles.length > 0) {
    throw new Error(`Đồ thị khái niệm có chu trình tiên quyết: ${analysis.cycles[0]?.join(' → ')}`);
  }
  return analysis;
}

/** Tất cả tổ tiên (tiên quyết trực tiếp và gián tiếp), sắp theo thứ tự học */
export function prerequisiteAncestors(conceptId: ID, relations: ConceptRelation[]): ID[] {
  const { prerequisiteMap } = analyzeGraph(relations);
  const collected = new Set<ID>();
  const queue: ID[] = [...(prerequisiteMap.get(conceptId) ?? [])];
  while (queue.length > 0) {
    const node = queue.shift() as ID;
    if (collected.has(node)) continue;
    collected.add(node);
    (prerequisiteMap.get(node) ?? []).forEach((parent) => {
      if (!collected.has(parent)) queue.push(parent);
    });
  }

  // Sắp theo thứ tự tô-pô của toàn đồ thị để cha luôn trước con
  const { order } = analyzeGraph(relations);
  return order.filter((node) => collected.has(node));
}

/** Số khái niệm bị chặn bởi mỗi khái niệm (số hậu duệ, trực tiếp và gián tiếp) */
export function descendantCounts(relations: ConceptRelation[]): Map<ID, number> {
  const { dependentMap } = analyzeGraph(relations);
  const counts = new Map<ID, number>();
  [...dependentMap.keys()].forEach((node) => {
    const seen = new Set<ID>();
    const queue = [...(dependentMap.get(node) ?? [])];
    while (queue.length > 0) {
      const next = queue.shift() as ID;
      if (seen.has(next)) continue;
      seen.add(next);
      (dependentMap.get(next) ?? []).forEach((child) => {
        if (!seen.has(child)) queue.push(child);
      });
    }
    counts.set(node, seen.size);
  });
  return counts;
}

const WEAK_LEVELS: MasteryLevel[] = ['weak', 'not-started'];

export interface GapInput {
  concepts: Concept[];
  relations: ConceptRelation[];
  mastery: Record<ID, ConceptMastery>;
  /** Khái niệm đích cần chinh phục (chế độ "Lỗ hổng kiến thức") */
  targetConceptId?: ID;
  limit?: number;
}

export interface GapEntry {
  nodeId: ID;
  label: string;
  courseName: string;
  masteryScore: number;
  level: MasteryLevel;
  /** 0-100, càng cao càng nên vá trước */
  impactScore: number;
  /** Số khái niệm bị chặn (trực tiếp và gián tiếp) */
  blockedCount: number;
  /** Nằm trên đường tới khái niệm đích */
  onTargetPath: boolean;
}

export interface GapAnalysis {
  gaps: GapEntry[];
  recommendedOrder: Array<{ nodeId: ID; label: string; reason: string; minutes: number }>;
  path?: { targetId: ID; nodeIds: ID[]; blockedNodeIds: ID[] };
}

/**
 * Tìm và xếp hạng lỗ hổng kiến thức.
 *
 * - Không truyền `targetConceptId`: xét toàn bộ khái niệm yếu/chưa học, xếp theo
 *   mức ảnh hưởng (số khái niệm bị chặn) giảm dần.
 * - Có `targetConceptId`: chỉ xét các khái niệm nằm trên đường tiên quyết tới
 *   đích, giữ nguyên thứ tự học (tiên quyết trước).
 */
export function analyzeGaps(input: GapInput): GapAnalysis {
  const { concepts, relations, mastery, targetConceptId, limit } = input;
  const byId = new Map(concepts.map((concept) => [concept.id, concept]));
  const counts = descendantCounts(relations);
  const maxImpact = Math.max(1, ...[...counts.values()]);

  const allWeak: GapEntry[] = [];
  concepts.forEach((concept) => {
    const state = mastery[concept.id];
    const level = state?.level ?? 'not-started';
    if (!WEAK_LEVELS.includes(level)) return;
    const blockedCount = counts.get(concept.id) ?? 0;
    allWeak.push({
      nodeId: concept.id,
      label: concept.name,
      courseName: concept.courseShortName,
      masteryScore: state?.score ?? 0,
      level,
      impactScore: Math.round((blockedCount / maxImpact) * 100),
      blockedCount,
      onTargetPath: false,
    });
  });

  if (!targetConceptId) {
    const gaps = [...allWeak].sort(
      (a, b) => b.blockedCount - a.blockedCount || a.masteryScore - b.masteryScore || a.nodeId.localeCompare(b.nodeId),
    );
    const limited = typeof limit === 'number' ? gaps.slice(0, limit) : gaps;
    return {
      gaps: limited,
      recommendedOrder: limited.map((gap) => ({
        nodeId: gap.nodeId,
        label: gap.label,
        reason:
          gap.blockedCount > 0
            ? `Đang chặn ${gap.blockedCount} khái niệm khác`
            : `Chưa vững ở mức ${gap.masteryScore}%`,
        minutes: byId.get(gap.nodeId)?.estimatedMinutes ?? 45,
      })),
    };
  }

  const target = byId.get(targetConceptId);
  const ancestors = prerequisiteAncestors(targetConceptId, relations);
  const pathSet = new Set<ID>(ancestors);
  const onPath = allWeak.filter((gap) => pathSet.has(gap.nodeId));

  // Khi có đích: ưu tiên theo thứ tự học (ancestors đã ở thứ tự tô-pô)
  const ordered = ancestors
    .map((nodeId) => onPath.find((gap) => gap.nodeId === nodeId))
    .filter((gap): gap is GapEntry => Boolean(gap));

  const blocked = onPath.map((gap) => gap.nodeId);
  const gaps = (typeof limit === 'number' ? ordered.slice(0, limit) : ordered).map((gap) => ({
    ...gap,
    onTargetPath: true,
  }));

  return {
    gaps,
    recommendedOrder: gaps.map((gap) => ({
      nodeId: gap.nodeId,
      label: gap.label,
      reason: `Tiên quyết còn yếu của "${target?.name ?? targetConceptId}"`,
      minutes: byId.get(gap.nodeId)?.estimatedMinutes ?? 45,
    })),
    path: {
      targetId: targetConceptId,
      nodeIds: [targetConceptId, ...[...ancestors].reverse()],
      blockedNodeIds: blocked,
    },
  };
}

/** Tổng hợp số liệu cho thẻ "Lỗ hổng kiến thức" */
export function summarizeGaps(
  concepts: Concept[],
  mastery: Record<ID, ConceptMastery>,
  analysis: GapAnalysis,
): KnowledgeGapSummary {
  const levels = concepts.map((concept) => mastery[concept.id]?.level ?? 'not-started');
  return {
    totalNodes: concepts.length,
    strongCount: levels.filter((level) => level === 'strong').length,
    learningCount: levels.filter((level) => level === 'learning').length,
    weakCount: levels.filter((level) => level === 'weak').length,
    notStartedCount: levels.filter((level) => level === 'not-started').length,
    gaps: analysis.gaps.map((gap) => ({
      nodeId: gap.nodeId,
      label: gap.label,
      courseName: gap.courseName,
      masteryScore: gap.masteryScore,
      impactScore: gap.impactScore,
      blockedCount: gap.blockedCount,
    })),
    recommendedOrder: analysis.recommendedOrder,
    path: analysis.path,
  };
}
