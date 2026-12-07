import { describe, expect, it } from 'vitest';
import {
  buildCareerMatches,
  computeInterestScores,
  computeMasteryScores,
  confidenceLabel,
  missingSkillsFor,
  topMatch,
} from '@/lib/career';
import type {
  CareerSurveyAnswer,
  CareerSurveyQuestion,
  CareerTrack,
  Concept,
  ConceptMastery,
  MasteryLevel,
} from '@/types';

function track(id: string, name: string, demandLevel: CareerTrack['demandLevel'] = 'high'): CareerTrack {
  return {
    id: id as CareerTrack['id'],
    name,
    description: 'Mô tả hướng nghề',
    icon: 'code',
    colorHex: '#3b82f6',
    coreSkills: [],
    salaryRange: '10 - 20 triệu',
    demandLevel,
    typicalRoles: [],
  };
}

const TRACKS = [
  track('frontend', 'Frontend', 'very-high'),
  track('ai-ml', 'AI / Học máy'),
  track('devops', 'DevOps'),
  track('testing', 'Kiểm thử'),
];

const QUESTIONS: CareerSurveyQuestion[] = [
  {
    id: 'q1',
    question: 'Bạn thích làm gì nhất?',
    type: 'single',
    options: [
      { value: 'ui', label: 'Làm giao diện', weight: { frontend: 3 } },
      { value: 'infra', label: 'Vận hành hệ thống', weight: { devops: 3 } },
    ],
  },
  {
    id: 'q2',
    question: 'Chủ đề nào khiến bạn hứng thú?',
    type: 'single',
    options: [
      { value: 'design', label: 'Thiết kế trải nghiệm', weight: { frontend: 2 } },
      { value: 'model', label: 'Huấn luyện mô hình', weight: { 'ai-ml': 5 } },
    ],
  },
  {
    id: 'q3',
    question: 'Bạn có kiên nhẫn kiểm tra lỗi?',
    type: 'scale',
    options: [{ value: 'patience', label: 'Kiểm thử', weight: { testing: 2 } }],
  },
];

const ANSWERS: CareerSurveyAnswer[] = [
  { questionId: 'q1', values: ['ui'] },
  { questionId: 'q2', values: ['model'] },
  { questionId: 'q3', values: [], scale: 5 },
];

function concept(id: string, name: string): Concept {
  return {
    id,
    slug: id,
    courseId: 'crs_web',
    courseName: 'Lập trình Web',
    courseShortName: 'Web',
    name,
    nameEn: id,
    description: 'Mô tả',
    difficulty: 'medium',
    estimatedMinutes: 60,
    documentIds: [],
    deckIds: [],
    weight: 1,
    tags: [],
  };
}

const CONCEPTS = [
  concept('cpt_web_js', 'JavaScript'),
  concept('cpt_web_react', 'React'),
  concept('cpt_ai_ml', 'Học có giám sát'),
  concept('cpt_os_filesystem', 'Hệ thống tập tin'),
];

const REQUIRED: Record<string, string[]> = {
  frontend: ['cpt_web_js', 'cpt_web_react'],
  'ai-ml': ['cpt_ai_ml'],
  devops: ['cpt_os_filesystem'],
  testing: [],
};

function masteryOf(entries: Record<string, number>): Record<string, ConceptMastery> {
  return Object.fromEntries(
    Object.entries(entries).map(([conceptId, score]) => {
      const level: MasteryLevel = score >= 75 ? 'strong' : score > 0 ? 'learning' : 'not-started';
      return [
        conceptId,
        {
          conceptId,
          level,
          score,
          evidence: { quizAccuracy: 0, quizAttempts: 0, flashcardRetention: 0, flashcardReviews: 0, coverageRatio: 0 },
          weakSignals: [],
          computedAt: '2026-03-14T01:00:00.000Z',
        } satisfies ConceptMastery,
      ];
    }),
  );
}

describe('career — điểm sở thích từ khảo sát', () => {
  it('chuẩn hoá về 0-100 theo hướng cao nhất', () => {
    const interest = computeInterestScores(QUESTIONS, ANSWERS);
    expect(interest['ai-ml']).toBe(100);
    expect(interest.frontend).toBe(60);
    expect(interest.testing).toBe(67); // 2 × (5/3) / 5 × 100
    expect(interest.devops).toBe(0);
  });

  it('không có câu trả lời nào thì mọi hướng bằng 0', () => {
    const interest = computeInterestScores(QUESTIONS, []);
    expect(Object.values(interest).every((value) => value === 0)).toBe(true);
  });

  it('câu hỏi nhiều lựa chọn cộng dồn trọng số', () => {
    const multi: CareerSurveyQuestion[] = [
      {
        id: 'q_multi',
        question: 'Chọn nhiều',
        type: 'multiple',
        options: [
          { value: 'a', label: 'A', weight: { frontend: 1 } },
          { value: 'b', label: 'B', weight: { frontend: 3 } },
          { value: 'c', label: 'C', weight: { devops: 1 } },
        ],
      },
    ];
    const interest = computeInterestScores(multi, [{ questionId: 'q_multi', values: ['a', 'b'] }]);
    expect(interest.frontend).toBe(100);
    expect(interest.devops).toBe(0);
  });
});

describe('career — điểm năng lực', () => {
  it('lấy trung bình mức thành thạo của khái niệm yêu cầu', () => {
    const scores = computeMasteryScores(REQUIRED, masteryOf({ cpt_web_js: 90, cpt_web_react: 60 }));
    expect(scores.frontend).toBe(75);
    expect(scores['ai-ml']).toBe(0);
  });

  it('khái niệm chưa học tính là 0 điểm', () => {
    const scores = computeMasteryScores(REQUIRED, masteryOf({ cpt_web_js: 90 }));
    expect(scores.frontend).toBe(45);
  });

  it('pha nhẹ thời gian học và số bài code đã giải', () => {
    const scores = computeMasteryScores(REQUIRED, masteryOf({ cpt_web_js: 90, cpt_web_react: 60 }), {
      studyMinutes: 600,
      codeSolved: 50,
    });
    expect(scores.frontend).toBe(79); // 75 × 0.85 + 100 × 0.15
    expect(scores.testing).toBe(100);
  });
});

describe('career — chấm điểm và xếp hạng hướng nghề', () => {
  const matches = buildCareerMatches({
    questions: QUESTIONS,
    answers: ANSWERS,
    tracks: TRACKS,
    concepts: CONCEPTS,
    requiredConceptsByTrack: REQUIRED,
    mastery: masteryOf({ cpt_web_js: 90, cpt_web_react: 60 }),
  });

  it('sắp xếp theo điểm phù hợp giảm dần', () => {
    expect(matches.map((match) => match.trackId)[0]).toBe('frontend');
    expect(matches[0]?.fitScore).toBe(68); // 60 × 0.45 + 75 × 0.55
    expect(matches[1]?.trackId).toBe('ai-ml');
    expect(matches[1]?.fitScore).toBe(45); // 100 × 0.45 + 0
  });

  it('luôn kèm lý do và ghi rõ hướng có nhu cầu cao', () => {
    const frontend = matches.find((match) => match.trackId === 'frontend');
    expect(frontend?.reasons.length).toBeGreaterThan(0);
    expect(frontend?.reasons.join(' ')).toContain('Nhu cầu tuyển dụng');
  });

  it('liệt kê kỹ năng còn thiếu kèm mức thiếu hụt', () => {
    const devops = matches.find((match) => match.trackId === 'devops');
    expect(devops?.missingSkills).toEqual([
      { skill: 'Hệ thống tập tin', gapLevel: 'high', conceptIds: ['cpt_os_filesystem'] },
    ]);
    const frontend = matches.find((match) => match.trackId === 'frontend');
    expect(frontend?.missingSkills).toEqual([]);
  });

  it('topMatch và confidenceLabel dùng cho nút tạo lộ trình', () => {
    expect(topMatch(matches)?.trackId).toBe('frontend');
    expect(confidenceLabel(matches)).toBe('high');
    expect(confidenceLabel([])).toBe('low');
  });

  it('khảo sát trống vẫn trả về đủ hướng nghề với điểm 0', () => {
    const empty = buildCareerMatches({
      questions: QUESTIONS,
      answers: [],
      tracks: TRACKS,
      concepts: CONCEPTS,
      requiredConceptsByTrack: REQUIRED,
      mastery: {},
    });
    expect(empty).toHaveLength(TRACKS.length);
    expect(empty.every((match) => match.fitScore === 0)).toBe(true);
  });
});

describe('career — kỹ năng còn thiếu', () => {
  it('bỏ qua khái niệm đã vững và xếp theo mức điểm tăng dần', () => {
    const missing = missingSkillsFor(
      ['cpt_web_js', 'cpt_web_react', 'cpt_ai_ml'],
      CONCEPTS,
      masteryOf({ cpt_web_js: 90, cpt_web_react: 30, cpt_ai_ml: 10 }),
    );
    expect(missing.map((item) => item.conceptIds[0])).toEqual(['cpt_ai_ml', 'cpt_web_react']);
    expect(missing[0]?.gapLevel).toBe('high');
  });
});
