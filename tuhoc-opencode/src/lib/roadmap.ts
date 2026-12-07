import { ROADMAP } from './constants';
import { analyzeGraph, prerequisiteAncestors } from './knowledge-gaps';
import { addVnDays, vnDayStartIso, vnDateKey } from './vn-date';
import type {
  Concept,
  ConceptMastery,
  ConceptRelation,
  DifficultyLevel,
  ID,
  RoadmapGoal,
  RoadmapItem,
  RoadmapItemType,
  RoadmapMilestone,
} from '@/types';

/**
 * Sinh **lộ trình cá nhân hoá theo luật** (mốc 4, mục 4) — hoàn toàn thuần, **không AI**.
 *
 * Quy trình:
 * 1. Chọn khái niệm mục tiêu của hướng nghề + toàn bộ tiên quyết của chúng.
 * 2. Sắp theo thứ tự tô-pô (không bao giờ học khái niệm phụ thuộc trước tiên quyết).
 * 3. Bỏ qua/giảm nhẹ khái niệm đã vững; tăng thời lượng cho khái niệm bị điểm yếu
 *    trong bài kiểm tra đầu vào.
 * 4. Ước lượng thời gian từng mục và **chia đều theo số giờ rảnh mỗi tuần**.
 * 5. Cắt bớt mục nếu vượt quá số tuần tối đa (luôn ưu tiên tiên quyết + điểm yếu).
 */

/* ================================ HƯỚNG NGHỀ / MỤC TIÊU ================================ */

export interface RoadmapGoalDefinition {
  goal: RoadmapGoal;
  label: string;
  description: string;
  courseIds: ID[];
  conceptIds: ID[];
  skills: string[];
  suggestedWeeklyMinutes: number;
}

export const ROADMAP_GOALS: RoadmapGoalDefinition[] = [
  {
    goal: 'pass-course',
    label: 'Qua môn',
    description: 'Củng cố kiến thức trọng tâm các môn đang học để đạt điểm qua môn an toàn.',
    courseIds: ['crs_c', 'crs_dsa', 'crs_db', 'crs_os', 'crs_net'],
    conceptIds: ['cpt_dsa_complexity', 'cpt_db_sql_basic', 'cpt_os_process', 'cpt_net_osi', 'cpt_c_pointer'],
    skills: ['Nền tảng CNTT', 'Ôn thi'],
    suggestedWeeklyMinutes: 420,
  },
  {
    goal: 'web-internship',
    label: 'Thực tập Web',
    description: 'Chuẩn bị kỹ năng thực tập: JavaScript/TypeScript, React, REST API, xác thực và triển khai.',
    courseIds: ['crs_web', 'crs_db'],
    conceptIds: ['cpt_web_js', 'cpt_web_react', 'cpt_web_hooks', 'cpt_web_rest_api', 'cpt_web_auth', 'cpt_web_deploy'],
    skills: ['JavaScript', 'React', 'REST API', 'Bảo mật web'],
    suggestedWeeklyMinutes: 600,
  },
  {
    goal: 'ai-data',
    label: 'AI / Dữ liệu',
    description: 'Xây nền Python, numpy/pandas và học máy để làm đồ án AI hoặc thực tập phân tích dữ liệu.',
    courseIds: ['crs_ai', 'crs_py'],
    conceptIds: ['cpt_py_numpy', 'cpt_py_pandas', 'cpt_ai_ml', 'cpt_ai_eval', 'cpt_ai_neural'],
    skills: ['Python', 'Học máy', 'Phân tích dữ liệu'],
    suggestedWeeklyMinutes: 600,
  },
  {
    goal: 'devops',
    label: 'DevOps',
    description: 'Nắm hệ điều hành, mạng, triển khai và tự động hoá để vận hành hệ thống.',
    courseIds: ['crs_os', 'crs_net'],
    conceptIds: ['cpt_os_filesystem', 'cpt_net_security', 'cpt_web_deploy', 'cpt_py_scripting'],
    skills: ['Linux', 'Mạng', 'CI/CD', 'Tự động hoá'],
    suggestedWeeklyMinutes: 480,
  },
  {
    goal: 'security',
    label: 'Bảo mật',
    description: 'Đi từ nền mạng, hệ điều hành tới bảo mật ứng dụng web và phòng chống tấn công.',
    courseIds: ['crs_net', 'crs_os'],
    conceptIds: ['cpt_net_security', 'cpt_web_auth', 'cpt_c_malloc', 'cpt_os_sync'],
    skills: ['An toàn mạng', 'Bảo mật ứng dụng'],
    suggestedWeeklyMinutes: 480,
  },
  {
    goal: 'mobile',
    label: 'Lập trình di động',
    description: 'Vững OOP Java, cấu trúc dữ liệu và API để phát triển ứng dụng di động.',
    courseIds: ['crs_java'],
    conceptIds: ['cpt_java_class', 'cpt_java_collection', 'cpt_java_thread', 'cpt_web_rest_api'],
    skills: ['OOP', 'Java', 'API'],
    suggestedWeeklyMinutes: 480,
  },
  {
    goal: 'improve-gpa',
    label: 'Củng cố nền tảng',
    description: 'Vá các lỗ hổng kiến thức đang kéo điểm trung bình xuống.',
    courseIds: [],
    conceptIds: [],
    skills: ['Nền tảng CNTT'],
    suggestedWeeklyMinutes: 300,
  },
];

export function goalDefinitionOf(goal: RoadmapGoal): RoadmapGoalDefinition {
  return ROADMAP_GOALS.find((item) => item.goal === goal) ?? (ROADMAP_GOALS[0] as RoadmapGoalDefinition);
}

/* ================================ SINH LỘ TRÌNH ================================ */

export interface GenerateRoadmapInput {
  pathId: ID;
  goal: RoadmapGoal;
  weeklyMinutes: number;
  /** Khoá ngày yyyy-MM-dd (giờ Việt Nam) */
  startDate: string;
  weeks?: number;
  concepts: Concept[];
  relations: ConceptRelation[];
  mastery: Record<ID, ConceptMastery>;
  /** Khái niệm yếu phát hiện từ bài kiểm tra đầu vào */
  placementWeakConceptIds?: ID[];
  /** Bỏ qua các khái niệm đã vững (mặc định true) */
  skipMastered?: boolean;
}

export interface GeneratedRoadmap {
  milestones: RoadmapMilestone[];
  items: RoadmapItem[];
  courseIds: ID[];
  totalMinutes: number;
  skills: string[];
  startDate: string;
  targetEndDate: string;
  weeks: number;
  /** Số khái niệm đã vững nên được lược bớt */
  skippedStrongCount: number;
}

/** Sắp một tập khái niệm theo thứ tự tiên quyết (tiên quyết luôn trước) */
export function prerequisiteSafeOrder(conceptIds: ID[], relations: ConceptRelation[]): ID[] {
  const { order } = analyzeGraph(relations);
  const wanted = new Set(conceptIds);
  const ordered = order.filter((id) => wanted.has(id));
  // Khái niệm không có cạnh nào thì giữ nguyên thứ tự đầu vào
  const missing = [...wanted].filter((id) => !ordered.includes(id));
  return [...ordered, ...missing];
}

function itemTypeMinutes(type: RoadmapItemType, concept: Concept, weak: boolean): number {
  const base = type === 'document' ? Math.min(120, Math.max(30, concept.estimatedMinutes)) : ROADMAP.minutesByType[type];
  const boosted = weak ? Math.round(base * ROADMAP.weakConceptFactor) : base;
  return Math.max(15, boosted);
}

function itemTypeFor(concept: Concept, weak: boolean, index: number): RoadmapItemType {
  if (index === 0) return 'document';
  if (weak && index === 1) return 'flashcard';
  if (index === 1) return 'quiz';
  return 'revision';
}

function buildItemsForConcept(
  concept: Concept,
  weak: boolean,
  pathId: ID,
  courseNameOf: (courseId: ID) => string,
  items: RoadmapItem[],
): void {
  const parts = concept.documentIds.length > 0 ? 2 : 1;
  const types: RoadmapItemType[] = [];
  for (let index = 0; index < Math.min(parts, 3); index += 1) {
    types.push(itemTypeFor(concept, weak, index));
  }

  types.forEach((type, index) => {
    const minutes = itemTypeMinutes(type, concept, weak);
    const order = items.length + 1;
    items.push({
      id: `${pathId}_i${order}`,
      milestoneId: `${pathId}_m1`,
      order,
      type,
      title:
        type === 'document'
          ? `Học: ${concept.name}`
          : type === 'flashcard'
            ? `Ôn thẻ: ${concept.name}`
            : type === 'quiz'
              ? `Luyện trắc nghiệm: ${concept.name}`
              : `Ôn nhanh: ${concept.name}`,
      description: concept.description,
      courseId: concept.courseId,
      courseName: courseNameOf(concept.courseId),
      resourceId:
        type === 'document'
          ? concept.documentIds[index] ?? concept.documentIds[0]
          : type === 'flashcard'
            ? concept.deckIds[0]
            : undefined,
      estimatedMinutes: minutes,
      completed: false,
      required: index === 0,
      difficulty: concept.difficulty as DifficultyLevel,
      skills: concept.tags.length > 0 ? concept.tags : [concept.courseShortName],
      conceptId: concept.id,
      addressesWeakness: weak ? concept.name : undefined,
      reason: weak
        ? 'Bạn còn yếu ở khái niệm này (theo bài kiểm tra đầu vào hoặc trắc nghiệm gần đây).'
        : 'Khái niệm này là tiên quyết hoặc kiến thức trọng tâm của lộ trình.',
    });
  });
}

function distributeAcrossWeeks(
  items: RoadmapItem[],
  weeklyMinutes: number,
  weeks: number,
  pathId: ID,
): { items: RoadmapItem[]; milestones: RoadmapMilestone[] } {
  const safeWeekly = Math.max(60, weeklyMinutes);
  const budget = safeWeekly * Math.max(1, weeks);

  // Cắt bớt theo ngân sách thời gian, giữ nguyên thứ tự ưu tiên
  const kept: RoadmapItem[] = [];
  let spent = 0;
  items.forEach((item) => {
    if (spent + item.estimatedMinutes > budget) return;
    spent += item.estimatedMinutes;
    kept.push(item);
  });

  let week = 1;
  let minutesInWeek = 0;
  const grouped = new Map<number, RoadmapItem[]>();

  kept.forEach((item, index) => {
    if (minutesInWeek > 0 && minutesInWeek + item.estimatedMinutes > safeWeekly) {
      // Tuần đã đầy: sang tuần mới, nhưng không vượt quá số tuần cho phép
      if (week + 1 > weeks) return;
      week += 1;
      minutesInWeek = 0;
    }
    minutesInWeek += item.estimatedMinutes;
    const bucket = grouped.get(week) ?? [];
    bucket.push({ ...item, milestoneId: `${pathId}_m${week}`, order: bucket.length + 1, id: `${pathId}_i${index + 1}` });
    grouped.set(week, bucket);
  });

  const milestones: RoadmapMilestone[] = [...grouped.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([weekIndex, weekItems]) => {
      const targetMinutes = weekItems.reduce((sum, item) => sum + item.estimatedMinutes, 0);
      return {
        id: `${pathId}_m${weekIndex}`,
        pathId,
        index: weekIndex,
        title: `Tuần ${weekIndex}`,
        description:
          weekItems.length > 0
            ? weekItems.map((item) => item.title).slice(0, 3).join(' • ')
            : 'Không có mục nào',
        weekStart: weekIndex,
        weekEnd: weekIndex,
        targetMinutes,
        completedMinutes: 0,
        progressPercent: 0,
        status: weekIndex === 1 ? 'in-progress' : 'locked',
        items: weekItems,
      } satisfies RoadmapMilestone;
    });

  return { items: milestones.flatMap((milestone) => milestone.items), milestones };
}

/** Sinh toàn bộ lộ trình theo luật (hàm thuần, tất định) */
export function generateRoadmap(input: GenerateRoadmapInput): GeneratedRoadmap {
  const definition = goalDefinitionOf(input.goal);
  const byId = new Map(input.concepts.map((concept) => [concept.id, concept]));
  const courseNameOf = (courseId: ID) =>
    input.concepts.find((concept) => concept.courseId === courseId)?.courseShortName ?? 'Môn học';

  const placementWeak = new Set(input.placementWeakConceptIds ?? []);

  // 1) Khái niệm mục tiêu
  let targetIds: ID[];
  if (input.goal === 'improve-gpa') {
    // Củng cố nền tảng ⇒ chọn mọi khái niệm đang yếu/chưa học
    targetIds = input.concepts
      .filter((concept) => {
        const level = input.mastery[concept.id]?.level ?? 'not-started';
        return level === 'weak' || level === 'not-started' || placementWeak.has(concept.id);
      })
      .map((concept) => concept.id);
  } else {
    const fromCourses = input.concepts
      .filter((concept) => definition.courseIds.includes(concept.courseId))
      .filter((concept) => {
        const level = input.mastery[concept.id]?.level ?? 'not-started';
        return level !== 'strong' || placementWeak.has(concept.id);
      })
      .map((concept) => concept.id);
    targetIds = [...new Set([...definition.conceptIds, ...fromCourses])];
  }

  // 2) Bổ sung tiên quyết và sắp theo thứ tự học
  const withPrereqs = new Set<ID>(targetIds);
  targetIds.forEach((id) => {
    prerequisiteAncestors(id, input.relations).forEach((ancestor) => withPrereqs.add(ancestor));
  });

  let ordered = prerequisiteSafeOrder([...withPrereqs], input.relations);

  // 3) Lược khái niệm đã vững (nhưng vẫn giữ nếu là tiên quyết quan trọng đang mở ra nhiều thứ)
  let skippedStrongCount = 0;
  if (input.skipMastered !== false) {
    const strongIds = new Set(
      ordered.filter((id) => {
        const level = input.mastery[id]?.level ?? 'not-started';
        const isTarget = definition.conceptIds.includes(id);
        return level === 'strong' && !isTarget && !placementWeak.has(id);
      }),
    );
    skippedStrongCount = strongIds.size;
    ordered = ordered.filter((id) => !strongIds.has(id));
  }

  // 4) Ưu tiên điểm yếu lên trước nhưng vẫn giữ ràng buộc tiên quyết
  const weakFirst = ordered.filter((id) => {
    const level = input.mastery[id]?.level ?? 'not-started';
    return level === 'weak' || level === 'not-started' || placementWeak.has(id);
  });
  const rest = ordered.filter((id) => !weakFirst.includes(id));
  const prioritized = [...weakFirst, ...rest];

  // 5) Tạo mục học cho từng khái niệm (tối đa `maxConcepts`)
  const items: RoadmapItem[] = [];
  prioritized.slice(0, ROADMAP.maxConcepts).forEach((conceptId) => {
    const concept = byId.get(conceptId);
    if (!concept) return;
    const level = input.mastery[conceptId]?.level ?? 'not-started';
    const weak = level === 'weak' || level === 'not-started' || placementWeak.has(conceptId);
    buildItemsForConcept(concept, weak, input.pathId, courseNameOf, items);
  });

  const weeks = Math.max(1, Math.min(ROADMAP.maxWeeks, input.weeks ?? ROADMAP.maxWeeks));
  const distributed = distributeAcrossWeeks(items, input.weeklyMinutes, weeks, input.pathId);

  const courseIds = [...new Set(distributed.items.map((item) => item.courseId).filter((id): id is ID => Boolean(id)))];

  return {
    milestones: distributed.milestones,
    items: distributed.items,
    courseIds,
    totalMinutes: distributed.items.reduce((sum, item) => sum + item.estimatedMinutes, 0),
    skills: definition.skills,
    startDate: vnDayStartIso(input.startDate),
    targetEndDate: vnDayStartIso(addVnDays(input.startDate, distributed.milestones.length * 7)),
    weeks: distributed.milestones.length,
    skippedStrongCount,
  };
}

/* ================================ KIỂM TRA RÀNG BUỘC ================================ */

/**
 * Kiểm tra thứ tự mục sau khi người học kéo–thả có vi phạm tiên quyết không.
 * Trả về danh sách cặp vi phạm để UI hiện cảnh báo (cho phép người học tự quyết
 * định nhưng nhắc rõ hậu quả).
 */
export function findPrerequisiteViolations(
  orderedItems: Array<{ id: ID; conceptId?: ID }>,
  relations: ConceptRelation[],
): Array<{ prerequisiteId: ID; dependentId: ID; prerequisiteItemId: ID; dependentItemId: ID }> {
  const { prerequisiteMap } = analyzeGraph(relations);
  const positionOf = new Map<ID, number>();
  const itemOf = new Map<ID, ID>();

  orderedItems.forEach((item, index) => {
    if (!item.conceptId) return;
    positionOf.set(item.conceptId, index);
    itemOf.set(item.conceptId, item.id);
  });

  const violations: Array<{ prerequisiteId: ID; dependentId: ID; prerequisiteItemId: ID; dependentItemId: ID }> = [];
  positionOf.forEach((dependentPosition, conceptId) => {
    (prerequisiteMap.get(conceptId) ?? []).forEach((prerequisiteId) => {
      const prerequisitePosition = positionOf.get(prerequisiteId);
      if (prerequisitePosition === undefined) return;
      if (prerequisitePosition > dependentPosition) {
        violations.push({
          prerequisiteId,
          dependentId: conceptId,
          prerequisiteItemId: itemOf.get(prerequisiteId) ?? prerequisiteId,
          dependentItemId: itemOf.get(conceptId) ?? conceptId,
        });
      }
    });
  });
  return violations;
}

/** Tuần bắt đầu (khoá ngày) của một mốc, dùng cho lịch mốc 6 */
export function milestoneStartDate(startDate: string, weekIndex: number): string {
  return vnDateKey(new Date(vnDayStartIso(addVnDays(startDate, (weekIndex - 1) * 7))));
}
