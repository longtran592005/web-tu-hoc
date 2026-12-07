import { httpClient } from '@/services/http-client';
import { env } from '@/lib/env';
import type {
  CurriculumEnrollment,
  CurriculumEnrollmentWeekSummary,
  CurriculumOverallProgress,
  CurriculumPlacementEvaluation,
  CurriculumPlacementQuestion,
  CurriculumTrack,
  CurriculumTrackDetail,
  CurriculumWeekDetail,
  EnrollmentGraphData,
  ModuleResourcesData,
} from '@/types/curriculum';

export interface EnrollTrackPayload {
  trackId: string;
  weeklyHours: number;
  startDate?: string;
  selfAssessmentLevel?: string;
  knownConcepts?: string[];
  skippedModuleIds?: string[];
  condensedModuleIds?: string[];
  placementSessionId?: string;
}

export interface PatchEnrollmentPayload {
  weeklyHours?: number;
  status?: 'active' | 'paused' | 'archived' | 'completed';
}

export interface CompleteItemPayload {
  enrollmentId?: string;
  timeSpentSeconds?: number;
  score?: number;
  status?: 'completed' | 'in_progress';
  payload?: Record<string, any>;
}

export interface EvaluatePlacementPayload {
  trackId?: string;
  weeklyHours?: number;
  answers?: Record<string, number> | Array<{ questionId: string; isCorrect: boolean }>;
  knownConcepts?: string[];
}

// In-memory mock store for mock mode
const MOCK_TRACKS: CurriculumTrack[] = [
  {
    id: 'track_web',
    code: 'WEB',
    title: 'Phát triển Web Fullstack',
    description: 'Từ HTML/CSS/JS đến React, TypeScript, Node.js REST API và Docker',
    roles: ['Frontend Developer', 'Fullstack Developer'],
    learningOutcomes: ['Xây dựng ứng dụng web hiện đại', 'RESTful API & Docker'],
    difficulty: 2,
    prerequisites: 'Không yêu cầu kiến thức trước',
    standardWeeks: 42,
    moduleCount: 9,
    totalEstimatedHours: 336,
    isSample: true,
  },
  {
    id: 'track_mob',
    code: 'MOB',
    title: 'Phát triển Mobile',
    description: 'Lập trình ứng dụng di động đa nền tảng với Flutter và Dart',
    roles: ['Flutter Developer', 'Mobile Engineer'],
    learningOutcomes: ['Phát triển ứng dụng iOS/Android', 'State management & REST API'],
    difficulty: 2,
    prerequisites: 'Cơ bản về lập trình',
    standardWeeks: 36,
    moduleCount: 8,
    totalEstimatedHours: 288,
    isSample: true,
  },
  {
    id: 'track_aiml',
    code: 'AIML',
    title: 'Trí tuệ nhân tạo & Machine Learning',
    description: 'Toán học ML, Scikit-learn, Deep Learning PyTorch, NLP, LLM & RAG',
    roles: ['AI Engineer', 'ML Researcher'],
    learningOutcomes: ['Huấn luyện mô hình DL', 'Tích hợp LLM & RAG thực tế'],
    difficulty: 3,
    prerequisites: 'Toán cao cấp & Python cơ bản',
    standardWeeks: 41,
    moduleCount: 9,
    totalEstimatedHours: 328,
    isSample: true,
  },
  {
    id: 'track_data',
    code: 'DATA',
    title: 'Phân tích & Kỹ thuật dữ liệu',
    description: 'Thống kê ứng dụng, Pandas, BI, SQL nâng cao, Data Pipeline & Spark',
    roles: ['Data Analyst', 'Data Engineer'],
    learningOutcomes: ['Xử lý dữ liệu lớn', 'Xây dựng dashboard và ETL pipeline'],
    difficulty: 2,
    prerequisites: 'Python cơ bản',
    standardWeeks: 34,
    moduleCount: 8,
    totalEstimatedHours: 272,
    isSample: true,
  },
  {
    id: 'track_devops',
    code: 'DEVOPS',
    title: 'DevOps & Cloud',
    description: 'Linux, Bash, Docker, CI/CD GitHub Actions, Cloud AWS/GCP, Kubernetes',
    roles: ['DevOps Engineer', 'Cloud Architect'],
    learningOutcomes: ['Tự động hóa triển khai', 'Quản trị cụm Kubernetes'],
    difficulty: 3,
    prerequisites: 'Hệ điều hành & Mạng máy tính',
    standardWeeks: 41,
    moduleCount: 11,
    totalEstimatedHours: 328,
    isSample: true,
  },
  {
    id: 'track_sec',
    code: 'SEC',
    title: 'An toàn thông tin',
    description: 'Mật mã học, OWASP Web Security, Pentest, Forensics & CTF',
    roles: ['Security Analyst', 'Penetration Tester'],
    learningOutcomes: ['Đánh giá bảo mật hệ thống', 'Phát hiện lỗ hổng phần mềm'],
    difficulty: 3,
    prerequisites: 'C/C++, Mạng & Hệ điều hành',
    standardWeeks: 42,
    moduleCount: 10,
    totalEstimatedHours: 336,
    isSample: true,
  },
  {
    id: 'track_net',
    code: 'NET',
    title: 'Mạng & Hệ thống',
    description: 'CCNA Routing/Switching, VLAN/OSPF, Quản trị Linux Server & Cloud',
    roles: ['Network Engineer', 'System Administrator'],
    learningOutcomes: ['Thiết kế và quản trị hạ tầng mạng doanh nghiệp'],
    difficulty: 2,
    prerequisites: 'Mạng căn bản',
    standardWeeks: 37,
    moduleCount: 9,
    totalEstimatedHours: 296,
    isSample: true,
  },
  {
    id: 'track_qa',
    code: 'QA',
    title: 'Kiểm thử phần mềm & Đảm bảo chất lượng',
    description: 'Kiểm thử thủ công, Selenium/Playwright automation, API testing, Performance',
    roles: ['QA Engineer', 'Automation Tester'],
    learningOutcomes: ['Tự động hóa kiểm thử web & API toàn diện'],
    difficulty: 1,
    prerequisites: 'Lập trình căn bản',
    standardWeeks: 30,
    moduleCount: 7,
    totalEstimatedHours: 240,
    isSample: true,
  },
  {
    id: 'track_game',
    code: 'GAME',
    title: 'Phát triển Game',
    description: 'Toán Game, Unity C#, 2D/3D physics, Shader, Multiplayer',
    roles: ['Game Developer', 'Unity Engineer'],
    learningOutcomes: ['Thiết kế và phát hành game hoàn chỉnh đa nền tảng'],
    difficulty: 2,
    prerequisites: 'C++ hoặc C# căn bản',
    standardWeeks: 37,
    moduleCount: 8,
    totalEstimatedHours: 296,
    isSample: true,
  },
  {
    id: 'track_iot',
    code: 'IOT',
    title: 'IoT & Hệ thống nhúng',
    description: 'C nhúng, Vi điều khiển ESP32/STM32, Giao thức MQTT, FreeRTOS',
    roles: ['Embedded Engineer', 'IoT Developer'],
    learningOutcomes: ['Lập trình vi điều khiển và thiết bị IoT kết nối đám mây'],
    difficulty: 3,
    prerequisites: 'C/C++ vững',
    standardWeeks: 35,
    moduleCount: 9,
    totalEstimatedHours: 280,
    isSample: true,
  },
  {
    id: 'track_se',
    code: 'SE',
    title: 'Kỹ nghệ phần mềm chuyên sâu',
    description: 'Kiến trúc phần mềm (Clean/Hexagonal/Microservices), Design Patterns, TDD, CI/CD',
    roles: ['Software Architect', 'Senior Engineer'],
    learningOutcomes: ['Thiết kế hệ thống phần mềm quy mô lớn, chuẩn công nghiệp'],
    difficulty: 3,
    prerequisites: 'OOP & Cơ sở dữ liệu',
    standardWeeks: 47,
    moduleCount: 11,
    totalEstimatedHours: 376,
    isSample: true,
  },
  {
    id: 'track_cp',
    code: 'CP',
    title: 'Lập trình thi đấu & Thuật toán nâng cao',
    description: 'Toán rời rạc nâng cao, Quy hoạch động, Đồ thị nâng cao, Cây phân đoạn, Hình học',
    roles: ['Competitive Programmer', 'Algorithm Engineer'],
    learningOutcomes: ['Giải quyết bài toán thuật toán độ khó ICPC/Codeforces'],
    difficulty: 3,
    prerequisites: 'C++ & Cấu trúc dữ liệu căn bản',
    standardWeeks: 33,
    moduleCount: 8,
    totalEstimatedHours: 264,
    isSample: true,
  },
];

let mockUserEnrollments: CurriculumEnrollment[] = [
  {
    id: 'enr_web_sample',
    trackId: 'track_web',
    trackCode: 'WEB',
    trackTitle: 'Phát triển Web Fullstack',
    status: 'active',
    weeklyHours: 8,
    startDate: new Date().toISOString().split('T')[0],
    standardWeeks: 42,
    savedWeeks: 6,
    skippedModuleIds: ['FND-01'],
    condensedModuleIds: ['FND-06'],
    completedItemsCount: 4,
    progressPercentage: 15,
    currentWeek: 1,
    createdAt: new Date().toISOString(),
  },
];

const mockUserModulePrefs: Record<string, { videoSetId?: string | null; textbookSetId?: string | null }> = {};

export const curriculumService = {
  async listTracks(): Promise<CurriculumTrack[]> {
    if (env.useMock) return MOCK_TRACKS;
    try {
      return await httpClient.get<CurriculumTrack[]>('/curriculum/tracks');
    } catch {
      return MOCK_TRACKS;
    }
  },

  async getTrackDetail(trackId: string): Promise<CurriculumTrackDetail> {
    if (env.useMock) {
      const track = MOCK_TRACKS.find((t) => t.id === trackId || t.code === trackId) || MOCK_TRACKS[0];
      return {
        ...track,
        finalProject: {
          title: `Dự án tốt nghiệp ${track.title}`,
          description: 'Xây dựng ứng dụng hoàn chỉnh đáp ứng tiêu chuẩn ngành',
          rubric: [{ criteria: 'Tính năng cốt lõi', weight: 40 }, { criteria: 'Kiến trúc mã nguồn', weight: 30 }],
        },
        modules: [],
      };
    }
    try {
      return await httpClient.get<CurriculumTrackDetail>(`/curriculum/tracks/${trackId}`);
    } catch {
      return this.getTrackDetail(trackId);
    }
  },

  async listMyEnrollments(): Promise<CurriculumEnrollment[]> {
    if (env.useMock) return mockUserEnrollments;
    try {
      return await httpClient.get<CurriculumEnrollment[]>('/curriculum/enrollments/me');
    } catch {
      return mockUserEnrollments;
    }
  },

  async getMyEnrollments(): Promise<CurriculumEnrollment[]> {
    return this.listMyEnrollments();
  },

  async enrollTrack(payload: EnrollTrackPayload): Promise<{ id: string; trackTitle: string; status: string }> {
    if (env.useMock) {
      const activeCount = mockUserEnrollments.filter((e) => e.status === 'active').length;
      if (activeCount >= 2) {
        const error: any = new Error('Bạn đã đạt giới hạn tối đa 2 lĩnh vực học tập song song.');
        error.status = 409;
        error.code = 'MAX_ACTIVE_TRACKS_EXCEEDED';
        throw error;
      }
      const trk = MOCK_TRACKS.find((t) => t.id === payload.trackId || t.code === payload.trackId) || MOCK_TRACKS[0];
      const newEnr: CurriculumEnrollment = {
        id: `enr_${Date.now()}`,
        trackId: trk.id,
        trackCode: trk.code,
        trackTitle: trk.title,
        status: 'active',
        weeklyHours: payload.weeklyHours || 8,
        startDate: payload.startDate || new Date().toISOString().split('T')[0],
        standardWeeks: trk.standardWeeks,
        savedWeeks: 4,
        skippedModuleIds: payload.skippedModuleIds || [],
        condensedModuleIds: payload.condensedModuleIds || [],
        completedItemsCount: 0,
        progressPercentage: 0,
        currentWeek: 1,
        createdAt: new Date().toISOString(),
      };
      mockUserEnrollments.push(newEnr);
      return { id: newEnr.id, trackTitle: trk.title, status: 'active' };
    }
    return httpClient.post<{ id: string; trackTitle: string; status: string }>('/curriculum/enrollments', payload);
  },

  async patchEnrollment(enrollmentId: string, payload: PatchEnrollmentPayload): Promise<{ id: string; status: string; weeklyHours: number }> {
    if (env.useMock) {
      const enr = mockUserEnrollments.find((e) => e.id === enrollmentId);
      if (enr) {
        if (payload.status) enr.status = payload.status;
        if (payload.weeklyHours) enr.weeklyHours = payload.weeklyHours;
      }
      return { id: enrollmentId, status: payload.status || 'active', weeklyHours: payload.weeklyHours || 8 };
    }
    return httpClient.patch<{ id: string; status: string; weeklyHours: number }>(`/curriculum/enrollments/${enrollmentId}`, payload);
  },

  async listEnrollmentWeeks(enrollmentId: string): Promise<CurriculumEnrollmentWeekSummary[]> {
    if (env.useMock) {
      return Array.from({ length: 12 }, (_, i) => ({
        globalWeekNo: i + 1,
        moduleCode: i < 6 ? 'FND-01' : 'WEB-01',
        moduleTitle: i < 6 ? 'Nhập môn lập trình C/C++' : 'HTML/CSS responsive',
        isShared: i < 6,
        weekNo: (i % 6) + 1,
        weekTitle: `Tuần ${i + 1}: Nội dung trọng tâm phần ${(i % 6) + 1}`,
        totalItems: 5,
        completedItems: i === 0 ? 3 : 0,
        status: i === 0 ? 'available' : 'available',
        isSkipped: false,
        isCondensed: false,
      }));
    }
    try {
      const res = await httpClient.get<any>(`/curriculum/enrollments/${enrollmentId}/weeks`);
      return res.weeks || res;
    } catch {
      return this.listEnrollmentWeeks(enrollmentId);
    }
  },

  async getEnrollmentWeeks(enrollmentId: string): Promise<CurriculumEnrollmentWeekSummary[]> {
    return this.listEnrollmentWeeks(enrollmentId);
  },

  async getWeekDetail(enrollmentId: string, weekNo: number): Promise<CurriculumWeekDetail> {
    if (env.useMock) {
      return {
        enrollmentId,
        globalWeekNo: weekNo,
        moduleCode: weekNo <= 6 ? 'FND-01' : 'WEB-01',
        moduleTitle: weekNo <= 6 ? 'Nhập môn lập trình C/C++' : 'HTML/CSS responsive',
        weekNoInModule: ((weekNo - 1) % 6) + 1,
        weekTitle: `Nền tảng cú pháp và cấu trúc điều khiển (Phần ${weekNo})`,
        objectives: [
          'Nắm vững cú pháp cơ bản và kiểu dữ liệu',
          'Vận dụng câu lệnh rẽ nhánh và vòng lặp',
          'Hiểu cách tổ chức hàm và mảng',
        ],
        concepts: ['Variables', 'Control Flow', 'Functions', 'Arrays'],
        totalWeeksInTrack: 42,
        durations: {
          learningMinutes: 65,
          practiceMinutes: 35,
          totalMinutes: 100,
          learningRatio: 0.65,
        },
        items: [
          {
            id: `item_lec_${weekNo}`,
            orderIndex: 1,
            itemType: 'lecture',
            title: `Bài giảng lý thuyết Tuần ${weekNo}`,
            description: 'Khái niệm nền tảng, sơ đồ tư duy và ví dụ minh họa trực quan',
            refType: 'document',
            refId: 'doc-intro-1',
            payload: {},
            status: 'completed',
            completedAt: new Date().toISOString(),
            sources: [
              {
                id: 'src_1',
                title: 'Tài liệu chuẩn Đại học',
                publisher: 'Đại học Thái Bình',
                sourceType: 'lecture_note',
                url: 'https://example.com/lecture',
                license: 'CC-BY-NC',
                status: 'verified',
              },
            ],
          },
          {
            id: `item_fc_${weekNo}`,
            orderIndex: 2,
            itemType: 'flashcard_deck',
            title: `Bộ thẻ ghi nhớ Tuần ${weekNo}`,
            description: '15 thẻ thuật ngữ và cú pháp then chốt theo phương pháp lặp lại ngắt quãng (SRS)',
            refType: 'deck',
            refId: 'deck-cpp-basics',
            payload: {},
            status: 'completed',
            completedAt: new Date().toISOString(),
            sources: [],
          },
          {
            id: `item_qz_${weekNo}`,
            orderIndex: 3,
            itemType: 'quiz',
            title: `Trắc nghiệm củng cố Tuần ${weekNo}`,
            description: '10 câu hỏi kiểm tra khả năng đọc hiểu mã nguồn và dự đoán kết quả',
            refType: 'quiz',
            refId: 'quiz-cpp-wk1',
            payload: {},
            status: 'in_progress',
            score: 80,
            sources: [],
          },
          {
            id: `item_cd_${weekNo}`,
            orderIndex: 4,
            itemType: 'code',
            title: `Luyện tập lập trình: Bài toán giải thuật Tuần ${weekNo}`,
            description: 'Viết mã giải quyết bài toán và kiểm thử tự động với bộ test case trên hệ thống Sandbox',
            refType: 'problem',
            refId: 'prob-sum-array',
            payload: {},
            status: 'not_started',
            sources: [],
          },
          {
            id: `item_es_${weekNo}`,
            orderIndex: 5,
            itemType: 'essay',
            title: `Bài tập tự luận & Phân tích Tuần ${weekNo}`,
            description: 'Trình bày giải pháp tối ưu và phân tích độ phức tạp thời gian/bộ nhớ',
            refType: 'assignment',
            refId: 'essay-wk1',
            payload: {},
            status: 'not_started',
            sources: [],
          },
        ],
        activeUnits: [
          {
            setId: 'fnd01-vs-f8-cpp',
            kind: 'video_series',
            title: 'Khóa học Lập trình C++ cơ bản và nâng cao',
            creator: 'F8 Official',
            publisher: 'F8 Fullstack',
            url: 'https://www.youtube.com/playlist?list=PL_-VfJ3Uh9voTsm9Tf_Lw2Yn43vS2N1_c',
            language: 'vi',
            license: 'Free / YouTube',
            role: 'primary',
            rationale: 'Video bài giảng tiếng Việt chi tiết từ cơ bản đến cấu trúc điều khiển',
            isSelected: true,
            units: [
              {
                id: 'u-1',
                ord: 1,
                kind: 'video',
                title: 'Giới thiệu C++ và môi trường Dev-C++',
                locator: 'https://www.youtube.com/watch?v=0SJE9dYdpps',
                durationSeconds: 900,
                verified: true,
                embeddable: true,
              },
            ],
          },
          {
            setId: 'fnd01-tb-learncpp',
            kind: 'textbook',
            title: 'LearnCpp.com - Comprehensive C++ Tutorial',
            creator: 'Alex',
            publisher: 'LearnCpp',
            url: 'https://www.learncpp.com',
            language: 'en',
            license: 'Open Access',
            role: 'primary',
            rationale: 'Giáo trình chuẩn quốc tế, đầy đủ bài tập và giải thích cặn kẽ',
            isSelected: true,
            units: [
              {
                id: 'u-2',
                ord: 1,
                kind: 'chapter',
                title: 'Chapter 0 & 1: Introduction to C++ and Basics',
                locator: 'https://www.learncpp.com/cpp-tutorial/introduction-to-these-tutorials/',
                durationSeconds: 1800,
                verified: true,
                embeddable: false,
              },
            ],
          },
        ],
        alternativeSources: [
          {
            setId: 'fnd01-vs-brocode-cpp',
            kind: 'video_series',
            title: 'C++ Full Course for free',
            creator: 'Bro Code',
            publisher: 'Bro Code',
            url: 'https://www.youtube.com/watch?v=-TkoO8Z07hI',
            language: 'en',
            license: 'Free / YouTube',
            role: 'alternative',
            rationale: 'Video cô đọng, nhiều ví dụ trực quan bằng tiếng Anh',
            isSelected: false,
            units: [
              {
                id: 'u-3',
                ord: 1,
                kind: 'video',
                title: 'C++ Tutorial for Beginners (Full Course)',
                locator: 'https://www.youtube.com/watch?v=-TkoO8Z07hI',
                durationSeconds: 1200,
                verified: true,
                embeddable: true,
              },
            ],
          },
          {
            setId: 'fnd01-tb-system',
            kind: 'system_textbook',
            title: 'Giáo trình Nhập môn Lập trình C/C++ (Hệ thống Tự Học)',
            creator: 'Tự Học Hub Pedagogical Board',
            publisher: 'Hệ thống Tự Học Hub',
            url: '/textbooks/fnd-01',
            language: 'vi',
            license: 'Proprietary / Open Student Access',
            role: 'system',
            rationale: 'Giáo trình thiết kế chuẩn sư phạm, có code block tương tác và câu hỏi tự kiểm tra',
            isSelected: false,
            units: [
              {
                id: 'u-4',
                ord: 1,
                kind: 'chapter',
                title: 'Chương 1: Khái niệm biến, kiểu dữ liệu và luồng điều khiển',
                locator: '/textbooks/fnd-01/chuong-1',
                durationSeconds: 1500,
                verified: true,
                embeddable: true,
              },
            ],
          },
        ],
      };
    }
    try {
      return await httpClient.get<CurriculumWeekDetail>(`/curriculum/enrollments/${enrollmentId}/weeks/${weekNo}`);
    } catch {
      return this.getWeekDetail(enrollmentId, weekNo);
    }
  },

  async getEnrollmentWeekDetail(enrollmentId: string, weekNo: number): Promise<CurriculumWeekDetail> {
    return this.getWeekDetail(enrollmentId, weekNo);
  },

  async completeItem(itemId: string, payload?: CompleteItemPayload): Promise<{ itemId: string; status: string; message: string }> {
    if (env.useMock) {
      return { itemId, status: 'completed', message: 'Mục học đã được ghi nhận hoàn thành thành công.' };
    }
    return await httpClient.post<{ itemId: string; status: string; message: string }>(`/curriculum/items/${itemId}/complete`, payload || {});
  },

  async getPlacementQuestions(trackId: string): Promise<CurriculumPlacementQuestion[]> {
    if (env.useMock) {
      return [
        {
          id: 'pq_1',
          moduleCode: 'FND-01',
          moduleTitle: 'Nhập môn C/C++',
          difficulty: 'basic',
          question: 'Trong ngôn ngữ C/C++, kiểu dữ liệu nào dùng để lưu trữ số nguyên có dấu 4 bytes thông thường?',
          options: ['int', 'float', 'char', 'bool'],
          correctOptionIndex: 0,
          explanation: 'Kiểu int thường có kích thước 4 bytes trên hệ thống 32/64-bit.',
        },
        {
          id: 'pq_2',
          moduleCode: 'FND-03',
          moduleTitle: 'Cấu trúc dữ liệu & Giải thuật',
          difficulty: 'basic',
          question: 'Cấu trúc dữ liệu nào hoạt động theo nguyên tắc LIFO (Last In First Out)?',
          options: ['Queue (Hàng đợi)', 'Stack (Ngăn xếp)', 'LinkedList', 'Tree'],
          correctOptionIndex: 1,
          explanation: 'Stack hoạt động theo cơ chế LIFO, phần tử vào sau cùng ra đầu tiên.',
        },
        {
          id: 'pq_3',
          moduleCode: 'FND-05',
          moduleTitle: 'Cơ sở dữ liệu & SQL',
          difficulty: 'advanced',
          question: 'Câu lệnh SQL nào dùng để gom nhóm các bản ghi theo một trường nhất định khi dùng hàm tổng hợp?',
          options: ['ORDER BY', 'GROUP BY', 'HAVING', 'WHERE'],
          correctOptionIndex: 1,
          explanation: 'GROUP BY được dùng để nhóm các hàng có cùng giá trị.',
        },
      ];
    }
    try {
      return await httpClient.get<CurriculumPlacementQuestion[]>(`/curriculum/placement/questions?trackId=${encodeURIComponent(trackId)}`);
    } catch {
      return this.getPlacementQuestions(trackId);
    }
  },

  async evaluatePlacement(
    trackId: string,
    payload: EvaluatePlacementPayload
  ): Promise<CurriculumPlacementEvaluation> {
    if (env.useMock) {
      const trk = MOCK_TRACKS.find((t) => t.id === trackId || t.code === trackId) || MOCK_TRACKS[0];
      return {
        trackCode: trk.code,
        trackTitle: trk.title,
        weeklyHours: payload.weeklyHours || 8,
        standardWeeks: trk.standardWeeks,
        effectiveWeeks: trk.standardWeeks - 6,
        savedWeeks: 6,
        radar: [
          { moduleCode: 'FND-01', moduleTitle: 'Nhập môn lập trình C/C++', mastery: 0.9, status: 'skipped', savedWeeks: 6, standardWeeks: 6 },
          { moduleCode: 'FND-02', moduleTitle: 'Lập trình C/C++ nâng cao', mastery: 0.6, status: 'condensed', savedWeeks: 2, standardWeeks: 5 },
          { moduleCode: 'FND-03', moduleTitle: 'Cấu trúc dữ liệu & Giải thuật', mastery: 0.4, status: 'full', savedWeeks: 0, standardWeeks: 8 },
        ],
        skippedModules: ['FND-01'],
        condensedModules: ['FND-02'],
        fullModules: ['FND-03'],
      };
    }
    try {
      return await httpClient.post<CurriculumPlacementEvaluation>('/curriculum/placement/evaluate', {
        trackId,
        ...payload,
      });
    } catch {
      return this.evaluatePlacement(trackId, payload);
    }
  },

  async getMyOverallProgress(): Promise<CurriculumOverallProgress> {
    if (env.useMock) {
      const activeEnrollments = mockUserEnrollments.filter((e) => e.status === 'active');
      return {
        hasActiveRoadmap: activeEnrollments.length > 0,
        activeEnrollmentsCount: activeEnrollments.length,
        totalCompletedItems: activeEnrollments.reduce((acc, curr) => acc + curr.completedItemsCount, 0),
        tracks: activeEnrollments.map((enr) => ({
          enrollmentId: enr.id,
          trackCode: enr.trackCode,
          trackTitle: enr.trackTitle,
          status: enr.status,
          weeklyHours: enr.weeklyHours,
          savedWeeks: enr.savedWeeks,
          completedItems: enr.completedItemsCount,
        })),
      };
    }
    try {
      return await httpClient.get<CurriculumOverallProgress>('/curriculum/me/progress');
    } catch {
      return this.getMyOverallProgress();
    }
  },

  async generateEnrollment(enrollmentId: string): Promise<{ enrollment_id: string; total_weeks: number; saved_weeks: number }> {
    if (env.useMock) {
      return { enrollment_id: enrollmentId, total_weeks: 42, saved_weeks: 6 };
    }
    return await httpClient.post<{ enrollment_id: string; total_weeks: number; saved_weeks: number }>(
      `/curriculum/enrollments/${enrollmentId}/generate`
    );
  },

  async getModuleResources(moduleCode: string, params?: { kind?: string; language?: string }): Promise<ModuleResourcesData> {
    if (env.useMock) {
      return {
        moduleCode,
        moduleTitle: `Học phần ${moduleCode}`,
        description: `Tài liệu chính thống và lộ trình chuẩn cho học phần ${moduleCode}.`,
        totalWeeks: 6,
        sets: [
          {
            id: 'fnd01-vs-f8-cpp',
            kind: 'video_series',
            title: 'Khóa học Lập trình C++ cơ bản và nâng cao',
            creator: 'F8 Official',
            publisher: 'F8 Fullstack',
            url: 'https://www.youtube.com/playlist?list=PL_-VfJ3Uh9voTsm9Tf_Lw2Yn43vS2N1_c',
            language: 'vi',
            level: 'beginner',
            license: 'Free / YouTube',
            editionYear: '2023',
            isDefault: true,
            numUnits: 6,
            totalDurationSeconds: 7200,
            embeddableRatio: 1.0,
            qualityNote: 'Khóa học C++ tiếng Việt chuẩn cho người mới bắt đầu',
            weeksCovered: [1, 2, 3, 4, 5, 6],
            httpStatus: 200,
          },
          {
            id: 'fnd01-vs-brocode-cpp',
            kind: 'video_series',
            title: 'C++ Full Course for free',
            creator: 'Bro Code',
            publisher: 'Bro Code',
            url: 'https://www.youtube.com/watch?v=-TkoO8Z07hI',
            language: 'en',
            level: 'beginner',
            license: 'Free / YouTube',
            editionYear: '2022',
            isDefault: false,
            numUnits: 6,
            totalDurationSeconds: 8400,
            embeddableRatio: 1.0,
            qualityNote: 'Khóa học tiếng Anh cô đọng, nhiều hoạt họa và code mẫu',
            weeksCovered: [1, 2, 3, 4, 5, 6],
            httpStatus: 200,
          },
          {
            id: 'fnd01-tb-learncpp',
            kind: 'textbook',
            title: 'LearnCpp.com - Comprehensive C++ Tutorial',
            creator: 'Alex',
            publisher: 'LearnCpp',
            url: 'https://www.learncpp.com',
            language: 'en',
            level: 'beginner',
            license: 'Open Access',
            editionYear: '2024',
            isDefault: true,
            numUnits: 6,
            totalDurationSeconds: 10800,
            embeddableRatio: 0.0,
            qualityNote: 'Giáo trình chuẩn quốc tế cập nhật theo tiêu chuẩn C++20',
            weeksCovered: [1, 2, 3, 4, 5, 6],
            httpStatus: 200,
          },
          {
            id: 'fnd01-tb-gfg',
            kind: 'docs',
            title: 'GeeksforGeeks C++ Programming Language',
            creator: 'GeeksforGeeks Team',
            publisher: 'GeeksforGeeks',
            url: 'https://www.geeksforgeeks.org/c-plus-plus/',
            language: 'en',
            level: 'intermediate',
            license: 'Open Web',
            editionYear: '2024',
            isDefault: false,
            numUnits: 6,
            totalDurationSeconds: 9000,
            embeddableRatio: 0.0,
            qualityNote: 'Tài liệu tra cứu nhanh kèm giải thuật và bài tập',
            weeksCovered: [1, 2, 3, 4, 5, 6],
            httpStatus: 200,
          },
          {
            id: 'fnd01-tb-system',
            kind: 'system_textbook',
            title: 'Giáo trình Nhập môn Lập trình C/C++ (Hệ thống Tự Học)',
            creator: 'Hội đồng Sư phạm Tự Học Hub',
            publisher: 'Hệ thống Tự Học Hub',
            url: '/textbooks/fnd-01',
            language: 'vi',
            level: 'beginner',
            license: 'Proprietary / Open Student Access',
            editionYear: '2025',
            isDefault: false,
            numUnits: 6,
            totalDurationSeconds: 9600,
            embeddableRatio: 1.0,
            qualityNote: 'Giáo trình độc quyền hệ thống, tích hợp code tương tác và câu hỏi tự kiểm tra',
            weeksCovered: [1, 2, 3, 4, 5, 6],
            httpStatus: 200,
          },
        ],
        resources: [
          {
            id: 'mock-tb-1',
            kind: 'textbook',
            title: `Giáo trình ${moduleCode} Chuẩn ĐHQG`,
            author: 'Bộ môn CNTT',
            url: `https://tuhoc.edu.vn/resources/${moduleCode.toLowerCase()}/giao-trinh.pdf`,
            license: 'Học liệu mở',
            language: 'vi',
          },
          {
            id: 'mock-pl-1',
            kind: 'video_playlist',
            title: `Khóa học ${moduleCode} Video thực hành`,
            author: 'Kênh Giảng Viên',
            url: 'https://youtube.com/playlist?list=PL_-VfJajZj0Uo72G_6tSY4NRLpmffeXSA',
            license: 'YouTube Standard',
            language: 'vi',
          },
          {
            id: 'mock-doc-1',
            kind: 'doc',
            title: `${moduleCode} Official Documentation`,
            author: 'Developer Docs',
            url: 'https://learncpp.com',
            license: 'Open Access',
            language: 'en',
          },
        ],
        prerequisites: [],
      };
    }
    const query = new URLSearchParams();
    if (params?.kind) query.set('kind', params.kind);
    if (params?.language) query.set('language', params.language);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return await httpClient.get<ModuleResourcesData>(`/curriculum/modules/${encodeURIComponent(moduleCode)}/resources${qs}`);
  },

  async getResourceSetUnits(setId: string): Promise<{ setId: string; setTitle: string; kind: string; moduleCode: string; creator: string; language: string; units: import('@/types/curriculum').ResourceUnitItem[] }> {
    if (env.useMock) {
      return {
        setId,
        setTitle: 'Mock Resource Set',
        kind: 'video_series',
        moduleCode: 'FND-01',
        creator: 'Mock Creator',
        language: 'vi',
        units: [],
      };
    }
    return await httpClient.get(`/curriculum/resource-sets/${encodeURIComponent(setId)}/units`);
  },

  async getUserModulePreferences(enrollmentId: string, moduleCode: string): Promise<import('@/types/curriculum').UserModulePreferences> {
    if (env.useMock) {
      const key = `${enrollmentId}:${moduleCode}`;
      const pref = mockUserModulePrefs[key] || {};
      return {
        enrollmentId,
        moduleCode,
        videoSetId: pref.videoSetId || 'fnd01-vs-f8-cpp',
        textbookSetId: pref.textbookSetId || 'fnd01-tb-learncpp',
      };
    }
    return await httpClient.get<import('@/types/curriculum').UserModulePreferences>(
      `/curriculum/enrollments/${encodeURIComponent(enrollmentId)}/modules/${encodeURIComponent(moduleCode)}/preferences`
    );
  },

  async updateUserModulePreferences(
    enrollmentId: string,
    moduleCode: string,
    payload: { videoSetId?: string | null; textbookSetId?: string | null }
  ): Promise<import('@/types/curriculum').UserModulePreferences> {
    if (env.useMock) {
      const key = `${enrollmentId}:${moduleCode}`;
      mockUserModulePrefs[key] = {
        ...mockUserModulePrefs[key],
        ...(payload.videoSetId !== undefined ? { videoSetId: payload.videoSetId } : {}),
        ...(payload.textbookSetId !== undefined ? { textbookSetId: payload.textbookSetId } : {}),
      };
      return {
        enrollmentId,
        moduleCode,
        videoSetId: mockUserModulePrefs[key].videoSetId,
        textbookSetId: mockUserModulePrefs[key].textbookSetId,
      };
    }
    return await httpClient.put<import('@/types/curriculum').UserModulePreferences>(
      `/curriculum/enrollments/${encodeURIComponent(enrollmentId)}/modules/${encodeURIComponent(moduleCode)}/preferences`,
      payload
    );
  },

  async getEnrollmentGraph(enrollmentId: string): Promise<EnrollmentGraphData> {
    if (env.useMock) {
      return {
        enrollmentId,
        trackCode: 'WEB',
        trackTitle: 'Phát triển Web Fullstack',
        nodes: [
          { id: 'm1', code: 'FND-01', title: 'Nhập môn C/C++', description: '', orderIndex: 1, isRequired: true, totalWeeks: 6, estimatedHours: 48, status: 'completed', completedItems: 24, totalItems: 24, progressPercent: 100 },
          { id: 'm2', code: 'FND-02', title: 'C/C++ nâng cao & OOP', description: '', orderIndex: 2, isRequired: true, totalWeeks: 6, estimatedHours: 48, status: 'in_progress', completedItems: 10, totalItems: 24, progressPercent: 41.7 },
          { id: 'm3', code: 'WEB-01', title: 'HTML5 & CSS3', description: '', orderIndex: 3, isRequired: true, totalWeeks: 4, estimatedHours: 32, status: 'not_started', completedItems: 0, totalItems: 16, progressPercent: 0 },
        ],
        edges: [
          { id: 'e1', source: 'm1', target: 'm2', fromCode: 'FND-01', toCode: 'FND-02', kind: 'requires' },
          { id: 'e2', source: 'm2', target: 'm3', fromCode: 'FND-02', toCode: 'WEB-01', kind: 'recommended' },
        ],
      };
    }
    return await httpClient.get<EnrollmentGraphData>(`/curriculum/enrollments/${encodeURIComponent(enrollmentId)}/graph`);
  },
};
