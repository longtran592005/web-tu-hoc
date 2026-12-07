import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/** Envelope chuẩn cho phản hồi thành công từ backend API */
const ApiEnvelopeSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    success: z.literal(true),
    data: dataSchema,
    meta: z
      .object({
        timestamp: z.string().optional(),
        requestId: z.string().optional(),
      })
      .passthrough()
      .optional(),
  });

/** Schema xác thực hình dạng phản hồi thật cho các trang cơ bản */
describe('Zod Schema Shape Validation for Basic Pages Endpoints', () => {
  // 1. Auth: /auth/me
  const AuthUserSchema = z.object({
    id: z.string(),
    code: z.string(),
    fullName: z.string(),
    role: z.enum(['student', 'teacher', 'admin']),
    email: z.string().optional(),
    avatarUrl: z.string().nullable().optional(),
    schoolInfo: z.record(z.unknown()).optional(),
  });
  const AuthMeResponseSchema = ApiEnvelopeSchema(AuthUserSchema);

  // 2. Dashboard: /dashboard/summary
  const DashboardSummarySchema = z.object({
    studyTimeMinutes: z.number().nonnegative(),
    streakDays: z.number().nonnegative(),
    dueCardsCount: z.number().nonnegative(),
    xpPoints: z.number().nonnegative(),
    recentActivities: z.array(z.record(z.unknown())).default([]),
  });
  const DashboardSummaryResponseSchema = ApiEnvelopeSchema(DashboardSummarySchema);

  // 3. Stats: /study/stats (phải có daily là mảng an toàn để không sập .filter())
  const StudyDailyItemSchema = z.object({
    date: z.string(),
    minutes: z.number().nonnegative(),
  });
  const StudyStatsSchema = z.object({
    range: z.string(),
    totalMinutes: z.number().nonnegative(),
    averageMinutesPerDay: z.number().nonnegative(),
    longestSessionMinutes: z.number().nonnegative(),
    focusScore: z.number().nonnegative(),
    achievementPercent: z.number().nonnegative(),
    vsPreviousPeriodPercent: z.number(),
    daily: z.array(StudyDailyItemSchema),
    byCourse: z.array(z.record(z.unknown())).default([]),
    byResourceType: z.array(z.record(z.unknown())).default([]),
  });
  const StudyStatsResponseSchema = ApiEnvelopeSchema(StudyStatsSchema);

  // 4. Study Sessions: /study/sessions
  const StudySessionsSchema = z.object({
    items: z.array(
      z.object({
        id: z.string(),
        startTime: z.string(),
        endTime: z.string().nullable().optional(),
        effectiveMinutes: z.number().nonnegative(),
        content: z.string().optional(),
      }),
    ),
    total: z.number().nonnegative(),
    page: z.number().positive(),
    pageSize: z.number().positive(),
  });
  const StudySessionsResponseSchema = ApiEnvelopeSchema(StudySessionsSchema);

  // 5. Library Documents: /documents
  const DocumentItemSchema = z.object({
    id: z.string(),
    title: z.string(),
    type: z.string(),
    level: z.string().optional(),
    difficulty: z.string().optional(),
    isBookmarked: z.boolean().optional(),
  });
  const DocumentsListSchema = z.object({
    items: z.array(DocumentItemSchema),
    total: z.number().nonnegative(),
  });
  const DocumentsResponseSchema = ApiEnvelopeSchema(DocumentsListSchema);

  // 6. Flashcards: /flashcards/due-summary
  const FlashcardsDueSummarySchema = z.object({
    dueToday: z.number().nonnegative(),
    newAvailable: z.number().nonnegative(),
    overdue: z.number().nonnegative(),
  });
  const FlashcardsDueResponseSchema = ApiEnvelopeSchema(FlashcardsDueSummarySchema);

  // 7. Quiz: /quiz/summary
  const QuizSummarySchema = z.object({
    totalCompleted: z.number().nonnegative(),
    averageScore: z.number().nonnegative(),
    recentQuizzes: z.array(z.record(z.unknown())).default([]),
  });
  const QuizSummaryResponseSchema = ApiEnvelopeSchema(QuizSummarySchema);

  // 8. Advisor: /ai/conversations
  const AiConversationsSchema = z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  );
  const AiConversationsResponseSchema = ApiEnvelopeSchema(AiConversationsSchema);

  // 9. Forum: /forum/questions
  const ForumQuestionsSchema = z.object({
    items: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        author: z.record(z.unknown()).optional(),
        answersCount: z.number().nonnegative().optional(),
      }),
    ),
    total: z.number().nonnegative(),
  });
  const ForumQuestionsResponseSchema = ApiEnvelopeSchema(ForumQuestionsSchema);

  // 10. Notifications: /notifications
  const NotificationsSchema = z.object({
    items: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        isRead: z.boolean(),
        createdAt: z.string(),
      }),
    ),
    unreadCount: z.number().nonnegative(),
  });
  const NotificationsResponseSchema = ApiEnvelopeSchema(NotificationsSchema);

  it('xác thực schema /auth/me đúng chuẩn envelope và dữ liệu người dùng', () => {
    const sample = {
      success: true,
      data: {
        id: 'usr_sv_001',
        code: '21020001',
        fullName: 'Nguyễn Văn An',
        role: 'student',
        email: 'an.nv@vnu.edu.vn',
      },
      meta: { requestId: 'req_123' },
    };
    const parsed = AuthMeResponseSchema.safeParse(sample);
    expect(parsed.success).toBe(true);
  });

  it('xác thực schema /study/stats đảm bảo daily là mảng không undefined (chống lỗi sập .filter)', () => {
    const validStats = {
      success: true,
      data: {
        range: '30d',
        totalMinutes: 120,
        averageMinutesPerDay: 40,
        longestSessionMinutes: 60,
        focusScore: 85,
        achievementPercent: 90,
        vsPreviousPeriodPercent: 15,
        daily: [
          { date: '2026-11-01', minutes: 45 },
          { date: '2026-11-02', minutes: 75 },
        ],
        byCourse: [],
        byResourceType: [],
      },
    };
    expect(StudyStatsResponseSchema.safeParse(validStats).success).toBe(true);

    const missingDailyStats = {
      success: true,
      data: {
        range: '30d',
        totalMinutes: 0,
        averageMinutesPerDay: 0,
        longestSessionMinutes: 0,
        focusScore: 0,
        achievementPercent: 0,
        vsPreviousPeriodPercent: 0,
        // thiếu daily
      },
    };
    expect(StudyStatsResponseSchema.safeParse(missingDailyStats).success).toBe(false);
  });

  it('xác thực schema /dashboard/summary, /documents, /flashcards/due-summary', () => {
    expect(
      DashboardSummaryResponseSchema.safeParse({
        success: true,
        data: {
          studyTimeMinutes: 150,
          streakDays: 5,
          dueCardsCount: 12,
          xpPoints: 340,
          recentActivities: [],
        },
      }).success,
    ).toBe(true);

    expect(
      DocumentsResponseSchema.safeParse({
        success: true,
        data: {
          items: [{ id: 'doc_1', title: 'Tài liệu giải thuật', type: 'pdf' }],
          total: 1,
        },
      }).success,
    ).toBe(true);

    expect(
      FlashcardsDueResponseSchema.safeParse({
        success: true,
        data: { dueToday: 10, newAvailable: 5, overdue: 2 },
      }).success,
    ).toBe(true);
  });

  it('xác thực schema /quiz/summary, /ai/conversations, /forum/questions, /notifications', () => {
    expect(
      QuizSummaryResponseSchema.safeParse({
        success: true,
        data: { totalCompleted: 3, averageScore: 8.5, recentQuizzes: [] },
      }).success,
    ).toBe(true);

    expect(
      AiConversationsResponseSchema.safeParse({
        success: true,
        data: [{ id: 'conv_1', title: 'Hỏi về Dijkstra', createdAt: '2026-11-01', updatedAt: '2026-11-01' }],
      }).success,
    ).toBe(true);

    expect(
      ForumQuestionsResponseSchema.safeParse({
        success: true,
        data: { items: [{ id: 'q_1', title: 'Cách cài đặt môi trường C++?' }], total: 1 },
      }).success,
    ).toBe(true);

    expect(
      NotificationsResponseSchema.safeParse({
        success: true,
        data: { items: [{ id: 'notif_1', title: 'Đến giờ ôn tập', isRead: false, createdAt: '2026-11-01' }], unreadCount: 1 },
      }).success,
    ).toBe(true);
  });

  // 12. AI-1 Schemas: /ai/usage/my, /admin/ai/cost-analytics, /admin/evaluation/run, /surveys/sus/summary
  const AiUsageMySchema = z.object({
    dailyLimit: z.number().int().nonnegative(),
    usedToday: z.number().int().nonnegative(),
    remaining: z.number().int().nonnegative(),
    routeBreakdown: z.record(z.number()),
  });
  const AiUsageMyResponseSchema = ApiEnvelopeSchema(AiUsageMySchema);

  const AiCostAnalyticsSchema = z.object({
    days: z.number().positive(),
    totalRequests: z.number().nonnegative(),
    savings: z.object({
      actual_cost_usd: z.number().nonnegative(),
      hypothetical_cost_usd: z.number().nonnegative(),
      savings_usd: z.number().nonnegative(),
      savings_percent: z.number().min(0).max(1),
    }),
    budget: z.object({
      monthlyLimitUsd: z.number(),
      currentMonthSpendUsd: z.number(),
      percentUsed: z.number(),
      status: z.string(),
      isSimulated: z.boolean(),
      label: z.string(),
    }),
  });
  const AiCostAnalyticsResponseSchema = ApiEnvelopeSchema(AiCostAnalyticsSchema);

  const RagEvaluationRunSchema = z.object({
    runId: z.string(),
    metrics: z.object({
      totalQuestions: z.number().positive(),
      retrievalAccuracy: z.number().min(0).max(100),
      citationAccuracy: z.number().min(0).max(100),
      correctRefusalRate: z.number().min(0).max(100),
      falseRefusalInCorpusRate: z.number().min(0).max(100),
    }),
    baselineComparison: z.object({
      baselineName: z.string(),
      costSavingsUsd: z.number(),
    }),
  });
  const RagEvaluationRunResponseSchema = ApiEnvelopeSchema(RagEvaluationRunSchema);

  const SusSummarySchema = z.object({
    hasRealData: z.boolean(),
    totalResponses: z.number().nonnegative(),
    summary: z.object({
      mean: z.number().optional(),
      grade: z.string().optional(),
    }).nullable().optional(),
  });
  const SusSummaryResponseSchema = ApiEnvelopeSchema(SusSummarySchema);

  // 13. ADAPT Module 1: Knowledge Graph
  const KnowledgeGraphNodeSchema = z.object({
    id: z.string(),
    code: z.string(),
    name: z.string(),
    status: z.enum(['not_started', 'in_progress', 'mastered', 'weak', 'pending_verification']),
    verificationLabel: z.string().optional(),
    masteryScore: z.number().min(0).max(100).optional(),
    isTarget: z.boolean().optional(),
    isPrerequisite: z.boolean().optional(),
  });

  const KnowledgeGraphEdgeSchema = z.object({
    source: z.string(),
    target: z.string(),
    type: z.string().optional(),
  });

  const KnowledgeGraphSchema = z.object({
    courseCode: z.string().optional(),
    nodes: z.array(KnowledgeGraphNodeSchema),
    edges: z.array(KnowledgeGraphEdgeSchema),
  });
  const KnowledgeGraphResponseSchema = ApiEnvelopeSchema(KnowledgeGraphSchema);

  // 14. ADAPT Module 2: Placement
  const PlacementQuestionSchema = z.object({
    id: z.string(),
    prompt: z.string(),
    conceptCode: z.string(),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    options: z.array(z.string()).min(2),
  });

  const PlacementTestSchema = z.object({
    id: z.string(),
    title: z.string(),
    courseCode: z.string(),
    totalQuestions: z.number().nonnegative(),
    estimatedMinutes: z.number().nonnegative(),
  });
  const PlacementTestsResponseSchema = ApiEnvelopeSchema(z.array(PlacementTestSchema));

  const PlacementSubmissionResultSchema = z.object({
    sessionId: z.string(),
    score: z.number().min(0).max(100),
    level: z.string(),
    conceptMastery: z.record(z.enum(['not_started', 'in_progress', 'mastered', 'weak'])),
    weakConcepts: z.array(z.string()),
    recommendedMilestoneId: z.string().optional(),
  });
  const PlacementSubmissionResponseSchema = ApiEnvelopeSchema(PlacementSubmissionResultSchema);

  // 15. ADAPT Module 3: Roadmap
  const RoadmapItemSchema = z.object({
    conceptCode: z.string(),
    title: z.string(),
    status: z.enum(['not_started', 'in_progress', 'completed', 'weak']),
    estimatedHours: z.number().nonnegative(),
    prerequisites: z.array(z.string()).default([]),
  });

  const RoadmapMilestoneSchema = z.object({
    id: z.string(),
    order: z.number().int().nonnegative(),
    title: z.string(),
    items: z.array(RoadmapItemSchema),
    targetWeeklyHours: z.number().positive(),
  });

  const RoadmapSchema = z.object({
    id: z.string(),
    courseCode: z.string(),
    goal: z.string(),
    weeklyHours: z.number().positive(),
    milestones: z.array(RoadmapMilestoneSchema),
  });
  const RoadmapResponseSchema = ApiEnvelopeSchema(RoadmapSchema);
  const EmptyRoadmapResponseSchema = ApiEnvelopeSchema(z.array(RoadmapSchema));

  // 16. ADAPT Module 4: Career
  const CareerTrackSchema = z.object({
    id: z.string(),
    code: z.string(),
    title: z.string(),
    description: z.string(),
    requiredSkills: z.array(z.string()),
  });
  const CareerTracksResponseSchema = ApiEnvelopeSchema(z.array(CareerTrackSchema));

  const CareerSurveyQuestionSchema = z.object({
    id: z.string(),
    category: z.string(),
    question: z.string(),
    options: z.array(
      z.object({
        value: z.string(),
        label: z.string(),
        scoreWeights: z.record(z.number()),
      }),
    ),
  });
  const CareerSurveyResponseSchema = ApiEnvelopeSchema(z.array(CareerSurveyQuestionSchema));

  const CareerMatchResultSchema = z.object({
    trackId: z.string(),
    trackCode: z.string(),
    matchPercentage: z.number().min(0).max(100),
    rationale: z.string(),
    missingSkills: z.array(z.string()),
    recommendedCourses: z.array(z.string()),
  });
  const CareerMatchesResponseSchema = ApiEnvelopeSchema(z.array(CareerMatchResultSchema));

  // 17. AI Module: Source labels, LLM_NOT_CONFIGURED, Quota Chips
  const AiSourceLabelSchema = z.object({
    origin: z.enum(['faq', 'cache', 'forum', 'document-retrieval', 'model']),
    sourceDisplayName: z.string(),
    isCached: z.boolean(),
  });

  const AiServiceErrorEnvelopeSchema = z.object({
    success: z.literal(false),
    error: z.object({
      code: z.literal('LLM_NOT_CONFIGURED'),
      message: z.string(),
      details: z.record(z.unknown()).optional(),
    }),
    meta: z
      .object({
        requestId: z.string().optional(),
      })
      .passthrough()
      .optional(),
  });

  const AiQuotaChipSchema = z.object({
    dailyLimit: z.number().int().nonnegative(),
    usedToday: z.number().int().nonnegative(),
    remainingTokens: z.number().int().nonnegative(),
    remainingRequests: z.number().int().nonnegative(),
    resetTime: z.string().optional(),
  });
  const AiQuotaChipResponseSchema = ApiEnvelopeSchema(AiQuotaChipSchema);

  it('xác thực schema AI-1: /ai/usage/my, /admin/ai/cost-analytics, /admin/evaluation/run, /surveys/sus/summary', () => {
    expect(
      AiUsageMyResponseSchema.safeParse({
        success: true,
        data: { dailyLimit: 20, usedToday: 4, remaining: 16, routeBreakdown: { faq: 2, retrieval: 2 } },
      }).success,
    ).toBe(true);

    expect(
      AiCostAnalyticsResponseSchema.safeParse({
        success: true,
        data: {
          days: 30,
          totalRequests: 100,
          savings: {
            actual_cost_usd: 0.213,
            hypothetical_cost_usd: 0.900,
            savings_usd: 0.687,
            savings_percent: 0.7633,
          },
          budget: {
            monthlyLimitUsd: 20.0,
            currentMonthSpendUsd: 1.95,
            percentUsed: 9.75,
            status: 'ok',
            isSimulated: true,
            label: 'dữ liệu mô phỏng',
          },
        },
      }).success,
    ).toBe(true);

    expect(
      RagEvaluationRunResponseSchema.safeParse({
        success: true,
        data: {
          runId: 'run_123',
          metrics: {
            totalQuestions: 82,
            retrievalAccuracy: 92.5,
            citationAccuracy: 94.0,
            correctRefusalRate: 95.0,
            falseRefusalInCorpusRate: 2.0,
          },
          baselineComparison: {
            baselineName: 'Luôn model mạnh',
            costSavingsUsd: 0.68,
          },
        },
      }).success,
    ).toBe(true);

    expect(
      SusSummaryResponseSchema.safeParse({
        success: true,
        data: {
          hasRealData: false,
          totalResponses: 0,
          summary: null,
        },
      }).success,
    ).toBe(true);
  });

  // 18. ADAPT Tests: 4 module ADAPT & AI module (nhãn nguồn, LLM_NOT_CONFIGURED, chip quota)
  it('xác thực schema ADAPT Module 1: Knowledge Graph (phản hồi thật, empty state, trạng thái chờ xác nhận của cpt_ai_llm)', () => {
    // 1. Phản hồi đồ thị thật
    const realGraph = {
      success: true,
      data: {
        courseCode: 'crs_c',
        nodes: [
          { id: 'cpt_c_01', code: 'cpt_c_01', name: 'Biến và Kiểu dữ liệu', status: 'mastered', masteryScore: 90 },
          { id: 'cpt_c_02', code: 'cpt_c_02', name: 'Con trỏ cơ bản', status: 'weak', masteryScore: 35 },
        ],
        edges: [{ source: 'cpt_c_01', target: 'cpt_c_02', type: 'prerequisite' }],
      },
    };
    expect(KnowledgeGraphResponseSchema.safeParse(realGraph).success).toBe(true);

    // 2. Empty state
    const emptyGraph = {
      success: true,
      data: {
        nodes: [],
        edges: [],
      },
    };
    expect(KnowledgeGraphResponseSchema.safeParse(emptyGraph).success).toBe(true);

    // 3. Node cpt_ai_llm trạng thái chờ xác nhận
    const pendingNodeGraph = {
      success: true,
      data: {
        courseCode: 'crs_ai',
        nodes: [
          {
            id: 'cpt_ai_llm',
            code: 'cpt_ai_llm',
            name: 'Mô hình ngôn ngữ lớn (LLM)',
            status: 'pending_verification',
            verificationLabel: 'chờ xác nhận',
          },
        ],
        edges: [],
      },
    };
    const parsed = KnowledgeGraphResponseSchema.safeParse(pendingNodeGraph);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.data.nodes[0].status).toBe('pending_verification');
      expect(parsed.data.data.nodes[0].verificationLabel).toBe('chờ xác nhận');
    }
  });

  it('xác thực schema ADAPT Module 2: Placement (danh sách test, empty state, kết quả nộp bài)', () => {
    // 1. Danh sách bài test
    const testsList = {
      success: true,
      data: [
        {
          id: 'test_c_01',
          title: 'Đánh giá đầu vào Lập trình C',
          courseCode: 'crs_c',
          totalQuestions: 15,
          estimatedMinutes: 20,
        },
      ],
    };
    expect(PlacementTestsResponseSchema.safeParse(testsList).success).toBe(true);

    // 2. Empty state
    const emptyTests = {
      success: true,
      data: [],
    };
    expect(PlacementTestsResponseSchema.safeParse(emptyTests).success).toBe(true);

    // 3. Kết quả nộp bài với điểm và khái niệm yếu
    const submissionResult = {
      success: true,
      data: {
        sessionId: 'sess_123',
        score: 65,
        level: 'intermediate',
        conceptMastery: {
          cpt_c_01: 'mastered',
          cpt_c_02: 'weak',
        },
        weakConcepts: ['cpt_c_02'],
        recommendedMilestoneId: 'ms_pointer',
      },
    };
    expect(PlacementSubmissionResponseSchema.safeParse(submissionResult).success).toBe(true);
  });

  it('xác thực schema ADAPT Module 3: Roadmap (lộ trình cá nhân hoá, mốc học tập, empty state)', () => {
    // 1. Lộ trình thật với các mốc và mục tiêu giờ học
    const roadmap = {
      success: true,
      data: {
        id: 'rdm_01',
        courseCode: 'crs_c',
        goal: 'Nắm vững kỹ thuật lập trình C và bộ nhớ',
        weeklyHours: 8,
        milestones: [
          {
            id: 'ms_01',
            order: 1,
            title: 'Mốc 1: Nền tảng cú pháp và biến',
            targetWeeklyHours: 8,
            items: [
              {
                conceptCode: 'cpt_c_01',
                title: 'Biến và kiểu dữ liệu',
                status: 'completed',
                estimatedHours: 4,
                prerequisites: [],
              },
              {
                conceptCode: 'cpt_c_02',
                title: 'Con trỏ và cấp phát bộ nhớ',
                status: 'weak',
                estimatedHours: 4,
                prerequisites: ['cpt_c_01'],
              },
            ],
          },
        ],
      },
    };
    expect(RoadmapResponseSchema.safeParse(roadmap).success).toBe(true);

    // 2. Empty state
    const emptyRoadmap = {
      success: true,
      data: [],
    };
    expect(EmptyRoadmapResponseSchema.safeParse(emptyRoadmap).success).toBe(true);
  });

  it('xác thực schema ADAPT Module 4: Career (9 hướng nghề nghiệp, khảo sát, gợi ý phù hợp, empty state)', () => {
    // 1. 9 hướng nghề nghiệp
    const careerTracks = {
      success: true,
      data: [
        { id: 'trk_01', code: 'se', title: 'Kỹ sư phần mềm (Software Engineer)', description: 'Phát triển hệ thống phần mềm', requiredSkills: ['C++', 'Java', 'OOP', 'Data Structures'] },
        { id: 'trk_02', code: 'ai', title: 'Kỹ sư AI/Machine Learning', description: 'Nghiên cứu mô hình và thị giác máy tính', requiredSkills: ['Python', 'Math', 'PyTorch'] },
        { id: 'trk_03', code: 'data', title: 'Kỹ sư Dữ liệu (Data Engineer)', description: 'Thiết kế pipeline dữ liệu lớn', requiredSkills: ['SQL', 'Spark', 'Kafka'] },
        { id: 'trk_04', code: 'devops', title: 'Kỹ sư DevOps / Cloud', description: 'CI/CD, Kubernetes, tự động hóa hạ tầng', requiredSkills: ['Linux', 'Docker', 'K8s'] },
        { id: 'trk_05', code: 'cyber', title: 'Chuyên gia An toàn thông tin', description: 'Bảo mật mạng và kiểm thử thâm nhập', requiredSkills: ['Network', 'Cryptography'] },
        { id: 'trk_06', code: 'mobile', title: 'Lập trình viên Mobile', description: 'Phát triển ứng dụng Android/iOS', requiredSkills: ['Kotlin', 'Flutter', 'Swift'] },
        { id: 'trk_07', code: 'frontend', title: 'Lập trình viên Frontend', description: 'Giao diện web hiện đại', requiredSkills: ['TypeScript', 'React', 'CSS'] },
        { id: 'trk_08', code: 'backend', title: 'Lập trình viên Backend', description: 'Xử lý logic, API và cơ sở dữ liệu', requiredSkills: ['Go', 'NodeJS', 'PostgreSQL'] },
        { id: 'trk_09', code: 'embedded', title: 'Kỹ sư Hệ thống nhúng & IoT', description: 'Lập trình vi điều khiển và phần cứng', requiredSkills: ['C', 'RTOS', 'Electronics'] },
      ],
    };
    const tracksParsed = CareerTracksResponseSchema.safeParse(careerTracks);
    expect(tracksParsed.success).toBe(true);
    if (tracksParsed.success) {
      expect(tracksParsed.data.data.length).toBe(9);
    }

    // 2. Khảo sát định hướng
    const careerSurvey = {
      success: true,
      data: [
        {
          id: 'q_01',
          category: 'interest',
          question: 'Bạn thích làm việc với phần cứng, mô hình hay giao diện người dùng?',
          options: [
            { value: 'ai_model', label: 'Huấn luyện mô hình trí tuệ nhân tạo', scoreWeights: { ai: 10, data: 5 } },
            { value: 'ui_ux', label: 'Thiết kế giao diện và trải nghiệm tương tác', scoreWeights: { frontend: 10, mobile: 7 } },
          ],
        },
      ],
    };
    expect(CareerSurveyResponseSchema.safeParse(careerSurvey).success).toBe(true);

    // 3. Kết quả gợi ý nghề nghiệp với lý do và kỹ năng còn thiếu
    const careerMatches = {
      success: true,
      data: [
        {
          trackId: 'trk_01',
          trackCode: 'se',
          matchPercentage: 88,
          rationale: 'Điểm mạnh về giải thuật và cấu trúc dữ liệu phù hợp với kỹ sư phần mềm.',
          missingSkills: ['Thiết kế kiến trúc phân tán', 'Docker CI/CD'],
          recommendedCourses: ['crs_c', 'crs_dsa'],
        },
      ],
    };
    expect(CareerMatchesResponseSchema.safeParse(careerMatches).success).toBe(true);

    // 4. Empty state
    const emptyMatches = {
      success: true,
      data: [],
    };
    expect(CareerMatchesResponseSchema.safeParse(emptyMatches).success).toBe(true);
  });

  it('xác thực schema AI Module: nhãn nguồn (origin), lỗi LLM_NOT_CONFIGURED (503), chip quota', () => {
    // 1. Nhãn nguồn hỗ trợ các nguồn trong router
    const sources = [
      { origin: 'faq' as const, sourceDisplayName: 'Câu hỏi thường gặp', isCached: true },
      { origin: 'cache' as const, sourceDisplayName: 'Bộ nhớ đệm chung', isCached: true },
      { origin: 'forum' as const, sourceDisplayName: 'Diễn đàn môn học', isCached: false },
      { origin: 'document-retrieval' as const, sourceDisplayName: 'Tài liệu giáo trình', isCached: false },
      { origin: 'model' as const, sourceDisplayName: 'Mô hình trợ lý AI', isCached: false },
    ];
    for (const src of sources) {
      expect(AiSourceLabelSchema.safeParse(src).success).toBe(true);
    }

    // 2. Lỗi LLM_NOT_CONFIGURED theo envelope chuẩn khi hệ thống không có khóa AI
    const missingKeyError = {
      success: false,
      error: {
        code: 'LLM_NOT_CONFIGURED',
        message: 'Tính năng AI hiện chưa được cấu hình khóa API. Vui lòng liên hệ quản trị viên.',
        details: { provider: 'mock_or_none' },
      },
      meta: { requestId: 'req_llm_503' },
    };
    expect(AiServiceErrorEnvelopeSchema.safeParse(missingKeyError).success).toBe(true);

    // 3. Chip quota hiển thị hạn mức còn lại
    const quotaChip = {
      success: true,
      data: {
        dailyLimit: 30,
        usedToday: 8,
        remainingTokens: 25000,
        remainingRequests: 22,
        resetTime: '2026-11-22T00:00:00Z',
      },
    };
    expect(AiQuotaChipResponseSchema.safeParse(quotaChip).success).toBe(true);
  });

  describe('Zod Schema Shape Validation for Phase A Endpoints (Tools, Community, Gamification)', () => {
    // A1. Notes
    const NoteItemSchema = z.object({
      id: z.string(),
      userId: z.string().optional(),
      title: z.string(),
      content: z.string(),
      tags: z.array(z.string()).default([]),
      isPinned: z.boolean().default(false),
      color: z.string().nullable().optional(),
      documentId: z.string().nullable().optional(),
      conceptId: z.string().nullable().optional(),
      timelineEventId: z.string().nullable().optional(),
      wordCount: z.number().nonnegative(),
      createdAt: z.string(),
      updatedAt: z.string(),
      isSample: z.boolean().optional(),
    });
    const NotesResponseSchema = ApiEnvelopeSchema(
      z.object({
        items: z.array(NoteItemSchema),
        total: z.number().nonnegative(),
        page: z.number().positive().optional(),
        pageSize: z.number().positive().optional(),
      }),
    );

    // A2. Calendar
    const CalendarEventItemSchema = z.object({
      id: z.string(),
      title: z.string(),
      description: z.string().nullable().optional(),
      startTime: z.string(),
      endTime: z.string(),
      isAllDay: z.boolean().default(false),
      location: z.string().nullable().optional(),
      color: z.string().nullable().optional(),
      eventType: z.string().default('personal'),
      isSystem: z.boolean().default(false),
      isSample: z.boolean().optional(),
    });
    const CalendarEventsResponseSchema = ApiEnvelopeSchema(z.array(CalendarEventItemSchema));
    const DeadlinesResponseSchema = ApiEnvelopeSchema(
      z.object({
        deadlines: z.array(
          z.object({
            id: z.string(),
            title: z.string(),
            dueDate: z.string(),
            source: z.string(),
            sourceId: z.string().nullable().optional(),
            courseName: z.string().optional(),
          }),
        ),
        total: z.number().nonnegative(),
      }),
    );

    // A3. Study Groups
    const StudyGroupItemSchema = z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable().optional(),
      creatorId: z.string(),
      joinType: z.enum(['public', 'invite', 'approval']),
      memberCount: z.number().nonnegative(),
      maxMembers: z.number().positive(),
      subject: z.string().nullable().optional(),
      createdAt: z.string(),
      isMember: z.boolean().optional(),
      role: z.enum(['leader', 'member']).optional(),
    });
    const StudyGroupsResponseSchema = ApiEnvelopeSchema(
      z.object({
        items: z.array(StudyGroupItemSchema),
        total: z.number().nonnegative(),
      }),
    );
    const BuddyMatchResponseSchema = ApiEnvelopeSchema(
      z.object({
        matches: z.array(
          z.object({
            userId: z.string(),
            studentCode: z.string(),
            fullName: z.string(),
            matchScore: z.number().min(0).max(100),
            sharedSubjects: z.array(z.string()),
          }),
        ),
      }),
    );

    // A4. Pomodoro
    const PomodoroSettingsSchema = z.object({
      workDuration: z.number().positive(),
      shortBreakDuration: z.number().positive(),
      longBreakDuration: z.number().positive(),
      sessionsBeforeLongBreak: z.number().positive(),
      autoStartBreaks: z.boolean(),
      autoStartPomodoros: z.boolean(),
      soundEnabled: z.boolean(),
    });
    const PomodoroSummarySchema = z.object({
      todaySessions: z.number().nonnegative(),
      todayMinutes: z.number().nonnegative(),
      weekSessions: z.number().nonnegative(),
      weekMinutes: z.number().nonnegative(),
      totalSessions: z.number().nonnegative(),
      totalMinutes: z.number().nonnegative(),
    });
    const PomodoroSettingsResponseSchema = ApiEnvelopeSchema(PomodoroSettingsSchema);
    const PomodoroSummaryResponseSchema = ApiEnvelopeSchema(PomodoroSummarySchema);

    // A5. Unified Search
    const SearchResultItemSchema = z.object({
      id: z.string(),
      type: z.enum(['course', 'document', 'concept', 'quiz', 'forum', 'note']),
      title: z.string(),
      snippet: z.string().optional(),
      score: z.number(),
      url: z.string().optional(),
    });
    const UnifiedSearchResponseSchema = ApiEnvelopeSchema(
      z.object({
        query: z.string(),
        results: z.array(SearchResultItemSchema),
        totalMatches: z.number().nonnegative(),
      }),
    );

    // A6. Community Contributions
    const ContributionItemSchema = z.object({
      id: z.string(),
      userId: z.string(),
      title: z.string(),
      resourceType: z.string(),
      status: z.enum(['pending', 'approved', 'rejected', 'revision']),
      description: z.string().nullable().optional(),
      fileUrl: z.string().nullable().optional(),
      reviewerFeedback: z.string().nullable().optional(),
      averageRating: z.number().min(0).max(5),
      ratingsCount: z.number().nonnegative(),
      createdAt: z.string(),
      isSample: z.boolean().optional(),
    });
    const ContributionsResponseSchema = ApiEnvelopeSchema(
      z.object({
        items: z.array(ContributionItemSchema),
        total: z.number().nonnegative(),
      }),
    );

    // A7. Gamification Full Suite
    const RewardsSummarySchema = z.object({
      totalXp: z.number().nonnegative(),
      currentLevel: z.number().positive(),
      streakDays: z.number().nonnegative(),
      badgesCount: z.number().nonnegative(),
    });
    const UserProgressSchema = z.object({
      currentXp: z.number().nonnegative(),
      level: z.number().positive(),
      nextLevelXp: z.number().positive(),
      progressPercent: z.number().min(0).max(100),
    });
    const StreakInfoSchema = z.object({
      streakDays: z.number().nonnegative(),
      longestStreak: z.number().nonnegative(),
      lastActiveDate: z.string().nullable().optional(),
      freezeCount: z.number().nonnegative(),
    });
    const QuestBoardSchema = z.object({
      quests: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          rewardXp: z.number().positive(),
          currentProgress: z.number().nonnegative(),
          targetProgress: z.number().positive(),
          isCompleted: z.boolean(),
          isClaimed: z.boolean(),
        }),
      ),
    });
    const ActivityHeatmapSchema = z.object({
      heatmap: z.array(
        z.object({
          date: z.string(),
          count: z.number().nonnegative(),
          level: z.number().min(0).max(4),
        }),
      ),
    });

    it('xác thực schema Notes (CRUD, tags, word count, markdown)', () => {
      const payload = {
        success: true,
        data: {
          items: [
            {
              id: 'note_01',
              title: 'Ghi chú ôn thi DSA',
              content: '# Danh sách liên kết\nCần chú ý con trỏ null.',
              tags: ['dsa', 'exam'],
              isPinned: true,
              wordCount: 10,
              createdAt: '2026-11-22T08:00:00Z',
              updatedAt: '2026-11-22T08:30:00Z',
            },
          ],
          total: 1,
        },
      };
      expect(NotesResponseSchema.safeParse(payload).success).toBe(true);
    });

    it('xác thực schema Calendar (sự kiện cá nhân và deadline rollup)', () => {
      const eventsPayload = {
        success: true,
        data: [
          {
            id: 'cal_01',
            title: 'Học nhóm OOP',
            startTime: '2026-11-23T14:00:00Z',
            endTime: '2026-11-23T16:00:00Z',
            isAllDay: false,
            eventType: 'personal',
            isSystem: false,
          },
        ],
      };
      expect(CalendarEventsResponseSchema.safeParse(eventsPayload).success).toBe(true);

      const deadlinesPayload = {
        success: true,
        data: {
          deadlines: [
            {
              id: 'dl_01',
              title: 'Hạn nộp bài tập lớn',
              dueDate: '2026-11-25T23:59:00Z',
              source: 'course_assignment',
            },
          ],
          total: 1,
        },
      };
      expect(DeadlinesResponseSchema.safeParse(deadlinesPayload).success).toBe(true);
    });

    it('xác thực schema Study Groups và Buddy Matching', () => {
      const groupsPayload = {
        success: true,
        data: {
          items: [
            {
              id: 'grp_01',
              name: 'Nhóm Lập Trình Python Căn Bản',
              creatorId: 'usr_01',
              joinType: 'public',
              memberCount: 4,
              maxMembers: 10,
              createdAt: '2026-11-20T00:00:00Z',
            },
          ],
          total: 1,
        },
      };
      expect(StudyGroupsResponseSchema.safeParse(groupsPayload).success).toBe(true);

      const buddyPayload = {
        success: true,
        data: {
          matches: [
            {
              userId: 'usr_sv2',
              studentCode: 'SV2300274',
              fullName: 'Trần Thị B',
              matchScore: 85,
              sharedSubjects: ['CS101', 'CS102'],
            },
          ],
        },
      };
      expect(BuddyMatchResponseSchema.safeParse(buddyPayload).success).toBe(true);
    });

    it('xác thực schema Pomodoro (settings & summary stats)', () => {
      const settingsPayload = {
        success: true,
        data: {
          workDuration: 25,
          shortBreakDuration: 5,
          longBreakDuration: 15,
          sessionsBeforeLongBreak: 4,
          autoStartBreaks: false,
          autoStartPomodoros: false,
          soundEnabled: true,
        },
      };
      expect(PomodoroSettingsResponseSchema.safeParse(settingsPayload).success).toBe(true);

      const summaryPayload = {
        success: true,
        data: {
          todaySessions: 4,
          todayMinutes: 100,
          weekSessions: 16,
          weekMinutes: 400,
          totalSessions: 45,
          totalMinutes: 1125,
        },
      };
      expect(PomodoroSummaryResponseSchema.safeParse(summaryPayload).success).toBe(true);
    });

    it('xác thực schema Unified Search & Contributions & Gamification', () => {
      const searchPayload = {
        success: true,
        data: {
          query: 'thuật toán',
          results: [
            {
              id: 'doc_dsa_01',
              type: 'document',
              title: 'Giáo trình Cấu trúc dữ liệu và Giải thuật',
              snippet: 'Tìm kiếm nhị phân và độ phức tạp...',
              score: 95,
            },
          ],
          totalMatches: 1,
        },
      };
      expect(UnifiedSearchResponseSchema.safeParse(searchPayload).success).toBe(true);

      const contribPayload = {
        success: true,
        data: {
          items: [
            {
              id: 'cb_01',
              userId: 'usr_sv1',
              title: 'Slide tóm tắt Giải thuật Đồ thị',
              resourceType: 'slide',
              status: 'approved',
              averageRating: 4.8,
              ratingsCount: 5,
              createdAt: '2026-11-21T10:00:00Z',
            },
          ],
          total: 1,
        },
      };
      expect(ContributionsResponseSchema.safeParse(contribPayload).success).toBe(true);

      expect(
        ApiEnvelopeSchema(RewardsSummarySchema).safeParse({
          success: true,
          data: { totalXp: 1200, currentLevel: 5, streakDays: 7, badgesCount: 3 },
        }).success,
      ).toBe(true);

      expect(
        ApiEnvelopeSchema(UserProgressSchema).safeParse({
          success: true,
          data: { currentXp: 200, level: 5, nextLevelXp: 500, progressPercent: 40 },
        }).success,
      ).toBe(true);

      expect(
        ApiEnvelopeSchema(StreakInfoSchema).safeParse({
          success: true,
          data: { streakDays: 7, longestStreak: 14, freezeCount: 1 },
        }).success,
      ).toBe(true);

      expect(
        ApiEnvelopeSchema(QuestBoardSchema).safeParse({
          success: true,
          data: {
            quests: [
              {
                id: 'q_daily_1',
                title: 'Hoàn thành 1 bài tập trắc nghiệm',
                rewardXp: 20,
                currentProgress: 1,
                targetProgress: 1,
                isCompleted: true,
                isClaimed: false,
              },
            ],
          },
        }).success,
      ).toBe(true);

      expect(
        ApiEnvelopeSchema(ActivityHeatmapSchema).safeParse({
          success: true,
          data: {
            heatmap: [{ date: '2026-11-22', count: 5, level: 3 }],
          },
        }).success,
      ).toBe(true);
    });
  });

  // ==========================================
  // 17. BIG-B: Code Practice & Essay Assignments
  // ==========================================
  describe('BIG-B: Code Practice & Essay Assignments Schemas', () => {
    // Code Problem Item
    const CodeProblemItemSchema = z.object({
      id: z.string(),
      title: z.string(),
      slug: z.string(),
      difficulty: z.enum(['easy', 'medium', 'hard']),
      language: z.string(),
      supportedLanguages: z.array(z.string()).default([]),
      tags: z.array(z.string()).default([]),
      submissionCount: z.number().nonnegative(),
      acceptedCount: z.number().nonnegative(),
      acceptanceRate: z.number().nonnegative().optional(),
    });

    // Student Problem Detail (NO solutionCode, NO hidden test cases)
    const StudentProblemDetailSchema = CodeProblemItemSchema.extend({
      description: z.string(),
      starterCode: z.record(z.string()),
      hints: z.array(z.object({
        level: z.number(),
        title: z.string().optional(),
        content: z.string().optional(),
      })).default([]),
      sampleTestCases: z.array(z.object({
        inputData: z.string(),
        expectedOutput: z.string(),
      })).default([]),
      solutionCode: z.undefined().optional(),
    });

    // Judge Test Result
    const TestCaseResultSchema = z.object({
      testCaseId: z.string().optional(),
      status: z.enum(['passed', 'failed', 'timeout', 'error']),
      input: z.string().optional(),
      expected: z.string().optional(),
      actual: z.string().optional(),
      isHidden: z.boolean().default(false),
      executionTimeMs: z.number().nonnegative(),
    });

    const CodeExecutionResultSchema = z.object({
      status: z.enum(['accepted', 'wrong_answer', 'time_limit_exceeded', 'runtime_error', 'compile_error', 'completed']),
      passedCount: z.number().nonnegative(),
      totalCount: z.number().nonnegative(),
      executionTimeMs: z.number().nonnegative(),
      memoryKb: z.number().nonnegative(),
      score: z.number().nonnegative(),
      results: z.array(TestCaseResultSchema).default([]),
      errorMessage: z.string().nullable().optional(),
    });

    const CodeSubmissionSchema = z.object({
      id: z.string(),
      problemId: z.string(),
      userId: z.string(),
      language: z.string(),
      code: z.string(),
      status: z.string(),
      score: z.number().nonnegative(),
      passedTestCases: z.number().nonnegative(),
      totalTestCases: z.number().nonnegative(),
      createdAt: z.string(),
    });

    const CodeSummarySchema = z.object({
      totalSolved: z.number().nonnegative(),
      totalAttempted: z.number().nonnegative(),
      acceptanceRate: z.number().nonnegative(),
      easyCount: z.number().nonnegative().optional(),
      mediumCount: z.number().nonnegative().optional(),
      hardCount: z.number().nonnegative().optional(),
    });

    // Essay Rubric Criterion
    const RubricCriterionSchema = z.object({
      id: z.string().optional(),
      name: z.string(),
      description: z.string().optional(),
      weight: z.number().positive(),
      maxPoints: z.number().positive(),
    });

    const EssayAssignmentSchema = z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      courseId: z.string(),
      dueDate: z.string(),
      wordLimitMin: z.number().nonnegative(),
      wordLimitMax: z.number().positive(),
      rubric: z.array(RubricCriterionSchema),
      maxScore: z.number().positive(),
      maxSubmissions: z.number().positive(),
      allowAiFeedback: z.boolean(),
    });

    const EssayPrecheckResultSchema = z.object({
      wordCount: z.number().nonnegative(),
      charCount: z.number().nonnegative().optional(),
      meetsMinWord: z.boolean(),
      meetsMaxWord: z.boolean(),
      warnings: z.array(z.string()).default([]),
      suggestions: z.array(z.string()).default([]),
    });

    const EssaySubmissionDetailSchema = z.object({
      id: z.string(),
      assignmentId: z.string(),
      studentId: z.string(),
      submissionNumber: z.number().positive(),
      content: z.string(),
      wordCount: z.number().nonnegative(),
      status: z.enum(['submitted', 'grading', 'graded', 'reopened']),
      totalScore: z.number().nullable().optional(),
      teacherFeedback: z.string().nullable().optional(),
      rubricScores: z.array(z.record(z.unknown())).nullable().optional(),
      submittedAt: z.string(),
    });

    const EssayAnalyticsSchema = z.object({
      totalSubmissions: z.number().nonnegative(),
      gradedCount: z.number().nonnegative(),
      averageScore: z.number().nonnegative(),
      minScore: z.number().nonnegative().optional(),
      maxScore: z.number().nonnegative().optional(),
      gradeDistribution: z.record(z.number()).optional(),
    });

    it('Xác thực hình dạng payload bài tập lập trình (Code problems, judge, submissions)', () => {
      const problemsPayload = {
        success: true,
        data: [
          {
            id: 'prob_01',
            title: 'Tính tổng mảng',
            slug: 'sum-array',
            difficulty: 'easy',
            language: 'python',
            supportedLanguages: ['python', 'javascript'],
            tags: ['array', 'math'],
            submissionCount: 15,
            acceptedCount: 12,
            acceptanceRate: 80.0,
          },
        ],
      };
      expect(ApiEnvelopeSchema(z.array(CodeProblemItemSchema)).safeParse(problemsPayload).success).toBe(true);

      const studentDetailPayload = {
        success: true,
        data: {
          id: 'prob_01',
          title: 'Tính tổng mảng',
          slug: 'sum-array',
          difficulty: 'easy',
          language: 'python',
          supportedLanguages: ['python'],
          tags: ['array'],
          submissionCount: 10,
          acceptedCount: 8,
          description: 'Cho mảng n số nguyên, tính tổng.',
          starterCode: { python: 'def solve(arr):\n    return sum(arr)' },
          hints: [{ level: 1, title: 'Gợi ý 1', content: 'Dùng vòng lặp for' }],
          sampleTestCases: [{ inputData: '[1, 2, 3]', expectedOutput: '6' }],
        },
      };
      expect(ApiEnvelopeSchema(StudentProblemDetailSchema).safeParse(studentDetailPayload).success).toBe(true);

      const judgePayload = {
        success: true,
        data: {
          status: 'accepted',
          passedCount: 3,
          totalCount: 3,
          executionTimeMs: 45,
          memoryKb: 12048,
          score: 100,
          results: [
            {
              status: 'passed',
              input: '[1, 2]',
              expected: '3',
              actual: '3',
              isHidden: false,
              executionTimeMs: 15,
            },
            {
              status: 'passed',
              isHidden: true,
              executionTimeMs: 30,
            },
          ],
        },
      };
      expect(ApiEnvelopeSchema(CodeExecutionResultSchema).safeParse(judgePayload).success).toBe(true);

      const submissionPayload = {
        success: true,
        data: {
          id: 'sub_001',
          problemId: 'prob_01',
          userId: 'usr_sv1',
          language: 'python',
          code: 'print(sum(eval(input())))',
          status: 'accepted',
          score: 100,
          passedTestCases: 5,
          totalTestCases: 5,
          createdAt: '2026-11-22T12:00:00Z',
        },
      };
      expect(ApiEnvelopeSchema(CodeSubmissionSchema).safeParse(submissionPayload).success).toBe(true);

      const summaryPayload = {
        success: true,
        data: {
          totalSolved: 15,
          totalAttempted: 20,
          acceptanceRate: 75.0,
          easyCount: 10,
          mediumCount: 4,
          hardCount: 1,
        },
      };
      expect(ApiEnvelopeSchema(CodeSummarySchema).safeParse(summaryPayload).success).toBe(true);
    });

    it('Xác thực hình dạng payload bài tập tự luận (Essays, precheck, rubric grading)', () => {
      const assignmentPayload = {
        success: true,
        data: {
          id: 'ess_01',
          title: 'Phân tích thuật toán Tìm kiếm nhị phân',
          description: 'Trình bày tư tưởng chia để trị và độ phức tạp tính toán.',
          courseId: 'crs_algo',
          dueDate: '2026-12-01T23:59:59Z',
          wordLimitMin: 200,
          wordLimitMax: 1000,
          rubric: [
            { id: 'rb_1', name: 'Độ chính xác lý thuyết', weight: 40, maxPoints: 10 },
            { id: 'rb_2', name: 'Minh họa ví dụ', weight: 30, maxPoints: 10 },
            { id: 'rb_3', name: 'Phân tích độ phức tạp', weight: 30, maxPoints: 10 },
          ],
          maxScore: 10,
          maxSubmissions: 3,
          allowAiFeedback: true,
        },
      };
      expect(ApiEnvelopeSchema(EssayAssignmentSchema).safeParse(assignmentPayload).success).toBe(true);

      const precheckPayload = {
        success: true,
        data: {
          wordCount: 350,
          charCount: 2100,
          meetsMinWord: true,
          meetsMaxWord: true,
          warnings: [],
          suggestions: ['Bổ sung thêm tài liệu tham khảo theo định dạng IEEE.'],
        },
      };
      expect(ApiEnvelopeSchema(EssayPrecheckResultSchema).safeParse(precheckPayload).success).toBe(true);

      const submissionPayload = {
        success: true,
        data: {
          id: 'ess_sub_01',
          assignmentId: 'ess_01',
          studentId: 'usr_sv1',
          submissionNumber: 1,
          content: 'Nội dung bài viết phân tích thuật toán...',
          wordCount: 450,
          status: 'graded',
          totalScore: 9.2,
          teacherFeedback: 'Bài làm rất tốt, phân tích sâu.',
          rubricScores: [
            { criterionId: 'rb_1', score: 9.5, comment: 'Chính xác' },
            { criterionId: 'rb_2', score: 9.0, comment: 'Ví dụ rõ ràng' },
          ],
          submittedAt: '2026-11-22T10:00:00Z',
        },
      };
      expect(ApiEnvelopeSchema(EssaySubmissionDetailSchema).safeParse(submissionPayload).success).toBe(true);

      const analyticsPayload = {
        success: true,
        data: {
          totalSubmissions: 45,
          gradedCount: 42,
          averageScore: 8.4,
          minScore: 5.0,
          maxScore: 10.0,
          gradeDistribution: { '8-10': 25, '6.5-7.9': 15, '5.0-6.4': 2 },
        },
      };
      expect(ApiEnvelopeSchema(EssayAnalyticsSchema).safeParse(analyticsPayload).success).toBe(true);
    });
  });
});
