import {
  ROADMAP_GOALS,
  findPrerequisiteViolations,
  generateRoadmap,
  goalDefinitionOf,
  milestoneStartDate,
} from '@/lib/roadmap';
import { addVnDays, vnDateKey } from '@/lib/vn-date';
import { learningEventsService } from '@/services/learning-events.service';
import type {
  RoadmapReorderResult,
  RoadmapService,
  RoadmapTuneResult,
  RoadmapTuneSuggestion,
} from '@/services/roadmap.service';
import type {
  GenerateRoadmapPayload,
  ID,
  LearningPath,
  ReorderRoadmapPayload,
  RoadmapItem,
  RoadmapMilestone,
  RoadmapProgressSummary,
} from '@/types';
import { db } from './db';
import { mockConcepts, mockConceptRelations } from './data/concepts';
import { ensureLearningHydrated, makeId, masteryMap, persistLearning, todayKey } from './learning-store';
import { learningMinutesIn } from './learning-events.mock';
import { MOCK_LATENCY, mockDelay } from './mock-utils';
import { spendAiCredits } from './ai.mock';

/**
 * Bản mock của **lộ trình học cá nhân hoá** (mốc 4, mục 4).
 *
 * Nguyên tắc bám sát đặc tả:
 *   • Sinh/đổi lộ trình bằng **luật thuần** (`lib/roadmap.ts`) ⇒ miễn phí, tất định, test được.
 *   • Chỉ nút "Tinh chỉnh bằng AI" mới tốn 1 lượt AI; lượt được trừ qua `spendAiCredits`
 *     (dùng chung nguồn quota với mốc 3) và model chỉ nhận **bản tóm tắt gọn**.
 *   • Kéo–thả đổi thứ tự **không** bị chặn, nhưng nếu vi phạm tiên quyết thì trả cảnh báo.
 *   • Mọi mục hoàn thành phát sự kiện `roadmap-item-complete` để mốc 6 cộng XP.
 */

/* ============================ TIỆN ÍCH ============================ */

function pathById(pathId: ID): LearningPath | undefined {
  ensureCodeLinks();
  return db.learningPaths.find((path) => path.id === pathId);
}

/**
 * **Nối mốc 5 vào lộ trình của mốc 4** (mục 6).
 *
 * Với mỗi khái niệm có bài luyện code, mục "luyện tập" của lộ trình được đổi thành
 * mục **`code`** trỏ thẳng tới `/code/<problemId>`. Hàm chạy lặp lại được (idempotent)
 * và chỉ ghi localStorage khi thực sự có thay đổi.
 */
function ensureCodeLinks(): void {
  if (db.learningPaths.length === 0) return;
  const problemByConcept = new Map<ID, { id: ID }>();
  db.codeProblems.forEach((problem) => {
    if (!problemByConcept.has(problem.conceptId)) problemByConcept.set(problem.conceptId, { id: problem.id });
  });
  const nameByConcept = new Map<ID, string>(mockConcepts.map((concept) => [concept.id, concept.name]));

  let changed = false;
  db.learningPaths.forEach((path) => {
    path.milestones.forEach((milestone) => {
      milestone.items.forEach((item) => {
        if (!item.conceptId) return;
        const problem = problemByConcept.get(item.conceptId);
        if (!problem) return;

        if (item.type === 'code') {
          if (item.problemId !== problem.id || item.href !== `/code/${problem.id}`) {
            item.problemId = problem.id;
            item.href = `/code/${problem.id}`;
            changed = true;
          }
          return;
        }
        if (item.type !== 'quiz') return;

        /* Mục luyện tập của khái niệm: ưu tiên bài code khi khái niệm đã có bài */
        item.type = 'code';
        item.problemId = problem.id;
        item.href = `/code/${problem.id}`;
        item.title = `Luyện code: ${nameByConcept.get(item.conceptId) ?? item.title}`;
        changed = true;
      });
    });
  });
  if (changed) persistLearning();
}

/**
 * Tự **hoàn thành** các mục lộ trình thuộc một khái niệm (mốc 5 → mốc 4).
 *
 * Gọi khi một bài luyện code được chấm **đạt**: mục tương ứng trong lộ trình (nếu có)
 * chuyển sang hoàn thành, tiến độ và trạng thái tuần được tính lại ngay.
 */
export function completeRoadmapItemsForConcept(conceptId: ID): void {
  let changed = false;
  db.learningPaths = db.learningPaths.map((path) => {
    let pathChanged = false;
    const milestones = path.milestones.map((milestone) => ({
      ...milestone,
      items: milestone.items.map((item) => {
        if (item.conceptId !== conceptId || item.completed) return item;
        pathChanged = true;
        return { ...item, completed: true, completedAt: new Date().toISOString() };
      }),
    }));
    if (!pathChanged) return path;
    changed = true;
    return recomputePathTotals({ ...path, milestones });
  });
  if (changed) persistLearning();
}

function placementWeakConceptIds(courseIds: ID[]): ID[] {
  const allowed = new Set(courseIds);
  const weak = new Set<ID>();
  db.placementResults
    .filter((result) => allowed.has(result.courseId))
    .forEach((result) => {
      Object.entries(result.conceptScores ?? {}).forEach(([conceptId, percentage]) => {
        if (percentage < 50) weak.add(conceptId);
      });
    });
  return [...weak];
}

function recomputePathTotals(path: LearningPath): LearningPath {
  const items = path.milestones.flatMap((milestone) => milestone.items);
  path.totalItems = items.length;
  path.completedItems = items.filter((item) => item.completed).length;
  path.totalMinutes = items.reduce((sum, item) => sum + item.estimatedMinutes, 0);
  path.progressPercent = items.length > 0 ? Math.round((path.completedItems / items.length) * 100) : 0;

  path.milestones.forEach((milestone, index) => {
    const milestoneMinutes = milestone.items.reduce((sum, item) => sum + item.estimatedMinutes, 0);
    const completedMinutes = milestone.items
      .filter((item) => item.completed)
      .reduce((sum, item) => sum + item.estimatedMinutes, 0);
    milestone.targetMinutes = milestoneMinutes;
    milestone.completedMinutes = completedMinutes;
    milestone.progressPercent = milestoneMinutes > 0 ? Math.round((completedMinutes / milestoneMinutes) * 100) : 0;
    milestone.status = milestone.progressPercent >= 100 ? 'completed' : index === 0 || milestone.progressPercent > 0 ? 'in-progress' : 'locked';
  });

  // Mốc "đang học" là mốc đầu tiên chưa xong; các mốc sau nó vẫn hiển thị là "khoá"
  const firstOpen = path.milestones.findIndex((milestone) => milestone.status !== 'completed');
  if (firstOpen >= 0) {
    path.milestones.forEach((milestone, index) => {
      if (index === firstOpen) milestone.status = 'in-progress';
      else if (index > firstOpen && milestone.status !== 'completed') milestone.status = 'locked';
    });
    path.status = path.progressPercent >= 100 ? 'completed' : 'active';
  } else {
    path.status = 'completed';
  }

  path.updatedAt = new Date().toISOString();
  return path;
}

function toLearningPath(params: {
  pathId: ID;
  payload: GenerateRoadmapPayload;
  generated: ReturnType<typeof generateRoadmap>;
  generatedBy: LearningPath['generatedBy'];
  tuneNote?: string;
  createdAt?: string;
}): LearningPath {
  const definition = goalDefinitionOf(params.payload.goal);
  const path: LearningPath = {
    id: params.pathId,
    userId: db.currentUserId,
    title: `${definition.label} · ${params.generated.weeks} tuần`,
    goal: params.payload.goal,
    goalLabel: definition.label,
    courseIds: params.generated.courseIds.length > 0 ? params.generated.courseIds : definition.courseIds,
    weeklyMinutes: params.payload.weeklyMinutes,
    startDate: params.generated.startDate,
    targetEndDate: params.generated.targetEndDate,
    totalMinutes: params.generated.totalMinutes,
    totalItems: params.generated.items.length,
    completedItems: 0,
    progressPercent: 0,
    status: 'active',
    createdAt: params.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    generatedBy: params.generatedBy,
    tuneNote: params.tuneNote,
    milestones: params.generated.milestones,
    skills: params.generated.skills,
  };
  return recomputePathTotals(path);
}

function buildGeneratePayload(input: {
  goal: GenerateRoadmapPayload['goal'];
  weeklyMinutes: number;
  startDate: string;
  usePlacementResult: boolean;
  courseIds?: ID[];
  pathId?: ID;
}): { payload: GenerateRoadmapPayload; generated: ReturnType<typeof generateRoadmap>; pathId: ID } {
  const definition = goalDefinitionOf(input.goal);
  const payload: GenerateRoadmapPayload = {
    goal: input.goal,
    courseIds: input.courseIds && input.courseIds.length > 0 ? input.courseIds : definition.courseIds,
    weeklyMinutes: input.weeklyMinutes,
    startDate: input.startDate,
    usePlacementResult: input.usePlacementResult,
  };

  const pathId = input.pathId ?? makeId('path');
  const generated = generateRoadmap({
    pathId,
    goal: payload.goal,
    weeklyMinutes: payload.weeklyMinutes,
    startDate: payload.startDate,
    concepts: mockConcepts,
    relations: mockConceptRelations,
    mastery: masteryMap(),
    placementWeakConceptIds: payload.usePlacementResult ? placementWeakConceptIds(payload.courseIds) : undefined,
  });

  return { payload, generated, pathId };
}

/* ============================ GỢI Ý CỦA AI (áp dụng bằng luật) ============================ */

function totalWeakInPath(path: LearningPath): number {
  const mastery = masteryMap();
  return path.milestones
    .flatMap((milestone) => milestone.items)
    .filter((item) => item.conceptId && (mastery[item.conceptId]?.level ?? 'not-started') !== 'strong').length;
}

function buildSuggestions(path: LearningPath): RoadmapTuneSuggestion[] {
  const mastery = masteryMap();
  const weakItems = path.milestones
    .flatMap((milestone) => milestone.items)
    .filter((item) => item.conceptId && mastery[item.conceptId]?.level === 'weak');
  const items = path.milestones.flatMap((milestone) => milestone.items);
  const hasRevision = items.some((item) => item.type === 'revision');
  const hasProject = items.some((item) => item.type === 'project');
  const definition = goalDefinitionOf(path.goal);

  const suggestions: RoadmapTuneSuggestion[] = [];

  if (weakItems.length > 0) {
    suggestions.push({
      id: 'move-weak-first',
      title: `Đưa ${weakItems.length} khái niệm đang yếu lên sớm hơn`,
      description:
        'Các khái niệm bạn từng trả lời sai hoặc quên sẽ được xếp vào các tuần đầu để bù nền tảng trước khi học phần khó hơn.',
      kind: 'move-weak-first',
      impact: 'high',
    });
  }

  if (!hasRevision) {
    suggestions.push({
      id: 'add-revision',
      title: 'Chèn một buổi ôn tập tổng hợp cuối mỗi giai đoạn',
      description: 'Một mục "Ôn tập" 40 phút mỗi hai tuần giúp nhớ lâu hơn và giảm hiện tượng học trước quên sau.',
      kind: 'add-revision',
      impact: 'medium',
    });
  }

  if (!hasProject) {
    suggestions.push({
      id: 'add-project',
      title: 'Thêm một dự án nhỏ liên quan tới mục tiêu',
      description: `Dự án thực hành giúp bạn có sản phẩm để trình bày khi ${definition.label.toLowerCase()} là mục tiêu chính.`,
      kind: 'add-project',
      impact: 'high',
    });
  }

  if (path.weeklyMinutes > 420) {
    suggestions.push({
      id: 'reduce-hours',
      title: 'Giảm tải tuần đầu để tránh bỏ dở',
      description:
        'Với hơn 7 giờ mỗi tuần, tuần đầu nên nhẹ hơn khoảng 20% để tạo đà. Bạn vẫn giữ nguyên mục tiêu cuối kỳ.',
      kind: 'reduce-hours',
      impact: 'medium',
    });
  }

  return suggestions;
}

function applySuggestionToList(path: LearningPath, suggestionId: string): void {
  const mastery = masteryMap();
  const allItems = (): RoadmapItem[] => path.milestones.flatMap((milestone) => milestone.items);

  if (suggestionId === 'move-weak-first') {
    const weakIds = new Set(
      allItems()
        .filter((item) => item.conceptId && mastery[item.conceptId]?.level === 'weak')
        .map((item) => item.conceptId as ID),
    );
    if (weakIds.size === 0) return;

    const pool = allItems();
    // Ưu tiên tuyệt đối: giữ nguyên vị trí tương đối nhưng đẩy tất cả mục yếu lên trước
    path.milestones.forEach((milestone) => {
      const weakItems = milestone.items.filter((item) => item.conceptId && weakIds.has(item.conceptId));
      const others = milestone.items.filter((item) => !(item.conceptId && weakIds.has(item.conceptId)));
      milestone.items = [...weakItems, ...others].map((item, index) => ({ ...item, order: index + 1 }));
    });

    // Gom mục yếu về tuần đầu nếu tuần đó còn chỗ
    void pool;
    return;
  }

  if (suggestionId === 'add-revision') {
    path.milestones.forEach((milestone, index) => {
      if (index % 2 !== 1) return;
      const revision: RoadmapItem = {
        id: `${milestone.id}_rev`,
        milestoneId: milestone.id,
        order: milestone.items.length + 1,
        type: 'revision',
        title: `Ôn tập tổng hợp tuần ${milestone.index}`,
        description: 'Ôn lại toàn bộ khái niệm đã học trong hai tuần trước bằng thẻ ghi nhớ và trắc nghiệm ngắn.',
        estimatedMinutes: 40,
        completed: false,
        required: false,
        difficulty: 'medium',
        skills: ['Ghi nhớ dài hạn'],
        reason: 'AI đề xuất: chèn buổi ôn tập định kỳ để chống quên.',
      };
      milestone.items = [...milestone.items, revision];
    });
    return;
  }

  if (suggestionId === 'add-project') {
    const firstMilestone = path.milestones[0] ?? path.milestones.at(-1);
    if (!firstMilestone) return;
    const project: RoadmapItem = {
      id: `${path.id}_project`,
      milestoneId: firstMilestone.id,
      order: firstMilestone.items.length + 1,
      type: 'project',
      title: `Dự án nhỏ cho mục tiêu "${path.goalLabel}"`,
      description:
        'Tự chọn một bài toán nhỏ trong môn học, hoàn thành từ đầu đến cuối và ghi lại những gì đã học được.',
      courseId: path.courseIds[0],
      estimatedMinutes: 180,
      completed: false,
      required: false,
      difficulty: 'hard',
      skills: ['Làm dự án', 'Trình bày kết quả'],
      reason: 'AI đề xuất: có sản phẩm thực tế giúp ích khi phỏng vấn thực tập.',
    };
    firstMilestone.items = [...firstMilestone.items, project];
    return;
  }

  if (suggestionId === 'reduce-hours') {
    const firstMilestone: RoadmapMilestone | undefined = path.milestones[0];
    if (!firstMilestone) return;
    // Bỏ bớt các mục "tùy chọn" ở tuần đầu cho tới khi giảm ~20% khối lượng
    const target = Math.round(firstMilestone.items.reduce((sum, item) => sum + item.estimatedMinutes, 0) * 0.8);
    let current = firstMilestone.items.reduce((sum, item) => sum + item.estimatedMinutes, 0);
    const optional = [...firstMilestone.items].filter((item) => !item.required).sort((a, b) => b.estimatedMinutes - a.estimatedMinutes);
    const removed = new Set<ID>();
    for (const item of optional) {
      if (current <= target) break;
      removed.add(item.id);
      current -= item.estimatedMinutes;
    }
    if (removed.size > 0) {
      firstMilestone.items = firstMilestone.items
        .filter((item) => !removed.has(item.id))
        .map((item, index) => ({ ...item, order: index + 1 }));
    }
  }
}

/* ============================ DỊCH VỤ ============================ */

export const mockRoadmapService: RoadmapService = {
  async listGoals() {
    await mockDelay(MOCK_LATENCY.instant);
    return ROADMAP_GOALS;
  },

  async listPaths(): Promise<LearningPath[]> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    ensureCodeLinks();
    return [...db.learningPaths].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  async getActivePath(): Promise<LearningPath | null> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    ensureCodeLinks();
    const active = db.learningPaths
      .filter((path) => path.status === 'active' || path.status === 'paused')
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return active[0] ?? null;
  },

  async getPath(pathId: ID): Promise<LearningPath> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const path = pathById(pathId);
    if (!path) throw new Error('Không tìm thấy lộ trình.');
    return recomputePathTotals(path);
  },

  async generate(payload: GenerateRoadmapPayload): Promise<LearningPath> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();

    const { generated, pathId } = buildGeneratePayload({
      goal: payload.goal,
      weeklyMinutes: payload.weeklyMinutes,
      startDate: payload.startDate,
      usePlacementResult: payload.usePlacementResult,
      courseIds: payload.courseIds,
    });

    const path = toLearningPath({ pathId, payload, generated, generatedBy: 'rules' });

    // Một người học chỉ nên có một lộ trình "đang chạy"; các lộ trình cũ chuyển sang tạm dừng
    db.learningPaths = db.learningPaths.map((item) =>
      item.status === 'active' ? { ...item, status: 'paused' as const } : item,
    );
    db.learningPaths = [path, ...db.learningPaths];

    await learningEventsService.emit({
      type: 'roadmap-generated',
      courseId: path.courseIds[0],
      minutes: 0,
      payload: { pathId: path.id, goal: path.goal, totalItems: path.totalItems, generatedBy: 'rules' },
    });

    persistLearning();
    return path;
  },

  async regenerate(pathId: ID): Promise<LearningPath> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    const existing = pathById(pathId);
    if (!existing) throw new Error('Không tìm thấy lộ trình.');

    const payload: GenerateRoadmapPayload = {
      goal: existing.goal,
      courseIds: existing.courseIds,
      weeklyMinutes: existing.weeklyMinutes,
      startDate: existing.startDate.slice(0, 10),
      usePlacementResult: true,
    };

    const { generated } = buildGeneratePayload({
      goal: payload.goal,
      weeklyMinutes: payload.weeklyMinutes,
      startDate: payload.startDate,
      usePlacementResult: true,
      courseIds: payload.courseIds,
      pathId,
    });

    // Giữ lại trạng thái hoàn thành của những mục trùng khái niệm để không mất tiến độ
    const doneByConcept = new Map<ID, boolean>();
    existing.milestones
      .flatMap((milestone) => milestone.items)
      .forEach((item) => {
        if (item.conceptId && item.completed) doneByConcept.set(item.conceptId, true);
      });

    const rebuilt = toLearningPath({
      pathId,
      payload,
      generated,
      generatedBy: 'rules',
      createdAt: existing.createdAt,
    });
    rebuilt.milestones.forEach((milestone) => {
      milestone.items = milestone.items.map((item) =>
        item.conceptId && doneByConcept.get(item.conceptId) ? { ...item, completed: true, completedAt: new Date().toISOString() } : item,
      );
    });
    recomputePathTotals(rebuilt);

    db.learningPaths = db.learningPaths.map((path) => (path.id === pathId ? rebuilt : path));
    persistLearning();
    return rebuilt;
  },

  async tune(payload): Promise<RoadmapTuneResult> {
    await mockDelay(MOCK_LATENCY.slow);
    ensureLearningHydrated();
    const path = pathById(payload.pathId);
    if (!path) throw new Error('Không tìm thấy lộ trình.');
    if (!payload.confirmCost) {
      throw new Error('Cần xác nhận tốn 1 lượt AI trước khi tinh chỉnh.');
    }

    const spend = spendAiCredits(1, {
      feature: 'roadmap',
      courseId: path.courseIds[0],
      note: `Tinh chỉnh lộ trình "${path.title}" (${path.totalItems} mục, ${path.weeklyMinutes} phút/tuần)`,
    });

    if (!spend.billed) {
      return {
        billed: false,
        quotaRemaining: spend.remaining,
        note: 'Bạn đã dùng hết lượt AI hôm nay. Lượt sẽ được làm mới sau nửa đêm (giờ Việt Nam).',
        suggestions: [],
        path,
      };
    }

    const suggestions = buildSuggestions(path);
    const weakCount = totalWeakInPath(path);
    path.generatedBy = 'ai-tuned';
    path.aiTunedAt = new Date().toISOString();
    path.tuneNote =
      suggestions.length > 0
        ? `AI gợi ý ${suggestions.length} điều chỉnh (bạn chọn áp dụng). Lộ trình hiện có ${weakCount} mục cần củng cố.`
        : 'AI thấy lộ trình đã hợp lý, không đề xuất thay đổi lớn.';
    recomputePathTotals(path);
    persistLearning();

    return {
      billed: true,
      quotaRemaining: spend.remaining,
      note: path.tuneNote,
      suggestions,
      path,
    };
  },

  async applySuggestions(payload) {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const path = pathById(payload.pathId);
    if (!path) throw new Error('Không tìm thấy lộ trình.');

    payload.suggestionIds.forEach((suggestionId) => applySuggestionToList(path, suggestionId));
    path.tuneNote = `Đã áp dụng ${payload.suggestionIds.length} gợi ý của AI (bằng luật, miễn phí).`;
    recomputePathTotals(path);
    persistLearning();
    return path;
  },

  async reorder(payload: ReorderRoadmapPayload): Promise<RoadmapReorderResult> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const path = pathById(payload.pathId);
    if (!path) throw new Error('Không tìm thấy lộ trình.');
    const milestone = path.milestones.find((item) => item.id === payload.milestoneId);
    if (!milestone) throw new Error('Không tìm thấy mốc tuần.');

    const ordered = payload.orderedItemIds
      .map((itemId) => milestone.items.find((item) => item.id === itemId))
      .filter((item): item is RoadmapItem => Boolean(item));
    const rest = milestone.items.filter((item) => !payload.orderedItemIds.includes(item.id));
    milestone.items = [...ordered, ...rest].map((item, index) => ({ ...item, order: index + 1 }));

    recomputePathTotals(path);
    persistLearning();

    const allItems = path.milestones
      .slice()
      .sort((a, b) => a.index - b.index)
      .flatMap((entry) => entry.items)
      .map((item) => ({ id: item.id, conceptId: item.conceptId }));

    const violations = findPrerequisiteViolations(allItems, mockConceptRelations).map((violation) => {
      const prerequisite = allItems.find((item) => item.id === violation.prerequisiteItemId);
      const dependent = allItems.find((item) => item.id === violation.dependentItemId);
      return {
        prerequisiteItemId: violation.prerequisiteItemId,
        dependentItemId: violation.dependentItemId,
        message: `"${dependent?.conceptId ?? violation.dependentId}" đang nằm trước khái niệm tiên quyết "${
          prerequisite?.conceptId ?? violation.prerequisiteId
        }". Bạn vẫn có thể giữ nguyên, nhưng nên học theo thứ tự gợi ý.`,
      };
    });

    return { path, violations };
  },

  async toggleItem(payload) {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const path = pathById(payload.pathId);
    if (!path) throw new Error('Không tìm thấy lộ trình.');

    let toggled: RoadmapItem | undefined;
    path.milestones.forEach((milestone) => {
      milestone.items = milestone.items.map((item) => {
        if (item.id !== payload.itemId) return item;
        const next: RoadmapItem = {
          ...item,
          completed: payload.completed,
          completedAt: payload.completed ? new Date().toISOString() : undefined,
        };
        toggled = next;
        return next;
      });
    });

    recomputePathTotals(path);
    persistLearning();

    if (toggled && payload.completed) {
      await learningEventsService.emit({
        type: 'roadmap-item-complete',
        courseId: toggled.courseId ?? path.courseIds[0],
        conceptIds: toggled.conceptId ? [toggled.conceptId] : [],
        minutes: toggled.estimatedMinutes,
        payload: { pathId: path.id, itemId: toggled.id, itemType: toggled.type },
      });
      persistLearning();
    }

    return path;
  },

  async updateStatus(payload) {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const path = pathById(payload.pathId);
    if (!path) throw new Error('Không tìm thấy lộ trình.');
    path.status = payload.status;
    path.updatedAt = new Date().toISOString();
    persistLearning();
    return path;
  },

  async deletePath(pathId: ID): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    db.learningPaths = db.learningPaths.filter((path) => path.id !== pathId);
    persistLearning();
  },

  async getProgress(pathId?: ID): Promise<RoadmapProgressSummary | null> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();

    const path = pathId ? pathById(pathId) : (await mockRoadmapService.getActivePath());
    if (!path) return null;

    const milestones = [...path.milestones].sort((a, b) => a.index - b.index);
    const currentMilestone = milestones.find((milestone) => milestone.status !== 'completed') ?? milestones.at(-1);
    const nextItem = currentMilestone?.items.find((item) => !item.completed) ?? null;

    const today = todayKey();
    const startedWeeksAgo = Math.max(
      0,
      Math.floor((new Date(today).getTime() - new Date(path.startDate.slice(0, 10)).getTime()) / (7 * 86_400_000)),
    );
    const expectedCompleted = Math.min(
      path.totalItems,
      Math.round(((startedWeeksAgo + 1) * path.weeklyMinutes) / Math.max(1, path.totalMinutes / Math.max(1, path.totalItems))),
    );
    const behindByItems = Math.max(0, expectedCompleted - path.completedItems);

    return {
      pathId: path.id,
      title: path.title,
      goalLabel: path.goalLabel,
      progressPercent: path.progressPercent,
      completedItems: path.completedItems,
      totalItems: path.totalItems,
      currentMilestoneTitle: currentMilestone?.title ?? 'Chưa có mốc tuần',
      currentMilestoneIndex: (currentMilestone?.index ?? 1) - 1,
      totalMilestones: milestones.length,
      nextItem,
      estimatedFinishDate: path.targetEndDate,
      onTrack: behindByItems === 0,
      behindByItems,
      studyMinutesThisWeek: learningMinutesIn(7),
      weeklyMinutes: path.weeklyMinutes,
    };
  },

  async createFromPlacement(payload): Promise<LearningPath> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();

    const result = db.placementResults.find((item) => item.testId === payload.testId);
    if (!result) throw new Error('Chưa có kết quả kiểm tra đầu vào cho môn này.');

    const weeklyMinutes = payload.weeklyMinutes ?? result.recommendedWeeklyMinutes ?? 420;
    const { generated, pathId } = buildGeneratePayload({
      goal: 'pass-course',
      weeklyMinutes,
      startDate: vnDateKey(new Date()),
      usePlacementResult: true,
      courseIds: [result.courseId],
    });

    const path = toLearningPath({
      pathId,
      payload: {
        goal: 'pass-course',
        courseIds: [result.courseId],
        weeklyMinutes,
        startDate: vnDateKey(new Date()),
        usePlacementResult: true,
      },
      generated,
      generatedBy: 'rules',
    });
    path.title = `Củng cố ${result.courseName} · ${generated.weeks} tuần`;
    path.tuneNote = `Sinh từ kết quả kiểm tra đầu vào ngày ${result.completedAt.slice(0, 10)} (điểm ${result.percentage}%).`;

    db.learningPaths = db.learningPaths.map((item) =>
      item.status === 'active' ? { ...item, status: 'paused' as const } : item,
    );
    db.learningPaths = [path, ...db.learningPaths];

    await learningEventsService.emit({
      type: 'roadmap-generated',
      courseId: result.courseId,
      payload: { pathId: path.id, goal: path.goal, fromPlacementTestId: result.testId, totalItems: path.totalItems },
    });

    persistLearning();
    return path;
  },
};

/** Ngày bắt đầu mốc tuần thứ `weekIndex` (giao diện hiển thị khoảng ngày của mỗi tuần) */
export function weekStartOf(path: LearningPath, weekIndex: number): string {
  return milestoneStartDate(path.startDate.slice(0, 10), weekIndex);
}

/** Ngày kết thúc mốc tuần (bắt đầu tuần sau trừ 1 ngày) */
export function weekEndOf(path: LearningPath, weekIndex: number): string {
  return addVnDays(milestoneStartDate(path.startDate.slice(0, 10), weekIndex + 1), -1);
}
