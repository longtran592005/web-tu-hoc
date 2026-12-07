import { describe, expect, it } from 'vitest';
import { ROADMAP } from '@/lib/constants';
import {
  ROADMAP_GOALS,
  findPrerequisiteViolations,
  generateRoadmap,
  goalDefinitionOf,
  milestoneStartDate,
  prerequisiteSafeOrder,
} from '@/lib/roadmap';
import type { Concept, ConceptMastery, ConceptRelation, MasteryLevel } from '@/types';

function concept(id: string, courseId: string, overrides: Partial<Concept> = {}): Concept {
  return {
    id,
    slug: id,
    courseId,
    courseName: courseId === 'crs_web' ? 'Lập trình Web' : 'Trí tuệ nhân tạo',
    courseShortName: courseId === 'crs_web' ? 'Web' : 'AI',
    name: `Khái niệm ${id}`,
    nameEn: id,
    description: 'Mô tả khái niệm',
    difficulty: 'medium',
    estimatedMinutes: 60,
    documentIds: [`doc_${id}`],
    deckIds: [`deck_${id}`],
    weight: 1,
    tags: ['Kỹ năng'],
    ...overrides,
  };
}

function prereq(source: string, target: string): ConceptRelation {
  return { source, target, kind: 'prerequisite', label: 'tiên quyết' };
}

const WEB_CONCEPTS = [
  concept('cpt_web_html', 'crs_web'),
  concept('cpt_web_css', 'crs_web'),
  concept('cpt_web_js', 'crs_web'),
  concept('cpt_web_react', 'crs_web'),
  concept('cpt_web_hooks', 'crs_web'),
  concept('cpt_web_rest_api', 'crs_web'),
  concept('cpt_web_auth', 'crs_web'),
  concept('cpt_web_deploy', 'crs_web'),
];

const WEB_RELATIONS: ConceptRelation[] = [
  prereq('cpt_web_html', 'cpt_web_css'),
  prereq('cpt_web_css', 'cpt_web_js'),
  prereq('cpt_web_js', 'cpt_web_react'),
  prereq('cpt_web_react', 'cpt_web_hooks'),
  prereq('cpt_web_js', 'cpt_web_rest_api'),
  prereq('cpt_web_rest_api', 'cpt_web_auth'),
  prereq('cpt_web_react', 'cpt_web_deploy'),
];

const AI_CONCEPTS = [
  concept('cpt_py_numpy', 'crs_py', { courseShortName: 'Python' }),
  concept('cpt_py_pandas', 'crs_py', { courseShortName: 'Python' }),
  concept('cpt_ai_ml', 'crs_ai'),
];
const AI_RELATIONS: ConceptRelation[] = [prereq('cpt_py_numpy', 'cpt_py_pandas'), prereq('cpt_py_pandas', 'cpt_ai_ml')];

function masteryOf(entries: Record<string, MasteryLevel>): Record<string, ConceptMastery> {
  return Object.fromEntries(
    Object.entries(entries).map(([conceptId, level]) => [
      conceptId,
      {
        conceptId,
        level,
        score: level === 'strong' ? 90 : level === 'learning' ? 60 : level === 'weak' ? 20 : 0,
        evidence: { quizAccuracy: 0, quizAttempts: 0, flashcardRetention: 0, flashcardReviews: 0, coverageRatio: 0 },
        weakSignals: [],
        computedAt: '2026-03-14T01:00:00.000Z',
      } satisfies ConceptMastery,
    ]),
  );
}

describe('roadmap — danh mục mục tiêu', () => {
  it('có đủ các hướng nghề của đặc tả và tra cứu được', () => {
    const goals = ROADMAP_GOALS.map((item) => item.goal);
    expect(goals).toContain('pass-course');
    expect(goals).toContain('web-internship');
    expect(goals).toContain('ai-data');
    expect(goals).toContain('devops');
    expect(goals).toContain('security');
    expect(goalDefinitionOf('web-internship').label).toContain('Web');
    expect(goalDefinitionOf('unknown' as never).goal).toBe('pass-course');
  });
});

describe('roadmap — thứ tự tiên quyết', () => {
  it('prerequisiteSafeOrder luôn đặt tiên quyết trước', () => {
    const order = prerequisiteSafeOrder(
      ['cpt_web_hooks', 'cpt_web_react', 'cpt_web_js', 'cpt_web_deploy'],
      WEB_RELATIONS,
    );
    expect(order.indexOf('cpt_web_js')).toBeLessThan(order.indexOf('cpt_web_react'));
    expect(order.indexOf('cpt_web_react')).toBeLessThan(order.indexOf('cpt_web_hooks'));
    expect(order.indexOf('cpt_web_react')).toBeLessThan(order.indexOf('cpt_web_deploy'));
  });

  it('lộ trình sinh ra không vi phạm tiên quyết', () => {
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'web-internship',
      weeklyMinutes: 420,
      startDate: '2026-03-16',
      concepts: WEB_CONCEPTS,
      relations: WEB_RELATIONS,
      mastery: masteryOf({}),
    });
    const positions = new Map<string, number>();
    plan.items.forEach((item, index) => {
      if (item.conceptId && !positions.has(item.conceptId)) positions.set(item.conceptId, index);
    });
    const pairs: Array<[string, string]> = [
      ['cpt_web_js', 'cpt_web_react'],
      ['cpt_web_react', 'cpt_web_hooks'],
      ['cpt_web_js', 'cpt_web_rest_api'],
      ['cpt_web_rest_api', 'cpt_web_auth'],
    ];
    pairs.forEach(([source, target]) => {
      const sourcePosition = positions.get(source);
      const targetPosition = positions.get(target);
      if (sourcePosition === undefined || targetPosition === undefined) return;
      expect(sourcePosition).toBeLessThan(targetPosition);
    });
    expect(plan.items.length).toBeGreaterThan(0);
  });

  it('findPrerequisiteViolations phát hiện thứ tự bị đảo sau khi kéo–thả', () => {
    const items = [
      { id: 'i1', conceptId: 'cpt_web_react' },
      { id: 'i2', conceptId: 'cpt_web_js' },
    ];
    const violations = findPrerequisiteViolations(items, WEB_RELATIONS);
    expect(violations).toHaveLength(1);
    expect(violations[0]?.prerequisiteId).toBe('cpt_web_js');
    expect(violations[0]?.dependentId).toBe('cpt_web_react');
  });
});

describe('roadmap — phân bổ theo tuần', () => {
  it('không tuần nào vượt quá số phút rảnh mỗi tuần', () => {
    const weeklyMinutes = 300;
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'web-internship',
      weeklyMinutes,
      startDate: '2026-03-16',
      concepts: WEB_CONCEPTS,
      relations: WEB_RELATIONS,
      mastery: masteryOf({}),
    });
    plan.milestones.forEach((milestone) => {
      expect(milestone.targetMinutes).toBeLessThanOrEqual(weeklyMinutes);
    });
    expect(plan.milestones[0]?.targetMinutes).toBeGreaterThan(0);
    expect(plan.totalMinutes).toBe(plan.items.reduce((sum, item) => sum + item.estimatedMinutes, 0));
  });

  it('không vượt quá tổng ngân sách thời gian của số tuần tối đa', () => {
    const weeklyMinutes = 120;
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'web-internship',
      weeklyMinutes,
      startDate: '2026-03-16',
      weeks: 2,
      concepts: WEB_CONCEPTS,
      relations: WEB_RELATIONS,
      mastery: masteryOf({}),
    });
    expect(plan.totalMinutes).toBeLessThanOrEqual(weeklyMinutes * 2);
    expect(plan.milestones.length).toBeLessThanOrEqual(2);
  });

  it('đánh số mốc theo tuần và mốc đầu tiên đang thực hiện', () => {
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'web-internship',
      weeklyMinutes: 300,
      startDate: '2026-03-16',
      concepts: WEB_CONCEPTS,
      relations: WEB_RELATIONS,
      mastery: masteryOf({}),
    });
    expect(plan.milestones[0]?.index).toBe(1);
    expect(plan.milestones[0]?.status).toBe('in-progress');
    expect(plan.milestones[0]?.title).toBe('Tuần 1');
    if (plan.milestones[1]) expect(plan.milestones[1].status).toBe('locked');
  });

  it('trả về ngày bắt đầu/kết thúc theo giờ Việt Nam', () => {
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'web-internship',
      weeklyMinutes: 300,
      startDate: '2026-03-16',
      concepts: WEB_CONCEPTS,
      relations: WEB_RELATIONS,
      mastery: masteryOf({}),
    });
    expect(plan.startDate).toBe('2026-03-15T17:00:00.000Z');
    expect(milestoneStartDate('2026-03-16', 1)).toBe('2026-03-16');
    expect(milestoneStartDate('2026-03-16', 2)).toBe('2026-03-23');
  });
});

describe('roadmap — cá nhân hoá', () => {
  it('mục tiêu khác nhau cho lộ trình khác nhau', () => {
    const web = generateRoadmap({
      pathId: 'path_web',
      goal: 'web-internship',
      weeklyMinutes: 300,
      startDate: '2026-03-16',
      concepts: [...WEB_CONCEPTS, ...AI_CONCEPTS],
      relations: [...WEB_RELATIONS, ...AI_RELATIONS],
      mastery: masteryOf({}),
    });
    const ai = generateRoadmap({
      pathId: 'path_ai',
      goal: 'ai-data',
      weeklyMinutes: 300,
      startDate: '2026-03-16',
      concepts: [...WEB_CONCEPTS, ...AI_CONCEPTS],
      relations: [...WEB_RELATIONS, ...AI_RELATIONS],
      mastery: masteryOf({}),
    });
    const webConcepts = new Set(web.items.map((item) => item.conceptId));
    const aiConcepts = new Set(ai.items.map((item) => item.conceptId));
    expect(webConcepts.has('cpt_web_react')).toBe(true);
    expect(aiConcepts.has('cpt_web_react')).toBe(false);
    expect(aiConcepts.has('cpt_ai_ml')).toBe(true);
    expect(web.skills).not.toEqual(ai.skills);
  });

  it('lược bớt khái niệm đã vững', () => {
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'web-internship',
      weeklyMinutes: 300,
      startDate: '2026-03-16',
      concepts: WEB_CONCEPTS,
      relations: WEB_RELATIONS,
      mastery: masteryOf({ cpt_web_html: 'strong', cpt_web_css: 'strong' }),
    });
    expect(plan.skippedStrongCount).toBeGreaterThanOrEqual(2);
    expect(plan.items.some((item) => item.conceptId === 'cpt_web_html')).toBe(false);
    expect(plan.items.some((item) => item.conceptId === 'cpt_web_css')).toBe(false);
  });

  it('giữ khái niệm đã vững nếu là mục tiêu của hướng nghề', () => {
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'web-internship',
      weeklyMinutes: 300,
      startDate: '2026-03-16',
      concepts: WEB_CONCEPTS,
      relations: WEB_RELATIONS,
      mastery: masteryOf({ cpt_web_react: 'strong' }),
    });
    expect(plan.items.some((item) => item.conceptId === 'cpt_web_react')).toBe(true);
  });

  it('ưu tiên khái niệm yếu lên trước khái niệm đang học', () => {
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'security',
      weeklyMinutes: 600,
      startDate: '2026-03-16',
      concepts: [concept('cpt_c_malloc', 'crs_c'), concept('cpt_os_sync', 'crs_os'), concept('cpt_net_security', 'crs_net')],
      relations: [],
      mastery: masteryOf({ cpt_c_malloc: 'learning', cpt_os_sync: 'weak', cpt_net_security: 'not-started' }),
    });
    const firstWeak = plan.items.findIndex((item) => item.conceptId === 'cpt_os_sync');
    const firstLearning = plan.items.findIndex((item) => item.conceptId === 'cpt_c_malloc');
    expect(firstWeak).toBeGreaterThanOrEqual(0);
    expect(firstWeak).toBeLessThan(firstLearning);
  });

  it('đánh dấu mục bù điểm yếu từ bài kiểm tra đầu vào', () => {
    const plan = generateRoadmap({
      pathId: 'path_test',
      goal: 'web-internship',
      weeklyMinutes: 600,
      startDate: '2026-03-16',
      concepts: WEB_CONCEPTS,
      relations: WEB_RELATIONS,
      mastery: masteryOf({}),
      placementWeakConceptIds: ['cpt_web_react'],
    });
    const item = plan.items.find((entry) => entry.conceptId === 'cpt_web_react');
    expect(item?.addressesWeakness).toBe('Khái niệm cpt_web_react');
    expect(item?.reason).toContain('còn yếu');
  });

  it('đầu vào rỗng không gây lỗi', () => {
    const plan = generateRoadmap({
      pathId: 'path_empty',
      goal: 'improve-gpa',
      weeklyMinutes: 300,
      startDate: '2026-03-16',
      concepts: [],
      relations: [],
      mastery: {},
    });
    expect(plan.items).toEqual([]);
    expect(plan.milestones).toEqual([]);
    expect(plan.totalMinutes).toBe(0);
  });

  it('số khái niệm trong lộ trình không vượt trần cấu hình', () => {
    const many = Array.from({ length: 40 }, (_, index) => concept(`cpt_many_${index}`, 'crs_web'));
    const plan = generateRoadmap({
      pathId: 'path_many',
      goal: 'web-internship',
      weeklyMinutes: 900,
      startDate: '2026-03-16',
      weeks: 12,
      concepts: many,
      relations: [],
      mastery: masteryOf({}),
    });
    const uniqueConcepts = new Set(plan.items.map((item) => item.conceptId));
    expect(uniqueConcepts.size).toBeLessThanOrEqual(ROADMAP.maxConcepts);
  });
});
