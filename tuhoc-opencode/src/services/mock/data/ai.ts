import type {
  AiCitation,
  AiConfig,
  AiConversation,
  AiCostByCourse,
  AiCostByUser,
  AiCostDailyPoint,
  AiMessage,
  AiQuota,
  AiSuggestion,
  AiUsageLog,
  FaqEntry,
  SimilarQuestion,
  TeacherInboxItem,
} from '@/types';
import { dayOffset, seeded } from '../mock-utils';

/* ============================ QUOTA AI ============================ */

export const mockAiQuota: AiQuota = {
  userId: 'usr_student_01',
  role: 'student',
  dailyLimit: 30,
  usedToday: 12,
  remaining: 18,
  resetsAt: (() => {
    const date = dayOffset(1);
    date.setHours(0, 0, 0, 0);
    return date.toISOString();
  })(),
  bonusFromBadges: 4,
  savedToday: 6,
  monthlyCostUsd: 0.86,
  monthlyCostLimitUsd: 5,
  freeChannelsAvailable: { faq: 42, cache: 128, forum: 63 },
};

export const mockQuotaByRole: Record<'student' | 'teacher' | 'admin', AiQuota> = {
  student: mockAiQuota,
  teacher: {
    userId: 'usr_teacher_01',
    role: 'teacher',
    dailyLimit: 150,
    usedToday: 37,
    remaining: 113,
    resetsAt: mockAiQuota.resetsAt,
    bonusFromBadges: 0,
    savedToday: 24,
    monthlyCostUsd: 6.42,
    monthlyCostLimitUsd: 25,
    freeChannelsAvailable: { faq: 210, cache: 640, forum: 288 },
  },
  admin: {
    userId: 'usr_admin_01',
    role: 'admin',
    dailyLimit: 300,
    usedToday: 9,
    remaining: 291,
    resetsAt: mockAiQuota.resetsAt,
    bonusFromBadges: 0,
    savedToday: 61,
    monthlyCostUsd: 1.12,
    monthlyCostLimitUsd: 50,
    freeChannelsAvailable: { faq: 420, cache: 1_280, forum: 512 },
  },
};

/* ============================ GỢI Ý TỪ AI (sinh bằng luật, KHÔNG tốn lượt) ============================ */

export const mockAiSuggestions: AiSuggestion[] = [
  {
    id: 'sug_1',
    kind: 'review',
    title: 'Có 14 thẻ CTDL&GT đến hạn ôn hôm nay',
    description: 'Ôn trong 12 phút để duy trì độ nhớ 92% cho chương danh sách liên kết.',
    reason: 'Dựa trên lịch SM-2: 14 thẻ đến hạn và 5 thẻ quá hạn 1 ngày.',
    actionLabel: 'Ôn ngay',
    actionHref: '/flashcards/deck_dsa_core',
    priority: 1,
    icon: 'layers',
    estimatedMinutes: 12,
  },
  {
    id: 'sug_2',
    kind: 'weakness',
    title: 'Bạn đang yếu phần "Định thời CPU"',
    description: 'Đúng 3/7 câu trong các bài luyện tập gần đây. Nên đọc lại mục 3 của giáo trình Hệ điều hành.',
    reason: 'Tỉ lệ đúng môn Hệ điều hành là 43%, thấp hơn mục tiêu 70% của bạn.',
    actionLabel: 'Xem lỗ hổng',
    actionHref: '/knowledge-graph?onlyGaps=1',
    priority: 2,
    icon: 'alert-triangle',
    estimatedMinutes: 40,
  },
  {
    id: 'sug_3',
    kind: 'document',
    title: 'Tiếp tục video "React hooks" từ 28:32',
    description: 'Bạn đã xem 45% và đánh dấu mốc về race condition.',
    reason: 'Vị trí xem dở đã lưu, còn 32 phút để hoàn thành ngưỡng 80%.',
    actionLabel: 'Tiếp tục xem',
    actionHref: '/library/doc_my_yt_react',
    priority: 1,
    icon: 'play-circle',
    estimatedMinutes: 32,
  },
  {
    id: 'sug_4',
    kind: 'practice',
    title: 'Luyện 6 bài đồ thị trước deadline chương 5',
    description: 'Deadline bài tập lớn đồ thị còn 4 giờ. Luyện nhanh phần Dijkstra và cây khung.',
    reason: 'Có deadline hôm nay và bạn chưa giải bài luyện code đồ thị nào.',
    actionLabel: 'Luyện code',
    actionHref: '/code?topic=graph',
    priority: 1,
    icon: 'code-2',
    estimatedMinutes: 60,
  },
  {
    id: 'sug_5',
    kind: 'streak',
    title: 'Còn 10 phút để giữ streak 12 ngày',
    description: 'Mục tiêu hôm nay 90 phút, bạn đã học 80 phút.',
    reason: 'Chain streak sẽ mất nếu hôm nay dưới 45 phút (đã đạt) nhưng nên chạm mục tiêu ngày.',
    actionLabel: 'Học tiếp',
    actionHref: '/library',
    priority: 2,
    icon: 'flame',
    estimatedMinutes: 10,
  },
  {
    id: 'sug_6',
    kind: 'career',
    title: 'Bổ sung kỹ năng SQL nâng cao cho vị trí thực tập Backend',
    description: 'Lộ trình "Thực tập Web" của bạn chưa có mốc nào về tối ưu truy vấn.',
    reason: 'Bạn chọn mục tiêu thực tập Web; SQL nâng cao xuất hiện trong 68% tin tuyển dụng backend.',
    actionLabel: 'Xem lộ trình',
    actionHref: '/roadmap',
    priority: 3,
    icon: 'compass',
    estimatedMinutes: 90,
  },
];

/** Mẹo tiết kiệm AI hiển thị trên dashboard */
export const mockAiSavingTip = {
  savedTokensThisWeek: 128_400,
  savedUsdThisWeek: 0.42,
  cacheHitRate: 0.46,
  message:
    'Tuần này bạn tiết kiệm 128.400 token nhờ dùng FAQ và câu trả lời có sẵn. Hãy kiểm tra gợi ý trước khi gọi AI để tiết kiệm thêm.',
};

/* ============================ FAQ (kênh miễn phí) ============================ */

export const mockFaqEntries: FaqEntry[] = [
  {
    id: 'faq_1',
    question: 'Vì sao chèn vào giữa danh sách liên kết là O(n) mà không phải O(1)?',
    answer:
      'Vì phải duyệt từ head để tìm vị trí chèn, chi phí O(n). Chỉ khi đã có con trỏ tới node trước vị trí chèn thì thao tác nối mới là O(1).',
    courseId: 'crs_dsa',
    courseName: 'CTDL & GT',
    chapterId: 'ch_dsa_2',
    createdBy: { id: 'usr_teacher_01', fullName: 'TS. Nguyễn Thị Hồng Nhung', role: 'teacher' },
    source: 'teacher',
    hitCount: 186,
    tokensSaved: 428_000,
    createdAt: dayOffset(-20).toISOString(),
    updatedAt: dayOffset(-6).toISOString(),
  },
  {
    id: 'faq_2',
    question: 'Dijkstra có dùng được với đồ thị có trọng số âm không?',
    answer:
      'Không. Với trọng số âm, thuật toán Dijkstra có thể cho kết quả sai. Hãy dùng Bellman-Ford (O(VE)) hoặc Johnson cho đồ thị thưa.',
    courseId: 'crs_dsa',
    courseName: 'CTDL & GT',
    chapterId: 'ch_dsa_5',
    createdBy: { id: 'usr_teacher_01', fullName: 'TS. Nguyễn Thị Hồng Nhung', role: 'teacher' },
    source: 'teacher',
    hitCount: 142,
    tokensSaved: 318_000,
    createdAt: dayOffset(-18).toISOString(),
    updatedAt: dayOffset(-4).toISOString(),
  },
  {
    id: 'faq_3',
    question: 'Sự khác nhau giữa 2NF và 3NF?',
    answer:
      '2NF loại bỏ phụ thuộc bộ phận vào khoá chính; 3NF loại bỏ thêm phụ thuộc bắc cầu giữa thuộc tính không khoá và khoá chính. Mọi quan hệ 3NF đều đạt 2NF.',
    courseId: 'crs_db',
    courseName: 'CSDL',
    chapterId: 'ch_db_4',
    createdBy: { id: 'usr_teacher_01', fullName: 'TS. Nguyễn Thị Hồng Nhung', role: 'teacher' },
    source: 'ai-promoted',
    hitCount: 231,
    tokensSaved: 512_000,
    createdAt: dayOffset(-14).toISOString(),
    updatedAt: dayOffset(-3).toISOString(),
  },
  {
    id: 'faq_4',
    question: 'Vì sao effect trong useEffect chạy hai lần?',
    answer:
      'Do React StrictMode ở môi trường phát triển cố ý mount và unmount để phát hiện effect thiếu hàm dọn dẹp. Đây không phải lỗi và không xảy ra trên production.',
    courseId: 'crs_web',
    courseName: 'Web',
    chapterId: 'ch_web_4',
    createdBy: { id: 'usr_teacher_03', fullName: 'TS. Phan Thị Bích Ngọc', role: 'teacher' },
    source: 'community-promoted',
    hitCount: 174,
    tokensSaved: 386_000,
    createdAt: dayOffset(-12).toISOString(),
    updatedAt: dayOffset(-2).toISOString(),
  },
  {
    id: 'faq_5',
    question: 'Vì sao WHERE YEAR(ngay_tao) = 2026 không dùng được index?',
    answer:
      'Vì đã bọc hàm lên cột nên biểu thức mất tính sargable. Hãy viết thành khoảng so sánh ngay_tao >= và < để hệ quản trị dùng được index.',
    courseId: 'crs_db',
    courseName: 'CSDL',
    chapterId: 'ch_db_6',
    createdBy: { id: 'usr_teacher_01', fullName: 'TS. Nguyễn Thị Hồng Nhung', role: 'teacher' },
    source: 'teacher',
    hitCount: 128,
    tokensSaved: 284_000,
    createdAt: dayOffset(-10).toISOString(),
    updatedAt: dayOffset(-1).toISOString(),
  },
  {
    id: 'faq_6',
    question: 'Bốn điều kiện cần để xảy ra bế tắc trong hệ điều hành?',
    answer: 'Loại trừ tương hỗ, giữ và chờ, không tước đoạt được và chờ vòng. Phá vỡ một trong bốn điều kiện là cách phòng tránh bế tắc.',
    courseId: 'crs_os',
    courseName: 'HĐH',
    chapterId: 'ch_os_4',
    createdBy: { id: 'usr_teacher_02', fullName: 'ThS. Đặng Văn Kiên', role: 'teacher' },
    source: 'teacher',
    hitCount: 96,
    tokensSaved: 212_000,
    createdAt: dayOffset(-8).toISOString(),
    updatedAt: dayOffset(-1).toISOString(),
  },
  {
    id: 'faq_7',
    question: 'Vì sao a[i] trong C tương đương với *(a + i)?',
    answer: 'Vì tên mảng suy biến thành con trỏ tới phần tử đầu tiên, còn số học con trỏ tự nhân với kích thước kiểu dữ liệu nên a[i] chính là *(a + i).',
    courseId: 'crs_c',
    courseName: 'Lập trình C',
    chapterId: 'ch_c_3',
    createdBy: { id: 'usr_teacher_02', fullName: 'ThS. Đặng Văn Kiên', role: 'teacher' },
    source: 'teacher',
    hitCount: 118,
    tokensSaved: 262_000,
    createdAt: dayOffset(-16).toISOString(),
    updatedAt: dayOffset(-2).toISOString(),
  },
  {
    id: 'faq_8',
    question: 'Kiểm tra kết quả malloc có bắt buộc không?',
    answer: 'Có. malloc trả về NULL khi cấp phát thất bại; dùng con trỏ NULL sẽ gây lỗi phân đoạn nên phải kiểm tra và xử lý lỗi trước khi dùng.',
    courseId: 'crs_c',
    courseName: 'Lập trình C',
    chapterId: 'ch_c_4',
    createdBy: { id: 'usr_teacher_02', fullName: 'ThS. Đặng Văn Kiên', role: 'teacher' },
    source: 'teacher',
    hitCount: 87,
    tokensSaved: 198_000,
    createdAt: dayOffset(-13).toISOString(),
    updatedAt: dayOffset(-2).toISOString(),
  },
  {
    id: 'faq_9',
    question: 'Override và overload trong Java khác nhau thế nào?',
    answer: 'Override ghi đè phương thức của lớp cha và được quyết định tại thời điểm chạy; overload là nhiều phương thức cùng tên khác danh sách tham số và quyết định lúc biên dịch.',
    courseId: 'crs_java',
    courseName: 'OOP Java',
    chapterId: 'ch_java_2',
    createdBy: { id: 'usr_teacher_01', fullName: 'TS. Nguyễn Thị Hồng Nhung', role: 'teacher' },
    source: 'teacher',
    hitCount: 164,
    tokensSaved: 356_000,
    createdAt: dayOffset(-15).toISOString(),
    updatedAt: dayOffset(-3).toISOString(),
  },
  {
    id: 'faq_10',
    question: 'Khi nào nên dùng HashMap thay vì TreeMap?',
    answer: 'Dùng HashMap khi cần truy cập trung bình O(1) và không cần thứ tự khoá; dùng TreeMap khi cần duyệt khoá theo thứ tự (chi phí O(log n)).',
    courseId: 'crs_java',
    courseName: 'OOP Java',
    chapterId: 'ch_java_3',
    createdBy: { id: 'usr_teacher_02', fullName: 'ThS. Đặng Văn Kiên', role: 'teacher' },
    source: 'teacher',
    hitCount: 92,
    tokensSaved: 214_000,
    createdAt: dayOffset(-11).toISOString(),
    updatedAt: dayOffset(-2).toISOString(),
  },
  {
    id: 'faq_11',
    question: 'Vì sao không nên lạm dụng useMemo và useCallback?',
    answer: 'Vì chúng thêm chi phí so sánh phụ thuộc và làm code khó đọc. Chỉ dùng khi đã đo được vấn đề hiệu năng thực sự.',
    courseId: 'crs_web',
    courseName: 'Web',
    chapterId: 'ch_web_4',
    createdBy: { id: 'usr_teacher_03', fullName: 'TS. Phan Thị Bích Ngọc', role: 'teacher' },
    source: 'community-promoted',
    hitCount: 143,
    tokensSaved: 302_000,
    createdAt: dayOffset(-14).toISOString(),
    updatedAt: dayOffset(-2).toISOString(),
  },
  {
    id: 'faq_12',
    question: 'Race condition khi gọi API trong useEffect xử lý thế nào?',
    answer: 'Dùng AbortController trong hàm cleanup để huỷ request cũ khi tham số đổi hoặc component unmount, tránh phản hồi cũ ghi đè kết quả mới.',
    courseId: 'crs_web',
    courseName: 'Web',
    chapterId: 'ch_web_4',
    createdBy: { id: 'usr_teacher_03', fullName: 'TS. Phan Thị Bích Ngọc', role: 'teacher' },
    source: 'ai-promoted',
    hitCount: 126,
    tokensSaved: 276_000,
    createdAt: dayOffset(-9).toISOString(),
    updatedAt: dayOffset(-1).toISOString(),
  },
  {
    id: 'faq_13',
    question: 'A* tìm được đường đi tối ưu khi nào?',
    answer: 'Khi heuristic là chấp nhận được, tức không bao giờ đánh giá cao hơn chi phí thật từ một nút tới đích. Nếu heuristic nhất quán thì càng ít phải mở lại nút.',
    courseId: 'crs_ai',
    courseName: 'AI',
    chapterId: 'ch_ai_2',
    createdBy: { id: 'usr_teacher_04', fullName: 'ThS. Trương Minh Đức', role: 'teacher' },
    source: 'teacher',
    hitCount: 78,
    tokensSaved: 182_000,
    createdAt: dayOffset(-7).toISOString(),
    updatedAt: dayOffset(-1).toISOString(),
  },
  {
    id: 'faq_14',
    question: 'Overfitting là gì và phát hiện thế nào?',
    answer: 'Overfitting là mô hình khớp quá mức tập huấn luyện nên kém trên dữ liệu mới. Phát hiện bằng cách chia tập huấn luyện/kiểm định/kiểm tra và theo dõi khoảng cách giữa lỗi huấn luyện và lỗi kiểm định.',
    courseId: 'crs_ai',
    courseName: 'AI',
    chapterId: 'ch_ai_4',
    createdBy: { id: 'usr_teacher_04', fullName: 'ThS. Trương Minh Đức', role: 'teacher' },
    source: 'teacher',
    hitCount: 84,
    tokensSaved: 196_000,
    createdAt: dayOffset(-6).toISOString(),
    updatedAt: dayOffset(-1).toISOString(),
  },
  {
    id: 'faq_15',
    question: 'Vector hoá trong pandas nhanh hơn vòng lặp vì sao?',
    answer: 'Vì thao tác vector được thực thi ở tầng C của NumPy thay vì vòng lặp Python, giảm chi phí diễn giải từng phần tử và tận dụng được tối ưu bộ nhớ.',
    courseId: 'crs_py',
    courseName: 'Python',
    chapterId: 'ch_py_4',
    createdBy: { id: 'usr_teacher_04', fullName: 'ThS. Trương Minh Đức', role: 'teacher' },
    source: 'teacher',
    hitCount: 71,
    tokensSaved: 164_000,
    createdAt: dayOffset(-5).toISOString(),
    updatedAt: dayOffset(-1).toISOString(),
  },
  {
    id: 'faq_16',
    question: 'Vì sao TCP dùng cửa sổ trượt?',
    answer: 'Cửa sổ trượt cho phép gửi nhiều gói trước khi nhận ACK, tận dụng băng thông và kèm điều khiển tắc nghẽn để tránh làm quá tải mạng.',
    courseId: 'crs_net',
    courseName: 'Mạng MT',
    chapterId: 'ch_net_3',
    createdBy: { id: 'usr_teacher_03', fullName: 'TS. Phan Thị Bích Ngọc', role: 'teacher' },
    source: 'teacher',
    hitCount: 88,
    tokensSaved: 202_000,
    createdAt: dayOffset(-10).toISOString(),
    updatedAt: dayOffset(-2).toISOString(),
  },
  {
    id: 'faq_17',
    question: 'Covering query (truy vấn bao phủ) là gì?',
    answer: 'Là truy vấn chỉ cần đọc các cột có trong chỉ mục nên hệ quản trị bỏ qua bước đọc bảng gốc, giúp giảm đáng kể chi phí I/O.',
    courseId: 'crs_db',
    courseName: 'CSDL',
    chapterId: 'ch_db_6',
    createdBy: { id: 'usr_teacher_01', fullName: 'TS. Nguyễn Thị Hồng Nhung', role: 'teacher' },
    source: 'teacher',
    hitCount: 64,
    tokensSaved: 148_000,
    createdAt: dayOffset(-4).toISOString(),
    updatedAt: dayOffset(-1).toISOString(),
  },
];

/** Câu hỏi tương tự đã có (hiển thị TRƯỚC khi gọi AI) */
export const mockSimilarQuestions: SimilarQuestion[] = [
  {
    id: 'sq_1',
    question: 'Làm sao để xoá một node trong danh sách liên kết đơn mà không làm mất danh sách?',
    answerPreview:
      'Lưu con trỏ tới node cần xoá, cập nhật liên kết của node trước, rồi mới free. Với node đầu, cập nhật lại head trước khi free.',
    source: 'faq',
    documentId: 'doc_dsa_textbook',
    pageNumber: 45,
    similarity: 0.92,
    verifiedByTeacher: true,
    createdAt: dayOffset(-6).toISOString(),
  },
  {
    id: 'sq_2',
    question: 'Độ phức tạp của thao tác chèn cuối danh sách liên kết là bao nhiêu?',
    answerPreview:
      'O(n) nếu chỉ giữ con trỏ head, vì phải duyệt tới node cuối. Nếu giữ thêm con trỏ tail thì còn O(1), nhưng phải cập nhật tail khi danh sách rỗng.',
    source: 'cache',
    documentId: 'doc_dsa_textbook',
    pageNumber: 52,
    timeSeconds: 520,
    similarity: 0.88,
    createdAt: dayOffset(-3).toISOString(),
  },
  {
    id: 'sq_3',
    question: 'Tại sao phải lưu con trỏ tạm trước khi giải phóng một node?',
    answerPreview:
      'Vì sau khi free, vùng nhớ không còn hợp lệ. Nếu đọc trường next sau khi free sẽ gây lỗi use-after-free, và bạn cũng mất khả năng truy cập phần còn lại của danh sách.',
    source: 'forum',
    documentId: 'doc_dsa_youtube_linkedlist',
    timeSeconds: 980,
    similarity: 0.84,
    answerCount: 3,
    createdAt: dayOffset(-2).toISOString(),
  },
];

/* ============================ HỘI THOẠI MẪU ============================ */

export const mockConversations: AiConversation[] = [
  {
    id: 'conv_dijkstra',
    userId: 'usr_student_01',
    title: 'Dijkstra và trọng số âm',
    mode: 'rag',
    scope: { scope: 'course', courseId: 'crs_dsa', semanticEnabled: true },
    courseId: 'crs_dsa',
    courseName: 'CTDL & GT',
    messageCount: 6,
    pinned: true,
    createdAt: dayOffset(-2).toISOString(),
    updatedAt: dayOffset(-1, 21, 30).toISOString(),
    lastMessagePreview: 'Vậy với đồ thị có trọng số âm thì dùng thuật toán nào ạ?',
    quotaUsed: 2,
    tokensUsed: 1_840,
    estimatedCostUsd: 0.012,
    tags: ['Đồ thị', 'Dijkstra'],
  },
  {
    id: 'conv_socratic_sort',
    userId: 'usr_student_01',
    title: 'Tự suy luận về sắp xếp trộn',
    mode: 'socratic',
    scope: { scope: 'school-only', semanticEnabled: true },
    courseId: 'crs_dsa',
    courseName: 'CTDL & GT',
    messageCount: 8,
    pinned: false,
    createdAt: dayOffset(-5).toISOString(),
    updatedAt: dayOffset(-4, 20, 10).toISOString(),
    lastMessagePreview: 'Em nghĩ là O(n log n) vì chia đôi rồi trộn.',
    quotaUsed: 3,
    tokensUsed: 2_460,
    estimatedCostUsd: 0.018,
    tags: ['Sắp xếp', 'Socratic'],
  },
  {
    id: 'conv_career',
    userId: 'usr_student_01',
    title: 'Tư vấn lộ trình backend',
    mode: 'career-advice',
    scope: { scope: 'all', semanticEnabled: false },
    messageCount: 4,
    pinned: false,
    createdAt: dayOffset(-9).toISOString(),
    updatedAt: dayOffset(-9, 22, 0).toISOString(),
    lastMessagePreview: 'Em nên học Docker trước hay học thêm SQL nâng cao?',
    quotaUsed: 1,
    tokensUsed: 920,
    estimatedCostUsd: 0.006,
    tags: ['Nghề nghiệp'],
  },
];

export const mockCitations: AiCitation[] = [
  {
    id: 'cit_1',
    kind: 'document',
    title: 'Giáo trình Cấu trúc dữ liệu và Giải thuật',
    subtitle: 'Chương 6. Đồ thị và thuật toán đồ thị',
    documentId: 'doc_dsa_textbook',
    pageNumber: 254,
    chunkId: 'ck4',
    snippet:
      'Thuật toán Dijkstra tìm đường đi ngắn nhất từ một đỉnh nguồn tới mọi đỉnh còn lại trên đồ thị có trọng số không âm.',
    relevance: 0.94,
    fromSharedCache: true,
  },
  {
    id: 'cit_2',
    kind: 'video',
    title: 'Video bài giảng: Danh sách liên kết từ cơ bản đến nâng cao',
    subtitle: 'Phần 4: Xoá node và giải phóng bộ nhớ',
    documentId: 'doc_dsa_youtube_linkedlist',
    timeSeconds: 980,
    timeLabel: '16:20',
    snippet: 'Ta cần lưu node cần xoá vào một con trỏ tạm, cập nhật liên kết, rồi mới gọi free để tránh rò rỉ bộ nhớ.',
    relevance: 0.89,
    fromSharedCache: true,
  },
  {
    id: 'cit_3',
    kind: 'forum',
    title: 'Diễn đàn: Vì sao chèn giữa danh sách liên kết là O(n)?',
    subtitle: '3 câu trả lời, được giảng viên xác nhận',
    snippet: 'Vì cần duyệt từ head để tìm vị trí chèn, chi phí O(n). Chỉ khi có con trỏ tới node trước đó mới là O(1).',
    relevance: 0.81,
    fromSharedCache: true,
  },
];

export const mockMessages: AiMessage[] = [
  {
    id: 'msg_1',
    conversationId: 'conv_dijkstra',
    role: 'user',
    content: 'Cho em hỏi vì sao Dijkstra không dùng được với đồ thị có trọng số âm ạ?',
    createdAt: dayOffset(-2, 21, 10).toISOString(),
    status: 'done',
    billed: true,
  },
  {
    id: 'msg_2',
    conversationId: 'conv_dijkstra',
    role: 'assistant',
    content:
      'Thuật toán Dijkstra dựa trên giả thiết **mọi trọng số đều không âm** [1]. Khi đã chốt một đỉnh là "đã tìm được đường đi ngắn nhất", Dijkstra không bao giờ xét lại đỉnh đó.\n\nVới trọng số âm, một đường đi qua nhiều cạnh có thể có tổng trọng số nhỏ hơn đường đi trực tiếp, nên kết luận "đã tối ưu" trở nên sai [2].\n\n**Cách khắc phục:**\n1. Dùng **Bellman-Ford** khi có trọng số âm, độ phức tạp O(V·E).\n2. Dùng **Johnson** cho đồ thị thưa cần đường đi giữa mọi cặp đỉnh.\n3. Nếu đồ thị có chu trình âm, bài toán đường đi ngắn nhất không có lời giải [3].',
    createdAt: dayOffset(-2, 21, 11).toISOString(),
    status: 'done',
    origin: 'document-small-model',
    originDetail: 'Trả lời từ tài liệu môn học, model nhỏ',
    citations: mockCitations,
    tokensUsed: 620,
    latencyMs: 1_240,
    estimatedCostUsd: 0.004,
    modelUsed: 'small-rag-v2',
    billed: true,
    feedback: 'like',
    followUpQuestions: [
      'Vậy chu trình âm ảnh hưởng thế nào tới Bellman-Ford?',
      'Cho em ví dụ cụ thể với 4 đỉnh?',
    ],
  },
  {
    id: 'msg_3',
    conversationId: 'conv_dijkstra',
    role: 'user',
    content: 'Vậy với đồ thị có trọng số âm thì dùng thuật toán nào ạ?',
    createdAt: dayOffset(-1, 21, 28).toISOString(),
    status: 'done',
    billed: false,
  },
  {
    id: 'msg_4',
    conversationId: 'conv_dijkstra',
    role: 'assistant',
    content:
      'Câu hỏi này đã có trong **kho câu trả lời chung**, bạn không bị trừ lượt AI nhé.\n\nVới trọng số âm:\n- Có **chu trình âm** → không tồn tại đường đi ngắn nhất, cần phát hiện bằng Bellman-Ford.\n- **Không có chu trình âm** → Bellman-Ford hoặc Johnson.\n\nVí dụ tối thiểu: A→B = 4, A→C = 5, C→B = -3 ⇒ đường A→C→B = 2 < 4.',
    createdAt: dayOffset(-1, 21, 29).toISOString(),
    status: 'done',
    origin: 'cache',
    originDetail: 'Lấy từ cache câu trả lời trước đó',
    citations: [mockCitations[0]!, mockCitations[2]!],
    tokensUsed: 0,
    latencyMs: 90,
    estimatedCostUsd: 0,
    modelUsed: 'cache',
    billed: false,
    feedback: null,
  },
];

/* ============================ NHẬT KÝ SỬ DỤNG & CHI PHÍ ============================ */

export const mockAiUsageLogs: AiUsageLog[] = (() => {
  const rand = seeded(31_337);
  const origins: AiUsageLog['origin'][] = ['faq', 'cache', 'forum', 'document-small-model', 'strong-model', 'no-context'];
  const features: AiUsageLog['feature'][] = ['chat', 'summary', 'flashcard', 'quiz', 'code-explain', 'essay'];
  const courses = [
    { id: 'crs_dsa', name: 'CTDL & GT' },
    { id: 'crs_db', name: 'CSDL' },
    { id: 'crs_web', name: 'Web' },
    { id: 'crs_os', name: 'HĐH' },
    { id: 'crs_ai', name: 'AI' },
  ];

  return Array.from({ length: 48 }, (_, index) => {
    const origin = rand.pick(origins);
    const isStrong = origin === 'strong-model';
    const tokens = isStrong ? rand.int(1_200, 4_800) : origin === 'document-small-model' ? rand.int(400, 1_600) : 0;
    const promptTokens = Math.round(tokens * 0.65);
    const completionTokens = tokens - promptTokens;
    const course = rand.pick(courses);
    const date = dayOffset(-rand.int(0, 20));
    date.setHours(rand.int(7, 23), rand.int(0, 59), 0, 0);

    return {
      id: `ailog_${index + 1}`,
      userId: rand.bool(0.7) ? 'usr_student_01' : rand.pick(['usr_student_02', 'usr_student_04', 'usr_student_06', 'usr_teacher_01']),
      userName: 'Người dùng mẫu',
      role: 'student' as const,
      courseId: course.id,
      courseName: course.name,
      origin,
      model: isStrong ? 'strong-v3' : origin === 'document-small-model' ? 'small-rag-v2' : 'n/a',
      promptTokens,
      completionTokens,
      totalTokens: tokens,
      costUsd: isStrong ? tokens * 0.000_009 : origin === 'document-small-model' ? tokens * 0.000_001_2 : 0,
      latencyMs: isStrong ? rand.int(1_800, 4_200) : rand.int(60, 900),
      cacheHit: origin === 'cache' || origin === 'faq',
      createdAt: date.toISOString(),
      feature: rand.pick(features),
    };
  });
})();

export const mockAiCostDaily: AiCostDailyPoint[] = Array.from({ length: 30 }, (_, index) => {
  const rand = seeded(900 + index * 13);
  const requests = rand.int(120, 420);
  const cacheHits = Math.round(requests * (0.36 + rand.next() * 0.22));
  const strongShare = 0.14 + rand.next() * 0.12;
  const tokens = Math.round(requests * (520 + rand.next() * 480));
  const costUsd = Number((tokens * 0.000_003_4 + requests * strongShare * 0.0012).toFixed(4));
  const savedUsd = Number((costUsd * (1.6 + rand.next() * 1.4)).toFixed(4));
  const date = dayOffset(-(29 - index));
  return {
    date: date.toISOString().slice(0, 10),
    requests,
    tokens,
    costUsd,
    cacheHits,
    savedUsd,
  };
});

export const mockAiCostByCourse: AiCostByCourse[] = [
  { courseId: 'crs_dsa', courseName: 'CTDL & GT', requests: 1_842, tokens: 1_284_000, costUsd: 9.86, cacheHits: 812, savedUsd: 18.42 },
  { courseId: 'crs_db', courseName: 'CSDL', requests: 1_420, tokens: 918_000, costUsd: 7.12, cacheHits: 690, savedUsd: 13.20 },
  { courseId: 'crs_web', courseName: 'Web', requests: 1_286, tokens: 842_000, costUsd: 6.48, cacheHits: 604, savedUsd: 12.06 },
  { courseId: 'crs_os', courseName: 'HĐH', requests: 968, tokens: 586_000, costUsd: 4.42, cacheHits: 402, savedUsd: 8.14 },
  { courseId: 'crs_ai', courseName: 'AI', requests: 1_104, tokens: 786_000, costUsd: 6.84, cacheHits: 388, savedUsd: 11.28 },
  { courseId: 'crs_net', courseName: 'Mạng MT', requests: 642, tokens: 396_000, costUsd: 3.24, cacheHits: 268, savedUsd: 5.82 },
];

export const mockAiCostByUser: AiCostByUser[] = [
  { userId: 'usr_student_06', userName: 'Hoàng Thùy Linh', role: 'student', requests: 486, tokens: 384_000, costUsd: 2.84, cacheHits: 212, savedUsd: 5.12, quotaUsed: 486 },
  { userId: 'usr_student_01', userName: 'Trần Văn Long', role: 'student', requests: 412, tokens: 318_000, costUsd: 2.42, cacheHits: 186, savedUsd: 4.48, quotaUsed: 412 },
  { userId: 'usr_student_04', userName: 'Vũ Thị Mai', role: 'student', requests: 368, tokens: 286_000, costUsd: 2.14, cacheHits: 168, savedUsd: 3.96, quotaUsed: 368 },
  { userId: 'usr_teacher_01', userName: 'TS. Nguyễn Thị Hồng Nhung', role: 'teacher', requests: 342, tokens: 1_284_000, costUsd: 6.42, cacheHits: 96, savedUsd: 8.60, quotaUsed: 342 },
  { userId: 'usr_student_10', userName: 'Lâm Ngọc Trân', role: 'student', requests: 298, tokens: 224_000, costUsd: 1.72, cacheHits: 132, savedUsd: 3.18, quotaUsed: 298 },
];

/* ============================ CẤU HÌNH AI (admin) ============================ */

export const mockAiConfig: AiConfig = {
  enabled: true,
  defaultQuotaByRole: { student: 30, teacher: 150, admin: 300 },
  cacheSimilarityThreshold: 0.86,
  documentRetrievalThreshold: 0.62,
  faqSimilarityThreshold: 0.72,
  forumSimilarityThreshold: 0.68,
  maxInputCharacters: 1_500,
  monthlySpendLimitUsd: 50,
  warnAtPercent: 0.8,
  models: {
    small: 'small-rag-v2',
    strong: 'strong-v3',
    embedding: 'embed-multilingual-v2',
  },
  routing: {
    faqFirst: true,
    cacheFirst: true,
    forumFallback: true,
    escalateToTeacher: true,
    allowGeneralKnowledge: true,
  },
  features: {
    summary: true,
    flashcard: true,
    quizGeneration: true,
    codeExplain: true,
    essayFeedback: true,
    roadmapTuning: true,
    careerAdvice: true,
  },
  updatedAt: dayOffset(-3).toISOString(),
};

/* ============================ HỘP THƯ GIẢNG VIÊN ============================ */

export const mockTeacherInbox: TeacherInboxItem[] = [
  {
    id: 'inb_1',
    studentId: 'usr_student_01',
    studentName: 'Trần Văn Long',
    courseId: 'crs_dsa',
    courseName: 'CTDL & GT',
    question:
      'Thầy/cô cho em hỏi: khi xoá node trong danh sách liên kết đôi, có cần cập nhật cả con trỏ head và tail không ạ? Em thử mà bị mất phần đuôi danh sách.',
    aiAttempt:
      'AI đã trả lời dựa trên trang 58 giáo trình nhưng không tìm thấy nội dung về trường hợp xoá node cuối cùng, nên chuyển cho giảng viên.',
    contextDocumentId: 'doc_dsa_textbook',
    contextDocumentTitle: 'Giáo trình Cấu trúc dữ liệu và Giải thuật',
    contextPage: 58,
    conversationId: 'conv_dijkstra',
    status: 'new',
    createdAt: dayOffset(-1, 22, 15).toISOString(),
    priority: 'high',
  },
  {
    id: 'inb_2',
    studentId: 'usr_student_03',
    studentName: 'Nguyễn Đức Huy',
    courseId: 'crs_db',
    courseName: 'CSDL',
    question: 'Cho em hỏi khi nào thì nên dùng chỉ mục tổ hợp (composite index) thay vì nhiều chỉ mục đơn ạ?',
    aiAttempt:
      'AI đã trả lời nhưng độ tin cậy thấp (0.54 < ngưỡng 0.62) do tài liệu không đề cập rõ phần chọn thứ tự cột.',
    contextDocumentId: 'doc_db_textbook',
    contextDocumentTitle: 'Giáo trình Cơ sở dữ liệu - Bản 2026',
    contextPage: 214,
    status: 'new',
    createdAt: dayOffset(-2, 15, 40).toISOString(),
    priority: 'normal',
  },
  {
    id: 'inb_3',
    studentId: 'usr_student_07',
    studentName: 'Bùi Anh Tuấn',
    courseId: 'crs_os',
    courseName: 'HĐH',
    question: 'Thầy ơi, bài tập tính thời gian chờ trung bình của thuật toán Round Robin khi quantum = 4 thì làm thế nào ạ?',
    aiAttempt: 'AI trả lời dựa trên slide chương 3 nhưng học sinh phản hồi kết quả không khớp đáp án.',
    contextDocumentId: 'doc_os_textbook',
    contextDocumentTitle: 'Giáo trình Hệ điều hành',
    contextPage: 92,
    status: 'answered',
    createdAt: dayOffset(-4, 9, 20).toISOString(),
    answeredAt: dayOffset(-3, 16, 10).toISOString(),
    answer:
      'Em xem lại phần bảng tiến trình: cần vẽ biểu đồ Gantt cho từng quantum rồi mới tính thời gian chờ. Thầy đã bổ sung ví dụ ở slide trang 92.',
    answeredByName: 'ThS. Đặng Văn Kiên',
    priority: 'normal',
    promoteToFaq: true,
  },
  {
    id: 'inb_4',
    studentId: 'usr_student_02',
    studentName: 'Phạm Thu Hà',
    courseId: 'crs_dsa',
    courseName: 'CTDL & GT',
    question: 'Cô ơi, tại sao phải dùng hai con trỏ để phát hiện chu trình mà không dùng một con trỏ đếm số bước ạ?',
    aiAttempt: 'AI không tìm thấy nội dung này trong tài liệu môn học.',
    contextDocumentId: 'doc_dsa_youtube_linkedlist',
    contextDocumentTitle: 'Video bài giảng: Danh sách liên kết từ cơ bản đến nâng cao',
    contextTimeSeconds: 1_640,
    status: 'promoted-to-faq',
    createdAt: dayOffset(-8, 20, 5).toISOString(),
    answeredAt: dayOffset(-7, 10, 30).toISOString(),
    answer:
      'Đếm số bước không cho biết khi nào dừng nếu danh sách có chu trình. Hai con trỏ nhanh chậm gặp nhau là điều kiện dừng hữu hạn với bộ nhớ O(1). Cô đã lưu câu này vào FAQ của môn.',
    answeredByName: 'TS. Nguyễn Thị Hồng Nhung',
    promoteToFaq: true,
    priority: 'low',
  },
];
