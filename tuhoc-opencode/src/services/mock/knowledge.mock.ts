import { appendAuditLog } from '@/lib/audit-log';
import { layoutGraph } from '@/lib/graph-layout';
import { analyzeGaps, assertAcyclic, descendantCounts, prerequisiteAncestors } from '@/lib/knowledge-gaps';
import { MASTERY_COLORS } from '@/lib/mastery';
import type { KnowledgeService } from '@/services/knowledge.service';
import type {
  Concept,
  ConceptMastery,
  ConceptNode,
  ConceptRelation,
  ID,
  KnowledgeGraph,
  KnowledgeGraphFilters,
  KnowledgeNodeDetail,
  MasteryLevel,
  SetDocumentConceptsPayload,
} from '@/types';
import { db } from './db';
import { mockConcepts, mockConceptRelations } from './data/concepts';
import { mockCourses } from './data/courses';
import { mockDocuments } from './data/documents';
import { ensureLearningHydrated, masteryMap } from './learning-store';
import { MOCK_LATENCY, mockDelay } from './mock-utils';

/**
 * Bản mock của **mức thành thạo & sơ đồ kiến thức** (mốc 4, mục 5).
 *
 * Toàn bộ suy luận nằm ở các hàm thuần đã có unit test:
 *   • `lib/mastery.ts` — gộp bằng chứng thành mức thành thạo (có suy giảm theo thời gian).
 *   • `lib/knowledge-gaps.ts` — duyệt đồ thị tiên quyết để tìm lỗ hổng và thứ tự vá.
 *   • `lib/graph-layout.ts` — bố cục theo tầng (tự viết, không cần dagre).
 *
 * Ba khái niệm cầu nối quan trọng cần nhớ khi đọc mã:
 *   1. **Tiên quyết chưa vững** (`blockedBy`) — điều kiện để một khái niệm bị coi là "bị chặn".
 *   2. **Lỗ hổng** (`isGap`) — khái niệm người học đang yếu hoặc chưa học.
 *   3. **Ảnh hưởng** (`dependents`) — số khái niệm sẽ được mở ra nếu vá khái niệm này.
 */

interface CourseMeta {
  name: string;
  shortName: string;
  colorHex: string;
}

function courseMeta(courseId: ID): CourseMeta {
  const course = mockCourses.find((item) => item.id === courseId);
  return {
    name: course?.name ?? 'Môn học',
    shortName: course?.shortName ?? 'Môn',
    colorHex: course?.colorHex ?? '#2563eb',
  };
}

const prerequisiteEdges = (relations: ConceptRelation[]): Array<{ source: ID; target: ID }> =>
  relations
    .filter((relation) => relation.kind === 'prerequisite')
    .map((relation) => ({ source: relation.source, target: relation.target }));

function prerequisitesMap(relations: ConceptRelation[]): Map<ID, ID[]> {
  const map = new Map<ID, ID[]>();
  prerequisiteEdges(relations).forEach(({ source, target }) => {
    map.set(target, [...(map.get(target) ?? []), source]);
  });
  return map;
}

function blockedByOf(conceptId: ID, map: Map<ID, ID[]>, mastery: Record<ID, ConceptMastery>): ID[] {
  return (map.get(conceptId) ?? []).filter((source) => {
    const level = mastery[source]?.level ?? 'not-started';
    return level === 'weak' || level === 'not-started';
  });
}

function toConceptNode(concept: Concept, mastery: Record<ID, ConceptMastery>, dependencies: Map<ID, number>, blocked: ID[]): ConceptNode {
  const meta = courseMeta(concept.courseId);
  const item = mastery[concept.id];
  return {
    id: concept.id,
    label: concept.name,
    courseId: concept.courseId,
    courseName: meta.name,
    courseShortName: meta.shortName,
    colorHex: meta.colorHex,
    mastery: item?.level ?? 'not-started',
    masteryScore: item?.score ?? 0,
    difficulty: concept.difficulty,
    estimatedMinutes: concept.estimatedMinutes,
    dependents: dependencies.get(concept.id) ?? 0,
    blockedBy: blocked,
    isGap: (item?.level ?? 'not-started') === 'weak' || (item?.level ?? 'not-started') === 'not-started',
  };
}

/** Mức thành thạo đã tính sẵn cho mọi khái niệm của người dùng hiện tại */
function masteryNow(): Record<ID, ConceptMastery> {
  return masteryMap();
}

function nodeByIdFrom(nodes: ConceptNode[], conceptId: ID): ConceptNode | undefined {
  return nodes.find((node) => node.id === conceptId);
}

/** Dựng đồ thị đã bố cục theo bộ lọc — dùng chung cho `getGraph` và tìm kiếm node */
function buildGraph(filters?: KnowledgeGraphFilters): { graph: KnowledgeGraph; nodes: ConceptNode[] } {
  assertAcyclic(mockConceptRelations);

  const mastery = masteryNow();
  const dependencies = descendantCounts(mockConceptRelations);
  const prerequisites = prerequisitesMap(mockConceptRelations);

  let concepts = mockConcepts;
  if (filters?.courseId && filters.courseId !== 'all') {
    concepts = concepts.filter((concept) => concept.courseId === filters.courseId);
  }
  if (filters?.mastery && filters.mastery !== 'all') {
    concepts = concepts.filter((concept) => (mastery[concept.id]?.level ?? 'not-started') === filters.mastery);
  }
  if (filters?.onlyGaps) {
    concepts = concepts.filter((concept) => {
      const level = mastery[concept.id]?.level ?? 'not-started';
      return level === 'weak' || level === 'not-started';
    });
  }
  if (filters?.search) {
    const keyword = filters.search.trim().toLowerCase();
    concepts = concepts.filter((concept) => `${concept.name} ${concept.nameEn ?? ''} ${concept.tags.join(' ')}`.toLowerCase().includes(keyword));
  }

  const ids = new Set(concepts.map((concept) => concept.id));
  const nodes = concepts.map((concept) =>
    toConceptNode(concept, mastery, dependencies, blockedByOf(concept.id, prerequisites, mastery)),
  );
  const relations = mockConceptRelations.filter((relation) => ids.has(relation.source) && ids.has(relation.target));

  const layout = layoutGraph(
    nodes.map((node) => ({ id: node.id as ID, label: node.label as string, courseId: node.courseId as ID })),
    relations,
  );

  return {
    nodes,
    graph: {
      nodes: nodes.map((node) => ({
        id: node.id,
        type: 'concept',
        position: layout.positions[node.id] ?? { x: 0, y: 0 },
        data: node,
      })),
      edges: relations.map((relation) => ({
        id: `edge_${relation.source}_${relation.target}`,
        source: relation.source,
        target: relation.target,
        type: 'smoothstep',
        data: { kind: relation.kind, label: relation.label },
      })),
    },
  };
}

export const mockKnowledgeService: KnowledgeService = {
  async getGraph(filters?: KnowledgeGraphFilters): Promise<KnowledgeGraph> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    return buildGraph(filters).graph;
  },

  async getNodeDetail(conceptId: ID): Promise<KnowledgeNodeDetail> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();

    const concept = mockConcepts.find((item) => item.id === conceptId);
    if (!concept) throw new Error('Không tìm thấy khái niệm.');

    const mastery = masteryNow();
    const { nodes } = buildGraph();
    const node = nodeByIdFrom(nodes, conceptId) as ConceptNode;

    const prerequisites = prerequisiteAncestors(conceptId, mockConceptRelations)
      .map((id) => ({ id, depth: 1 }))
      .map(({ id }) => {
        const item = mockConcepts.find((entry) => entry.id === id);
        return {
          nodeId: id,
          label: item?.name ?? 'Khái niệm',
          mastery: mastery[id]?.level ?? ('not-started' as MasteryLevel),
          masteryScore: mastery[id]?.score ?? 0,
        };
      });

    const unlocks = mockConceptRelations
      .filter((relation) => relation.kind === 'prerequisite' && relation.source === conceptId)
      .map((relation) => mockConcepts.find((entry) => entry.id === relation.target))
      .filter((entry): entry is Concept => Boolean(entry))
      .map((entry) => ({
        nodeId: entry.id,
        label: entry.name,
        mastery: mastery[entry.id]?.level ?? ('not-started' as MasteryLevel),
        masteryScore: mastery[entry.id]?.score ?? 0,
      }));

    const relatedDocuments = concept.documentIds
      .map((documentId) => mockDocuments.find((item) => item.id === documentId))
      .filter((item): item is (typeof mockDocuments)[number] => Boolean(item))
      .map((item) => ({
        id: item.id,
        title: item.title,
        type: item.resourceType,
        minutes: item.estimatedMinutes,
        progressPercent: item.userProgressPercent ?? 0,
      }));

    const relatedDecks = concept.deckIds
      .map((deckId) => db.decks.find((deck) => deck.id === deckId))
      .filter((deck): deck is (typeof db.decks)[number] => Boolean(deck))
      .map((deck) => ({ id: deck.id, name: deck.name, cardCount: deck.cardCount, dueCount: deck.dueCount }));

    const studyPlan: KnowledgeNodeDetail['studyPlan'] = [
      ...relatedDocuments.map((document, index) => ({
        order: index + 1,
        title: `Học: ${document.title}`,
        type: document.type,
        minutes: document.minutes,
        href: `/library/${document.id}`,
      })),
      {
        order: relatedDocuments.length + 1,
        title: `Ôn ${concept.deckIds.length > 0 ? relatedDecks.length : 0} bộ thẻ ghi nhớ của khái niệm`,
        type: 'flashcard',
        minutes: Math.min(30, Math.round(concept.estimatedMinutes / 3)),
        href: relatedDecks[0] ? `/flashcards/${relatedDecks[0].id}` : '/flashcards',
      },
      {
        order: relatedDocuments.length + 2,
        title: 'Luyện trắc nghiệm đúng chủ đề này',
        type: 'quiz',
        minutes: 15,
        href: `/quiz?concept=${concept.id}`,
      },
    ];

    return {
      nodeId: concept.id,
      node,
      description: concept.description,
      mastery: mastery[concept.id] ?? {
        conceptId: concept.id,
        level: 'not-started',
        score: 0,
        evidence: {
          quizAccuracy: 0,
          quizAttempts: 0,
          flashcardRetention: 0,
          flashcardReviews: 0,
          coverageRatio: 0,
        },
        weakSignals: [],
        computedAt: new Date().toISOString(),
      },
      relatedDocuments,
      relatedDecks,
      prerequisites,
      unlocks,
      studyPlan,
      estimatedMinutes: concept.estimatedMinutes,
    };
  },

  async getGaps(targetConceptId?: ID) {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const mastery = masteryNow();
    const analysis = analyzeGaps({
      concepts: mockConcepts,
      relations: mockConceptRelations,
      mastery,
      targetConceptId,
    });
    return summarize(analysis, mastery);
  },

  async searchConcepts(query: string, limit = 8): Promise<Concept[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const keyword = query.trim().toLowerCase();
    if (!keyword) return [];
    return mockConcepts
      .filter((concept) =>
        `${concept.name} ${concept.nameEn ?? ''} ${concept.tags.join(' ')} ${concept.courseId}`
          .toLowerCase()
          .includes(keyword),
      )
      .slice(0, limit);
  },

  async listConcepts(courseId?: ID): Promise<Concept[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return courseId ? mockConcepts.filter((concept) => concept.courseId === courseId) : mockConcepts;
  },

  /** Mốc 7b.1: gán học liệu vào khái niệm (chỉ giảng viên/admin; chỉ khái niệm cùng môn) */
  async setDocumentConcepts(payload: SetDocumentConceptsPayload): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    const actor = db.users.find((user) => user.id === db.currentUserId);
    if (!actor || (actor.role !== 'teacher' && actor.role !== 'admin')) {
      throw new Error('Chỉ giảng viên/admin được gán khái niệm cho học liệu.');
    }
    const document = mockDocuments.find((item) => item.id === payload.documentId);
    if (!document) throw new Error('Không tìm thấy tài liệu.');

    const selected = new Set(payload.conceptIds);
    mockConcepts.forEach((concept) => {
      if (concept.courseId !== document.courseId) return;
      const attached = concept.documentIds.includes(payload.documentId);
      if (selected.has(concept.id) && !attached) concept.documentIds.push(payload.documentId);
      if (!selected.has(concept.id) && attached) {
        concept.documentIds = concept.documentIds.filter((id) => id !== payload.documentId);
      }
    });

    appendAuditLog(
      { id: actor.id, name: actor.fullName, role: actor.role },
      'assign-document-concepts',
      { type: 'document', id: document.id, label: document.title },
      `Gán ${payload.conceptIds.length} khái niệm cho học liệu "${document.title}".`,
      { metadata: { conceptCount: payload.conceptIds.length } },
    );
  },
};

/** Bọc kết quả phân tích lỗ hổng thành kiểu mà giao diện dùng */
function summarize(
  analysis: ReturnType<typeof analyzeGaps>,
  mastery: Record<ID, ConceptMastery>,
): {
  totalNodes: number;
  strongCount: number;
  learningCount: number;
  weakCount: number;
  notStartedCount: number;
  gaps: Array<{ nodeId: ID; label: string; courseName: string; masteryScore: number; impactScore: number; blockedCount: number }>;
  recommendedOrder: Array<{ nodeId: ID; label: string; reason: string; minutes: number }>;
  path?: { targetId: ID; nodeIds: ID[]; blockedNodeIds: ID[] };
} {
  const levels = mockConcepts.map((concept) => mastery[concept.id]?.level ?? 'not-started');
  return {
    totalNodes: mockConcepts.length,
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

/** Bảng màu mức thành thạo — tái xuất để giao diện và huy hiệu dùng chung một nguồn */
export const masteryColors = MASTERY_COLORS;
