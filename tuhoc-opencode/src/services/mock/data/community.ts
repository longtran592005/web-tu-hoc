import type {
  CommunityAuthor,
  Contribution,
  ForumAnswer,
  ForumComment,
  ForumQuestion,
  ForumTag,
  ForumVote,
  GroupMessage,
  ReportItem,
  StudyGroup,
} from '@/types';
import { dayOffset } from '../mock-utils';
import { mockAuthUsers } from './users';

/**
 * Dữ liệu mẫu **cộng đồng** cho mốc 6: diễn đàn hỏi-đáp, nhóm học tập, đóng góp
 * tài liệu và báo cáo điều hành.
 *
 * Quy ước dữ liệu mock:
 * - Hoàn toàn **tất định** (dựa trên `dayOffset`, không dùng `Math.random()`).
 * - Có bài viết của cả 4 khoá (DH12–DH15) để kiểm tra bộ lọc khoá.
 * - Phần lớn câu hỏi đã có đáp án để kênh "hỏi diễn đàn ( miễn phí )" của ai-router
 *   (mốc 3) truy xuất được bài giảng viên xác nhận / đã chấp nhận.
 */

/* ============================ TÁC GIẢ ============================ */

const REPUTATION: Record<string, { reputation: number; badges: number }> = {
  usr_student_01: { reputation: 320, badges: 4 },
  usr_student_02: { reputation: 510, badges: 5 },
  usr_student_03: { reputation: 210, badges: 2 },
  usr_student_04: { reputation: 640, badges: 6 },
  usr_student_05: { reputation: 180, badges: 1 },
  usr_student_06: { reputation: 720, badges: 7 },
  usr_student_07: { reputation: 150, badges: 1 },
  usr_student_08: { reputation: 380, badges: 3 },
  usr_student_09: { reputation: 450, badges: 4 },
  usr_student_10: { reputation: 290, badges: 2 },
  usr_student_11: { reputation: 120, badges: 1 },
  usr_student_12: { reputation: 240, badges: 2 },
  usr_student_13: { reputation: 170, badges: 1 },
  usr_teacher_01: { reputation: 1_200, badges: 12 },
  usr_teacher_02: { reputation: 980, badges: 9 },
  usr_teacher_03: { reputation: 1_150, badges: 11 },
  usr_teacher_04: { reputation: 870, badges: 8 },
  usr_admin_01: { reputation: 900, badges: 10 },
};

/** Dựng tác giả cộng đồng từ hồ sơ người dùng mẫu (dùng chung với các mock khác) */
export function authorOf(userId: string): CommunityAuthor {
  const profile = mockAuthUsers.find((user) => user.id === userId);
  const stats = REPUTATION[userId] ?? { reputation: 50, badges: 0 };
  return {
    id: userId,
    fullName: profile?.fullName ?? 'Người dùng ẩn danh',
    avatarUrl: profile?.avatarUrl,
    role: profile?.role ?? 'student',
    className: profile?.studentProfile?.className,
    reputation: stats.reputation,
    badges: stats.badges,
  };
}

/** Mốc thời gian cách hôm nay (quá khứ để demo nhìn được dòng thời gian) */
function iso(daysAgo: number, hour: number, minute = 0): string {
  return dayOffset(-daysAgo, hour, minute).toISOString();
}

/* ============================ THẺ DIỄN ĐÀN ============================ */

export const mockForumTags: ForumTag[] = [
  { id: 'tag_con_tro', slug: 'con-tro', name: 'Con trỏ', description: 'Pointer, bảng động, địa chỉ bộ nhớ', courseId: 'crs_c', postCount: 4 },
  { id: 'tag_sa_xep', slug: 'sap-xep', name: 'Sắp xếp', description: 'Quick sort, merge sort, đếm cặp nghịch thế', courseId: 'crs_algo_adv', postCount: 3 },
  { id: 'tag_sql', slug: 'sql', name: 'SQL', description: 'Join, view, chuẩn hoá dữ liệu', courseId: 'crs_db', postCount: 4 },
  { id: 'tag_oop', slug: 'oop', name: 'OOP', description: 'Class, kế thừa, đa hình ở Java', courseId: 'crs_java', postCount: 3 },
  { id: 'tag_web', slug: 'web', name: 'Web', description: 'HTTP, fetch, React cơ bản', courseId: 'crs_web', postCount: 3 },
  { id: 'tag_mang', slug: 'he-dieu-hanh', name: 'Hệ điều hành', description: 'Tiến trình, Deadlock, bộ nhớ ảo', courseId: 'crs_os', postCount: 3 },
  { id: 'tag_python', slug: 'python', name: 'Python', description: 'Pandas, NumPy, script xử lý dữ liệu', courseId: 'crs_py', postCount: 2 },
  { id: 'tag_ai', slug: 'ai', name: 'AI & ML', description: 'Cây quyết định, hồi quy, đánh giá mô hình', courseId: 'crs_ai', postCount: 2 },
];

/* ============================ DIỄN ĐÀN: 30 BÀI HỎI ============================ */

interface QuestionSeed {
  id: string;
  title: string;
  content: string;
  courseId: string;
  courseName: string;
  courseShortName: string;
  tags: string[];
  author: string;
  daysAgo: number;
  hour: number;
  votes: number;
  views: number;
  difficulty: ForumQuestion['difficulty'];
  attached?: { id: string; title: string };
  hasAiSuggestedAnswer?: boolean;
  aiAnswerUsedCount?: number;
  pinned?: boolean;
}

const COURSES: Record<string, { name: string; short: string }> = {
  crs_c: { name: 'Lập trình C', short: 'Lập trình C' },
  crs_dsa: { name: 'Cấu trúc dữ liệu và Giải thuật', short: 'CTDL & GT' },
  crs_algo_adv: { name: 'Giải thuật nâng cao', short: 'GT nâng cao' },
  crs_db: { name: 'Cơ sở dữ liệu', short: 'CSDL' },
  crs_net: { name: 'Mạng máy tính', short: 'Mạng MT' },
  crs_os: { name: 'Hệ điều hành', short: 'HĐH' },
  crs_java: { name: 'Lập trình hướng đối tượng (Java)', short: 'OOP Java' },
  crs_web: { name: 'Lập trình Web', short: 'Web' },
  crs_py: { name: 'Lập trình Python', short: 'Python' },
  crs_ai: { name: 'Trí tuệ nhân tạo', short: 'AI' },
};

const QUESTION_SEEDS: QuestionSeed[] = [
  { id: 'q_01', title: 'Con trỏ trong C dùng để làm gì?', content: 'Em đọc slide vẫn chưa hình dung con trỏ khác biến thường chỗ nào. Ai cho em một ví dụ với mảng động là em hiểu ngay ạ.', courseId: 'crs_c', courseName: COURSES.crs_c.name, courseShortName: COURSES.crs_c.short, tags: ['con-tro'], author: 'usr_student_03', daysAgo: 12, hour: 9, votes: 14, views: 312, difficulty: 'medium' as const, attached: { id: 'doc_c_textbook', title: 'Giáo trình Lập trình C' } },
  { id: 'q_02', title: 'Viết thủ tục Quick sort đếm cặp nghịch thế', content: 'Bài tập đếm cặp nghịch thế dùng partition hoạt động đúng khi mảng có phần tử trùng không ạ?', courseId: 'crs_algo_adv', courseName: COURSES.crs_algo_adv.name, courseShortName: COURSES.crs_algo_adv.short, tags: ['sap-xep'], author: 'usr_student_02', daysAgo: 9, hour: 20, votes: 22, views: 540, difficulty: 'hard' as const },
  { id: 'q_03', title: 'Làm sao bỏ qua từ khoá LIKE có chứa dấu %?', content: 'Truy vấn tìm chuỗi "%" bị hiểu là wildcard thay vì ký tự thật. Em đã thử ESCAPE nhưng vẫn sai kết quả.', courseId: 'crs_db', courseName: COURSES.crs_db.name, courseShortName: COURSES.crs_db.short, tags: ['sql'], author: 'usr_student_05', daysAgo: 8, hour: 14, votes: 9, views: 205, difficulty: 'easy' as const, attached: { id: 'doc_db_slide_sql', title: 'Slide SQL cơ bản' } },
  { id: 'q_04', title: 'Đa hình Java: @Override hoạt động thế nào?', content: 'Nếu không ghi @Override thì lỗi gì xảy ra khi anh em rename method? Câu hỏi ôn giữa kỳ ạ.', courseId: 'crs_java', courseName: COURSES.crs_java.name, courseShortName: COURSES.crs_java.short, tags: ['oop'], author: 'usr_student_08', daysAgo: 7, hour: 11, votes: 17, views: 388, difficulty: 'medium' as const },
  { id: 'q_05', title: 'fetch lỗi CORS khi gọi API nội bộ', content: 'Em gọi API trường chạy trên localhost:5000 mà bị chặn CORS. Cách cấu hình header đúng là gì?', courseId: 'crs_web', courseName: COURSES.crs_web.name, courseShortName: COURSES.crs_web.short, tags: ['web'], author: 'usr_student_12', daysAgo: 6, hour: 16, votes: 11, views: 260, difficulty: 'easy' as const },
  { id: 'q_06', title: 'Deadlock: 4 điều kiện để xảy ra?', content: 'Slide ghi được 4 điều kiện nhưng ví dụ lớp em nắm chưa chặt. Ai giải thích ngắn gọn giúp em với ạ.', courseId: 'crs_os', courseName: COURSES.crs_os.name, courseShortName: COURSES.crs_os.short, tags: ['he-dieu-hanh'], author: 'usr_student_11', daysAgo: 5, hour: 10, votes: 13, views: 277, difficulty: 'medium' as const },
  { id: 'q_07', title: 'Pandas xử lý NaN khi nhóm dữ liệu', content: 'Khi groupby em muốn giữ các hàng NaN thay vì drop. Có tham số nào làm được không?', courseId: 'crs_py', courseName: COURSES.crs_py.name, courseShortName: COURSES.crs_py.short, tags: ['python'], author: 'usr_student_10', daysAgo: 4, hour: 21, votes: 7, views: 154, difficulty: 'easy' as const },
  { id: 'q_08', title: 'Chọn mô hình nào cho dữ liệu thiểu số?', content: 'Bộ dữ liệu lớp 1 chiếm 4%. SMOTETomek hay class_weight cho cây quyết định cho kết quả tốt hơn?', courseId: 'crs_ai', courseName: COURSES.crs_ai.name, courseShortName: COURSES.crs_ai.short, tags: ['ai'], author: 'usr_student_06', daysAgo: 3, hour: 15, votes: 26, views: 610, difficulty: 'hard' as const },
  { id: 'q_09', title: 'Cấp phát mảng động bị leak ở char **', content: 'Code của em giải phóng từng char* rồi free con trỏ mảng mà valgrind vẫn báo leak. Cho em hỏi ý nghĩa lỗi vẫn còn ạ.', courseId: 'crs_c', courseName: COURSES.crs_c.name, courseShortName: COURSES.crs_c.short, tags: ['con-tro'], author: 'usr_student_01', daysAgo: 3, hour: 9, votes: 6, views: 141, difficulty: 'medium' as const },
  { id: 'q_10', title: 'Sắp xếp theo mức độ ưu tiên đứng trước', content: 'Heap hay quickselect có phù hợp variant "chỉ sắp k phần tử lớn nhất"?', courseId: 'crs_dsa', courseName: COURSES.crs_dsa.name, courseShortName: COURSES.crs_dsa.short, tags: ['sap-xep'], author: 'usr_student_13', daysAgo: 2, hour: 22, votes: 8, views: 190, difficulty: 'medium' as const },
  { id: 'q_11', title: 'Chuẩn hoá 3NF: bảng nào gây trùng lặp?', content: 'Bài tập tách bảng trong slide CSDL: em chia theo 3NF nhưng vẫn còn một bảng trùng lặp dữ liệu. Đó là bảng nào ạ?', courseId: 'crs_db', courseName: COURSES.crs_db.name, courseShortName: COURSES.crs_db.short, tags: ['sql'], author: 'usr_student_01', daysAgo: 2, hour: 8, votes: 10, views: 230, difficulty: 'easy' as const },
  { id: 'q_12', title: 'Giao thức HTTP: PUT và PATCH khác nhau thế nào?', content: 'Em thấy PATCH chỉ đổi một trường còn PUT cản cả object. Sự khác biệt về an toàn/idempotent thế nào?', courseId: 'crs_web', courseName: COURSES.crs_web.name, courseShortName: COURSES.crs_web.short, tags: ['web'], author: 'usr_student_12', daysAgo: 1, hour: 19, votes: 5, views: 120, difficulty: 'easy' as const },
  { id: 'q_13', title: 'Swap bằng XOR có lợi gì không?', content: 'Thầy cô như hướng dẫn swap biến bằng bitwise tham thí mà theo em nguy hiểm?', courseId: 'crs_c', courseName: COURSES.crs_c.name, courseShortName: COURSES.crs_c.short, tags: ['con-tro'], author: 'usr_student_07', daysAgo: 1, hour: 23, votes: 4, views: 96, difficulty: 'easy' as const },
  { id: 'q_14', title: 'Cây AVL xoay đơn và kép khi nào?', content: 'Em phân biệt LL, RR, LR, RL nhưng xoay kép vẫn áp dụng sai trên đề mẫu. Ai có mẹo nhớ không ạ?', courseId: 'crs_dsa', courseName: COURSES.crs_dsa.name, courseShortName: COURSES.crs_dsa.short, tags: ['sap-xep'], author: 'usr_student_03', daysAgo: 1, hour: 13, votes: 12, views: 266, difficulty: 'hard' as const },
  { id: 'q_15', title: 'Mua đề giữa kỳ uy tín lớp khác', content: 'Ai cần đồ đề giữa kỳ CTDL&GT và giải chi tiết? Inbox nhanh nha.', courseId: 'crs_dsa', courseName: COURSES.crs_dsa.name, courseShortName: COURSES.crs_dsa.short, tags: ['sap-xep'], author: 'usr_student_07', daysAgo: 20, hour: 3, votes: 1, views: 88, difficulty: 'easy' as const },
  { id: 'q_16', title: 'Group by có WHERE hay HAVING?', content: 'Sự khác biệt giữa WHERE và HAVING trong SQL, câu nào lọc trước?', courseId: 'crs_db', courseName: COURSES.crs_db.name, courseShortName: COURSES.crs_db.short, tags: ['sql'], author: 'usr_student_05', daysAgo: 18, hour: 10, votes: 19, views: 421, difficulty: 'easy' as const },
  { id: 'q_17', title: 'Phân trang nên làm phía client hay server?', content: 'Pagination nên làm phía client hay server? Mỗi cách có điểm yếu gì ạ?', courseId: 'crs_web', courseName: COURSES.crs_web.name, courseShortName: COURSES.crs_web.short, tags: ['web'], author: 'usr_student_02', daysAgo: 17, hour: 20, votes: 14, views: 336, difficulty: 'medium' as const },
  { id: 'q_18', title: 'Tiến trình zombie có lệ tài nguyên không?', content: 'Zombie dừng ở Z nhưng còn giữ bảng mô tả tiến trình đúng không?', courseId: 'crs_os', courseName: COURSES.crs_os.name, courseShortName: COURSES.crs_os.short, tags: ['he-dieu-hanh'], author: 'usr_student_11', daysAgo: 16, hour: 15, votes: 9, views: 198, difficulty: 'medium' as const },
  { id: 'q_19', title: 'Kế thừa Java: Composition ưu trường hợp nào?', content: 'Hiệu ứng "is-a" so "has-a" khi cấu trúc một đồ án chấm điểm tự động?', courseId: 'crs_java', courseName: COURSES.crs_java.name, courseShortName: COURSES.crs_java.short, tags: ['oop'], author: 'usr_student_08', daysAgo: 15, hour: 11, votes: 16, views: 350, difficulty: 'medium' as const },
  { id: 'q_20', title: 'Matplotlib không hiện biểu đồ trên notebook mới', content: 'Có cần %matplotlib inline trên phiên bản jupyter hiện tại nữa không?', courseId: 'crs_py', courseName: COURSES.crs_py.name, courseShortName: COURSES.crs_py.short, tags: ['python'], author: 'usr_student_10', daysAgo: 14, hour: 22, votes: 6, views: 132, difficulty: 'easy' as const },
  { id: 'q_21', title: 'Chọn data model nào cho vài trăm triệu hàng?', content: 'Phân cụm bảng theo tháng có phải là xong chuyện phân đoạn đang cần ạ?', courseId: 'crs_db', courseName: COURSES.crs_db.name, courseShortName: COURSES.crs_db.short, tags: ['sql'], author: 'usr_student_06', daysAgo: 13, hour: 9, votes: 21, views: 480, difficulty: 'hard' as const },
  { id: 'q_22', title: 'Chấm điểm mô hình khi dữ liệu mất cân bằng', content: 'F1 macro hay Precision/Recall riêng phù hợp hơn khi một lớp chỉ chiếm 20 mẫu ạ?', courseId: 'crs_ai', courseName: COURSES.crs_ai.name, courseShortName: COURSES.crs_ai.short, tags: ['ai'], author: 'usr_student_09', daysAgo: 12, hour: 14, votes: 18, views: 402, difficulty: 'hard' as const },
  { id: 'q_23', title: 'scanf đọc cả dòng có khoảng trắng?', content: 'Có cách nào dùng scanf đọc luôn cả dòng có khoảng trắng không ạ?', courseId: 'crs_c', courseName: COURSES.crs_c.name, courseShortName: COURSES.crs_c.short, tags: ['con-tro'], author: 'usr_student_13', daysAgo: 11, hour: 8, votes: 5, views: 118, difficulty: 'easy' as const },
  { id: 'q_24', title: 'So sánh mảng và con trỏ trong C++', content: 'Em phân biệt std::vector và pointer thô: khi nào nên dùng loại nào?', courseId: 'crs_dsa', courseName: COURSES.crs_dsa.name, courseShortName: COURSES.crs_dsa.short, tags: ['con-tro'], author: 'usr_student_03', daysAgo: 10, hour: 16, votes: 11, views: 240, difficulty: 'medium' as const },
  { id: 'q_25', title: 'các bước kết nối Nginx tới Node.js', content: 'Cấu hình reverse proxy trên Nginx cho Node ạ. Chạy môi trường lab sẽ khó ra?', courseId: 'crs_web', courseName: COURSES.crs_web.name, courseShortName: COURSES.crs_web.short, tags: ['web'], author: 'usr_student_12', daysAgo: 9, hour: 19, votes: 8, views: 175, difficulty: 'medium' as const },
  { id: 'q_26', title: 'Scheduling: SRTF trên bảng thiết bị', content: 'Bài tính waiting time trong slide HĐH em ra 4.6 nhưng đáp án là 4.2 — sai ở đâu ạ?', courseId: 'crs_os', courseName: COURSES.crs_os.name, courseShortName: COURSES.crs_os.short, tags: ['he-dieu-hanh'], author: 'usr_student_11', daysAgo: 8, hour: 12, votes: 12, views: 264, difficulty: 'hard' as const },
  { id: 'q_27', title: 'Class diagram có nên chứa hàm static?', content: 'Có quy tắc nào để vẽ các hàm static trong sơ đồ lớp OOP không ạ?', courseId: 'crs_java', courseName: COURSES.crs_java.name, courseShortName: COURSES.crs_java.short, tags: ['oop'], author: 'usr_student_08', daysAgo: 7, hour: 17, votes: 7, views: 160, difficulty: 'easy' as const },
  { id: 'q_28', title: 'Cách cài đặt Python mà không phá hệ thống', content: 'venv với conda nên chọn cái nào cho đồ án phân tích dữ liệu ạ?', courseId: 'crs_py', courseName: COURSES.crs_py.name, courseShortName: COURSES.crs_py.short, tags: ['python'], author: 'usr_student_10', daysAgo: 6, hour: 20, votes: 10, views: 212, difficulty: 'easy' as const },
  { id: 'q_29', title: 'So sánh cây quyết định và k-NN', content: 'Chọn cây quyết định hay k-NN cho dataset 200 hàng, 8 đặc trưng? Mẫu mô hình nào phù hợp hơn ạ?', courseId: 'crs_ai', courseName: COURSES.crs_ai.name, courseShortName: COURSES.crs_ai.short, tags: ['ai'], author: 'usr_student_06', daysAgo: 5, hour: 14, votes: 15, views: 309, difficulty: 'medium' as const },
  { id: 'q_30', title: 'Duyệt cây nhị phân theo cấp dùng 1 hàng đợi', content: 'DFS duyệt trước có dễ hơn BFS cho bài này không? Câu hỏi ôn thi cuối kỳ ạ.', courseId: 'crs_dsa', courseName: COURSES.crs_dsa.name, courseShortName: COURSES.crs_dsa.short, tags: ['sap-xep'], author: 'usr_student_01', daysAgo: 4, hour: 10, votes: 9, views: 201, difficulty: 'medium' as const },
];

/* --------------------------------- ĐÁP ÁN --------------------------------- */

interface AnswerSeed {
  questionId: string;
  author: string;
  content: string;
  daysAgo: number;
  hour: number;
  votes: number;
  accepted?: boolean;
  teacherVerified?: boolean;
  isAiGenerated?: boolean;
  citations?: Array<{ documentId: string; title: string; pageNumber?: number; timeSeconds?: number }>;
  comments?: Array<{ author: string; content: string; daysAgo: number; hour: number; votes?: number }>;
}

const ANSWER_SEEDS: AnswerSeed[] = [
  {
    questionId: 'q_01', author: 'usr_teacher_01', votes: 9, daysAgo: 11, hour: 16, accepted: true, teacherVerified: true,
    content: 'Con trỏ là biến lưu **địa chỉ** của biến khác. Ví dụ mảng động: `int *arr = malloc(n * sizeof(int));` — thay đổi được vùng nhớ sau khi biên dịch, khác mảng tĩnh gắn sẵn kích thước. Khi `arr` không dùng nữa phải `free(arr)`.\n\nTham khảo trang 87–92 của giáo trình.',
    citations: [{ documentId: 'doc_c_textbook', title: 'Giáo trình Lập trình C', pageNumber: 87 }],
    comments: [
      { author: 'usr_student_03', content: 'Ồ vậy free rồi set null là đủ đúng không thầy?', daysAgo: 11, hour: 21, votes: 3 },
      { author: 'usr_teacher_01', content: 'Đúng rồi, hữu ích để tránh dùng lại con trỏ đã giải phóng (dangling).', daysAgo: 10, hour: 9, votes: 2 },
    ],
  },
  {
    questionId: 'q_01', author: 'usr_student_04', votes: 4, daysAgo: 11, hour: 11,
    content: 'Cách dễ nhớ: biến thường là "hộp chứa đồ", con trỏ là "giấy ghi địa chỉ hộp". Dùng hộp chính là truy cập để lấy địa chỉ trên giấy rồi mở hộp ạ.',
  },
  {
    questionId: 'q_02', author: 'usr_teacher_03', votes: 12, daysAgo: 9, hour: 21, teacherVerified: true,
    content: 'Quick sort chuẩn (Hoare) đếm đúng cả mảng có trùng: cặp bằng nhau nằm 2 phía pivot được đếm **một lần**. Nếu dùng Lomuto với phần tử trùng → đếm dư. Đề cuối kỳ năm ngoái có 1 test riêng cho case này.',
    citations: [{ documentId: 'doc_dsa_textbook', title: 'Giáo trình CTDL & GT', pageNumber: 214 }],
  },
  {
    questionId: 'q_03', author: 'usr_student_06', votes: 5, daysAgo: 7, hour: 10, accepted: true,
    content: 'Dùng `LIKE \'50\\%%\' ESCAPE \'\\\'` — ký tự `\\` biến `%` tiếp sau thành ký tự thường. Với MySQL cũng có thể dùng `\\%` mặc định.',
  },
  {
    questionId: 'q_04', author: 'usr_teacher_02', votes: 8, daysAgo: 6, hour: 15, accepted: true, teacherVerified: true,
    content: '`@Override` chỉ là **công cụ kiểm tra**: thiếu nó compiler không báo lỗi khi method không override thật, và polymorphism vẫn chạy. Nhưng khi rename method ở lớp cha, không có annotation thì chương trình im lặng tạo một method mới — bug rất khó lấy.',
  },
  {
    questionId: 'q_05', author: 'usr_student_09', votes: 4, daysAgo: 6, hour: 17,
    content: 'Server cần trả `Access-Control-Allow-Origin`. Trong dev dễ nhất là bật CORS ở Express: `app.use(cors())` hoặc proxy qua Vite/Next.',
  },
  {
    questionId: 'q_06', author: 'usr_teacher_04', votes: 7, daysAgo: 4, hour: 11, accepted: true, teacherVerified: true,
    content: '4 điều kiện đồng thời: **loại trừ lẫn nhau, giữ và chờ, không chiếm đoạt, chờ hình vòng** (circular wait). Bẻ được 1 điều kiện là không deadlock — đây là dữ kiện của bảng tóm tắt Deadlock ở trang 61.',
    citations: [{ documentId: 'doc_os_textbook', title: 'Giáo trình Hệ điều hành', pageNumber: 61 }],
  },
  {
    questionId: 'q_07', author: 'usr_student_02', votes: 3, daysAgo: 4, hour: 8, accepted: true,
    content: 'Không có tham số trực tiếp: phải `groupby(..., dropna=False)` (pandas ≥ 1.1) hoặc fill NaN bằng `.fillna(\'Không rõ\')` trước khi nhóm.',
  },
  {
    questionId: 'q_08', author: 'usr_teacher_03', votes: 15, daysAgo: 3, hour: 12, teacherVerified: true,
    content: 'Với dữ liệu lệch 4%: bắt đầu bằng **class_weight=\'balanced\'** (đơn giản, không thêm nhiễu). SMOTE chỉ dùng khi class_weight không đủ và **luôn đo bằng F1-macro + AUC-PR** trên tập giữ, tuyệt đối không SMOTE trước khi tách tập.',
  },
  {
    questionId: 'q_09', author: 'usr_student_04', votes: 2, daysAgo: 2, hour: 14,
    content: 'Lỗi thường: `free` từng `char*` nhưng bỏ sót con trỏ cuối khi mảng có phần tử `NULL` chen giữa. Gửi code lên nhé, hoặc chạy `valgrind --leak-check=full` để xem dòng bị mất.',
  },
  {
    questionId: 'q_11', author: 'usr_student_08', votes: 3, daysAgo: 1, hour: 20,
    content: 'Quy tắc nhanh: từng cột **không phải khóa** phải phụ thuộc "toàn bộ khóa". Em thử vẽ đồ thị phụ thuộc — ô nào vẽ trùng nghĩa là cứ chia bảng đó ra.',
    comments: [{ author: 'usr_student_01', content: 'Vẽ xong thấy bảng `phân công` là bảng gây trùng, cảm ơn bạn!', daysAgo: 1, hour: 22 }],
  },
  {
    questionId: 'q_14', author: 'usr_teacher_01', votes: 10, daysAgo: 1, hour: 15, accepted: true, teacherVerified: true,
    content: 'Mẹo nhớ: **LR/RL xoay 2 bước** (xoay con trước, xoay bản thân sau); **LL/RR chỉ xoay 1 bước**. Sau xoay luôn kiểm tra 2 điều: cây cân bằng và inorder vẫn có thứ tự tăng dần.',
  },
  {
    questionId: 'q_16', author: 'usr_student_06', votes: 9, daysAgo: 17, hour: 11, accepted: true,
    content: '`WHERE` lọc **hàng trước khi nhóm**, `HAVING` lọc **kết quả nhóm** sau `GROUP BY`. Lưu ý `HAVING` có thể dùng hàm tổng, `WHERE` thì không.',
  },
  {
    questionId: 'q_18', author: 'usr_teacher_04', votes: 5, daysAgo: 15, hour: 18, teacherVerified: true,
    content: 'Zombie còn giữ **entry bảng tiến trình** (PID, exit status) cho cha gọi `wait()`. Không chiếm CPU/bộ nhớ thực thi — nhưng "rác" meta này lắp đầy bảng tiến trình nếu cha không dọn.',
  },
  {
    questionId: 'q_21', author: 'usr_teacher_02', votes: 11, daysAgo: 12, hour: 16, teacherVerified: true,
    content: 'Phân đoạn theo **thời gian** (range partition theo tháng) là lựa chọn chuẩn cho 300 triệu hàng ghi nhật ký: truy vấn gần đây quét ít đoạn, xoá dữ liệu cũ = xoá cả đoạn. Tránh hash partition khi truy vấn gần luôn lọc theo khoảng thời gian.',
  },
  {
    questionId: 'q_24', author: 'usr_student_09', votes: 6, daysAgo: 9, hour: 21, accepted: true,
    content: 'Quy tắc thực dụng của em: dùng `std::vector` khi cần grow/shrink và an toàn bộ nhớ; dùng pointer thô + `new[]` chỉ khi bài giảng yêu cầu hoặc giao diện C buộc dùng.',
  },
];

function buildQuestion(seed: QuestionSeed): ForumQuestion {
  const answers = ANSWER_SEEDS.filter((item) => item.questionId === seed.id);
  const commentCount = answers.reduce((sum, item) => sum + (item.comments?.length ?? 0), 0);
  const hasAcceptedAnswer = answers.some((item) => item.accepted);
  const teacherVerified = answers.some((item) => item.teacherVerified);
  const createdAt = iso(seed.daysAgo, seed.hour);
  return {
    id: seed.id,
    title: seed.title,
    content: seed.content,
    courseId: seed.courseId,
    courseName: seed.courseName,
    courseShortName: seed.courseShortName,
    tags: seed.tags,
    author: authorOf(seed.author),
    createdAt,
    updatedAt: createdAt,
    voteCount: seed.votes,
    viewCount: seed.views,
    answerCount: answers.length,
    commentCount,
    hasAcceptedAnswer,
    teacherVerified,
    solved: hasAcceptedAnswer || teacherVerified,
    pinned: seed.pinned ?? seed.id === 'q_14',
    userVote: null,
    isBookmarked: false,
    attachedDocumentId: seed.attached?.id,
    attachedDocumentTitle: seed.attached?.title,
    hasAiSuggestedAnswer: seed.hasAiSuggestedAnswer ?? false,
    aiAnswerUsedCount: seed.aiAnswerUsedCount ?? 0,
    difficulty: seed.difficulty,
  };
}

export const mockForumQuestions: ForumQuestion[] = QUESTION_SEEDS.map(buildQuestion);

function buildAnswer(seed: AnswerSeed, index: number): ForumAnswer {
  const answerId = `as_${seed.questionId}_${index + 1}`;
  const comments: ForumComment[] = (seed.comments ?? []).map((item, commentIndex) => ({
    id: `cm_${answerId}_${commentIndex + 1}`,
    answerId,
    questionId: seed.questionId,
    content: item.content,
    author: authorOf(item.author),
    createdAt: iso(item.daysAgo, item.hour),
    voteCount: item.votes ?? 0,
  }));
  const createdAt = iso(seed.daysAgo, seed.hour);
  return {
    id: answerId,
    questionId: seed.questionId,
    content: seed.content,
    author: authorOf(seed.author),
    createdAt,
    updatedAt: comments.length > 0 ? comments[comments.length - 1]!.createdAt : createdAt,
    voteCount: seed.votes,
    isAccepted: seed.accepted ?? false,
    isAiGenerated: seed.isAiGenerated ?? false,
    isTeacherVerified: seed.teacherVerified ?? false,
    userVote: null,
    comments,
    citations: seed.citations,
  };
}

export const mockForumAnswers: ForumAnswer[] = ANSWER_SEEDS.map((seed, index) => buildAnswer(seed, index));

/* ------------------------------- PHIẾU VOTE ------------------------------- */

const VOTE_SEEDS: Array<[target: string, type: ForumVote['targetType'], voter: string, value: 1 | -1]> = [
  ['q_01', 'question', 'usr_student_05', 1],
  ['q_01', 'question', 'usr_student_06', 1],
  ['as_q_01_1', 'answer', 'usr_student_05', 1],
  ['as_q_02_1', 'answer', 'usr_student_13', 1],
  ['q_08', 'question', 'usr_student_02', 1],
  ['q_08', 'question', 'usr_student_09', 1],
  ['q_16', 'question', 'usr_student_03', 1],
  ['q_16', 'question', 'usr_student_10', 1],
  ['q_15', 'question', 'usr_student_02', -1],
  ['q_15', 'question', 'usr_student_06', -1],
  ['q_21', 'question', 'usr_student_04', 1],
  ['as_q_08_1', 'answer', 'usr_student_06', 1],
];

export const mockForumVotes: ForumVote[] = VOTE_SEEDS.map(([targetId, targetType, voterId, value], index) => ({
  id: `fv_${index + 1}`,
  targetId,
  targetType,
  voterId,
  value,
  createdAt: iso(Math.max(1, 20 - index), 12),
}));

/* ============================ NHÓM HỌC TẬP ============================ */

interface MemberSeed {
  user: string;
  role: 'leader' | 'member';
  joinedDaysAgo: number;
  weeklyMinutes: number;
  completedTasks: number;
  online?: boolean;
  matchScore?: number;
}

function buildMembers(seed: MemberSeed[], groupId: string) {
  return seed.map((item) => ({
    id: `gm_${groupId}_${item.user}`,
    user: authorOf(item.user),
    role: item.role,
    joinedAt: iso(item.joinedDaysAgo, 10),
    weeklyMinutes: item.weeklyMinutes,
    completedTasks: item.completedTasks,
    online: item.online ?? false,
    matchScore: item.matchScore,
  }));
}

export const mockStudyGroups: StudyGroup[] = [
  {
    id: 'grp_dsa_dh12',
    name: 'CTDL&GT DH12 — Chinh phục cuối kỳ',
    description: 'Nhóm học giải thuật hằng tuần: mỗi người trình bày 1 bài, chung 30 phút rà lỗi code.',
    courseId: 'crs_dsa',
    courseName: COURSES.crs_dsa.name,
    courseShortName: COURSES.crs_dsa.short,
    colorHex: '#2563eb',
    owner: authorOf('usr_student_04'),
    memberCount: 5,
    maxMembers: 8,
    level: 'intermediate',
    goal: 'Đạt A+ CTDL&GT, hoàn thành đồ án cây nhị phân',
    weeklyTargetMinutes: 240,
    members: buildMembers([
      { user: 'usr_student_04', role: 'leader', joinedDaysAgo: 60, weeklyMinutes: 265, completedTasks: 9, online: true },
      { user: 'usr_student_01', role: 'member', joinedDaysAgo: 45, weeklyMinutes: 180, completedTasks: 6, matchScore: 0.82 },
      { user: 'usr_student_02', role: 'member', joinedDaysAgo: 45, weeklyMinutes: 240, completedTasks: 8 },
      { user: 'usr_student_03', role: 'member', joinedDaysAgo: 38, weeklyMinutes: 150, completedTasks: 5 },
      { user: 'usr_student_13', role: 'member', joinedDaysAgo: 20, weeklyMinutes: 120, completedTasks: 3, matchScore: 0.77 },
    ], 'dsa'),
    isMember: true,
    isPending: false,
    visibility: 'public',
    createdAt: iso(62, 9),
    nextSessionAt: dayOffset(2, 19, 30).toISOString(),
    challenge: {
      id: 'ch_dsa_bst',
      title: 'Tuần cây nhị phân tìm kiếm',
      description: 'Ai hoàn thành trước 3 bài chuyển đổi BST được cộng XP cho cả nhóm.',
      target: 12,
      unit: 'bài code',
      current: 7,
      endsAt: dayOffset(4, 22).toISOString(),
      participants: 5,
      rewardXp: 60,
      joined: true,
    },
    unreadMessages: 2,
  },
  {
    id: 'grp_oop_java',
    name: 'OOP Java Bootcamp',
    description: 'Luyện thiết kế class + test JUnit hằng tuần với Julai reviewer cùng nhóm.',
    courseId: 'crs_java',
    courseName: COURSES.crs_java.name,
    courseShortName: COURSES.crs_java.short,
    colorHex: '#7c3aed',
    owner: authorOf('usr_teacher_01'),
    memberCount: 4,
    maxMembers: 10,
    level: 'intermediate',
    goal: 'Viết đồ án quản lý điểm đúng chuẩn SOLID',
    weeklyTargetMinutes: 180,
    members: buildMembers([
      { user: 'usr_teacher_01', role: 'leader', joinedDaysAgo: 90, weeklyMinutes: 60, completedTasks: 12 },
      { user: 'usr_student_08', role: 'member', joinedDaysAgo: 80, weeklyMinutes: 210, completedTasks: 10, online: true },
      { user: 'usr_student_12', role: 'member', joinedDaysAgo: 55, weeklyMinutes: 195, completedTasks: 8 },
      { user: 'usr_student_05', role: 'member', joinedDaysAgo: 40, weeklyMinutes: 130, completedTasks: 5 },
    ], 'oop'),
    isMember: false,
    isPending: false,
    visibility: 'public',
    createdAt: iso(92, 14),
    unreadMessages: 0,
  },
  {
    id: 'grp_web_dh13',
    name: 'Web & API REST (DH13)',
    description: 'Xây cloneTodo bằng React + fetch; mỗi tuần code review chéo bên nhóm.',
    courseId: 'crs_web',
    courseName: COURSES.crs_web.name,
    courseShortName: COURSES.crs_web.short,
    colorHex: '#0d9488',
    owner: authorOf('usr_student_12'),
    memberCount: 3,
    maxMembers: 6,
    level: 'beginner',
    goal: 'Nộp đồ án web chạy được trước hạn',
    weeklyTargetMinutes: 150,
    members: buildMembers([
      { user: 'usr_student_12', role: 'leader', joinedDaysAgo: 30, weeklyMinutes: 170, completedTasks: 6 },
      { user: 'usr_student_09', role: 'member', joinedDaysAgo: 26, weeklyMinutes: 140, completedTasks: 4 },
      { user: 'usr_student_02', role: 'member', joinedDaysAgo: 18, weeklyMinutes: 105, completedTasks: 3 },
    ], 'web'),
    isMember: false,
    isPending: false,
    visibility: 'public',
    createdAt: iso(31, 20),
    unreadMessages: 5,
  },
  {
    id: 'grp_ai_python',
    name: 'AI từ đầu — cùng học Python',
    description: 'Nền Python → NumPy/Pandas → cây quyết định; chia sẻ notebook hằng tuần.',
    courseId: 'crs_ai',
    courseName: COURSES.crs_ai.name,
    courseShortName: COURSES.crs_ai.short,
    colorHex: '#0891b2',
    owner: authorOf('usr_student_06'),
    memberCount: 4,
    maxMembers: 8,
    level: 'mixed',
    goal: 'Tự tay làm model phân lớp với dữ liệu thật',
    weeklyTargetMinutes: 200,
    members: buildMembers([
      { user: 'usr_student_06', role: 'leader', joinedDaysAgo: 50, weeklyMinutes: 260, completedTasks: 11, online: true },
      { user: 'usr_student_10', role: 'member', joinedDaysAgo: 44, weeklyMinutes: 225, completedTasks: 9, matchScore: 0.71 },
      { user: 'usr_student_09', role: 'member', joinedDaysAgo: 31, weeklyMinutes: 160, completedTasks: 6 },
      { user: 'usr_student_01', role: 'member', joinedDaysAgo: 12, weeklyMinutes: 95, completedTasks: 2, matchScore: 0.64 },
    ], 'ai'),
    isMember: true,
    isPending: false,
    visibility: 'public',
    createdAt: iso(51, 15),
    challenge: {
      id: 'ch_ai_notebook',
      title: 'Thử thách 14 ngày notebook AI',
      description: 'Mỗi ngày hoàn thành một notebook bài tập, nhóm ăn mừng bằng huy hiệu "Người học AI".',
      target: 14,
      unit: 'ngày',
      current: 9,
      endsAt: dayOffset(5, 23).toISOString(),
      participants: 8,
      rewardXp: 80,
      joined: true,
    },
    unreadMessages: 1,
  },
  {
    id: 'grp_sql_dh14',
    name: 'SQL Ninjas (DH14)',
    description: 'Farm 20 bài truy vấn mỗi tuần; cửa sổ window function dành cho tháng 12.',
    courseId: 'crs_db',
    courseName: COURSES.crs_db.name,
    courseShortName: COURSES.crs_db.short,
    colorHex: '#f59e0b',
    owner: authorOf('usr_student_05'),
    memberCount: 3,
    maxMembers: 6,
    level: 'advanced',
    goal: 'Giải hết đề SQL của 3 năm gần nhất',
    weeklyTargetMinutes: 160,
    members: buildMembers([
      { user: 'usr_student_05', role: 'leader', joinedDaysAgo: 24, weeklyMinutes: 185, completedTasks: 7 },
      { user: 'usr_student_10', role: 'member', joinedDaysAgo: 20, weeklyMinutes: 150, completedTasks: 6 },
      { user: 'usr_student_03', role: 'member', joinedDaysAgo: 15, weeklyMinutes: 110, completedTasks: 4 },
    ], 'sql'),
    isMember: false,
    isPending: false,
    visibility: 'public',
    createdAt: iso(25, 8),
    unreadMessages: 0,
  },
  {
    id: 'grp_ctf_dh15',
    name: 'CTF mới tới (DH15)',
    description: 'Nhóm kín, cùng giải 2 bài web + crypto mỗi tuần và cùng viết write-up.',
    courseId: 'crs_net',
    courseName: COURSES.crs_net.name,
    courseShortName: COURSES.crs_net.short,
    colorHex: '#e11d48',
    owner: authorOf('usr_student_13'),
    memberCount: 2,
    maxMembers: 6,
    level: 'beginner',
    goal: 'Vào top 20 giải CTF sinh viên thành phố',
    weeklyTargetMinutes: 120,
    members: buildMembers([
      { user: 'usr_student_13', role: 'leader', joinedDaysAgo: 10, weeklyMinutes: 140, completedTasks: 2 },
      { user: 'usr_student_11', role: 'member', joinedDaysAgo: 8, weeklyMinutes: 90, completedTasks: 1 },
    ], 'ctf'),
    isMember: false,
    isPending: true,
    visibility: 'private',
    createdAt: iso(11, 18),
    unreadMessages: 0,
  },
];

export const mockGroupMessages: GroupMessage[] = [
  { id: 'gmd_1', groupId: 'grp_dsa_dh12', author: authorOf('usr_student_04'), content: 'Tối thứ tư 19:30 họp data structure đồ án, ai rảnh cùng ghé nhé.', createdAt: iso(2, 21), mentions: [] },
  { id: 'gmd_2', groupId: 'grp_dsa_dh12', author: authorOf('usr_student_03'), content: 'Mình đã nộp bài BST xoay kép, nhờ ai review giúp phần xoay RL.', createdAt: iso(1, 22), attachments: [{ name: 'bst-rotations.png', url: '/mock/bst-rotations.png', type: 'image' }] },
  { id: 'gmd_3', groupId: 'grp_dsa_dh12', author: authorOf('usr_student_13'), content: 'Tuần này đủ 12 bài cho thử thách nhóm chưa mọi người?', createdAt: iso(1, 9) },
  { id: 'gmd_4', groupId: 'grp_oop_java', author: authorOf('usr_teacher_01'), content: 'Tuần này tập trung phần test JUnit của lớp `QuảnLýĐiểm`. Ai chưa nộp nhắc mình trong Bài thẩm định nhé.', createdAt: iso(3, 10) },
  { id: 'gmd_5', groupId: 'grp_ai_python', author: authorOf('usr_student_06'), content: 'Khôp notebook ngày 9 ở bước chuẩn hoá dữ liệu — đã fix, các bạn pull lại.', createdAt: iso(1, 20) },
  { id: 'gmd_6', groupId: 'grp_ai_python', author: authorOf('usr_student_10'), content: 'Cùng ăn mừng 9/14 ngày thử thách rồi! Còn 5 ngày nữa thôi.', createdAt: iso(1, 12) },
  { id: 'gmd_7', groupId: 'grp_web_dh13', author: authorOf('usr_student_12'), content: 'Code review chéo: mình sẽ feedback phần fetch API của Bảo trước 22 giờ.', createdAt: iso(2, 15) },
  { id: 'gmd_8', groupId: 'grp_sql_dh14', author: authorOf('usr_student_05'), content: 'Window function tuần này: RANK vs DENSE_RANK — ai tìm được bài ví dụ hay thì chia sẻ.', createdAt: iso(4, 13) },
];

/* ============================ ĐÓNG GÓP TÀI LIỆU ============================ */

export const mockContributions: Contribution[] = [
  {
    id: 'ctr_os_summary',
    documentId: 'doc_com_os_summary',
    title: 'Tóm tắt Hệ điều hành — chương Tiến trình',
    description: 'Bản tóm tắt 8 trang: trạng thái tiến trình, scheduling, deadlock với ví dụ tự chấm.',
    courseId: 'crs_os',
    courseName: COURSES.crs_os.name,
    contributor: authorOf('usr_student_04'),
    resourceType: 'pdf',
    fileUrl: '/mock/doc_com_os_summary.pdf',
    status: 'approved',
    reviewedBy: authorOf('usr_teacher_01'),
    reviewedAt: iso(30, 10),
    averageRating: 4.6,
    ratingCount: 12,
    downloadCount: 87,
    createdAt: iso(35, 9),
    reportedCount: 0,
    tags: ['he-dieu-hanh', 'tóm tắt'],
  },
  {
    id: 'ctr_net_lab',
    documentId: 'doc_com_net_lab',
    title: 'Lab cấu hình VLAN cơ bản (mạng máy tính)',
    description: 'Hướng dẫn từng bước trên Packet Tracer, kèm ảnh chụp mỗi bước và file bài lab.',
    courseId: 'crs_net',
    courseName: COURSES.crs_net.name,
    contributor: authorOf('usr_student_09'),
    resourceType: 'docx',
    fileUrl: '/mock/doc_com_net_lab.docx',
    status: 'approved',
    reviewedBy: authorOf('usr_teacher_04'),
    reviewedAt: iso(21, 16),
    averageRating: 4.2,
    ratingCount: 7,
    downloadCount: 43,
    createdAt: iso(26, 14),
    reportedCount: 0,
    tags: ['mạng', 'lab'],
  },
  {
    id: 'ctr_sql_views',
    documentId: 'ctr_sql_views_doc',
    title: 'Ghi chú VIEW và quyền truy cập trong SQL',
    description: 'So sánh view thường và materialized view, kèm ví dụ phân quyền.',
    courseId: 'crs_db',
    courseName: COURSES.crs_db.name,
    contributor: authorOf('usr_student_01'),
    resourceType: 'note',
    status: 'pending',
    averageRating: 0,
    ratingCount: 0,
    downloadCount: 0,
    createdAt: iso(2, 15),
    reportedCount: 0,
    tags: ['sql'],
  },
  {
    id: 'ctr_dsa_notes',
    documentId: 'doc_my_pdf_dsa_notes',
    title: 'Ghi chú CTDL&GT — cây cân bằng AVL',
    description: 'Ghi chú trực quan xoay đơn/kép ở cây AVL, kèm 8 bài tập có lời giải.',
    courseId: 'crs_dsa',
    courseName: COURSES.crs_dsa.name,
    contributor: authorOf('usr_student_02'),
    resourceType: 'pdf',
    fileUrl: '/mock/doc_my_pdf_dsa_notes.pdf',
    status: 'revision-requested',
    reviewNote: 'Chỉnh lại ví dụ xoay LR — bước 2 thiếu phép tính độ cân bằng.',
    reviewedBy: authorOf('usr_teacher_01'),
    reviewedAt: iso(6, 11),
    averageRating: 0,
    ratingCount: 0,
    downloadCount: 0,
    createdAt: iso(9, 13),
    reportedCount: 0,
    tags: ['sap-xep', 'avl'],
  },
  {
    id: 'ctr_web_react',
    documentId: 'doc_my_yt_react',
    title: 'Video React cơ bản (đóng góp)',
    description: 'Video 45 phút giới thiệu component/props/state cho bạn mới bắt đầu.',
    courseId: 'crs_web',
    courseName: COURSES.crs_web.name,
    contributor: authorOf('usr_student_12'),
    resourceType: 'video',
    externalUrl: 'https://www.youtube.com/watch?v=demo-vàalid-react',
    status: 'approved',
    reviewedBy: authorOf('usr_teacher_03'),
    reviewedAt: iso(12, 9),
    averageRating: 4.0,
    ratingCount: 5,
    downloadCount: 61,
    createdAt: iso(15, 19),
    reportedCount: 0,
    tags: ['web', 'react'],
  },
  {
    id: 'ctr_py_cheatsheet',
    documentId: 'ctr_py_cheatsheet_doc',
    title: 'Cheat sheet Pandas 1 trang',
    description: 'Bảng tóm tắt 30 hàm Pandas nhiều dùng nhất khi làm bài tập منه.',
    courseId: 'crs_py',
    courseName: COURSES.crs_py.name,
    contributor: authorOf('usr_student_10'),
    resourceType: 'pdf',
    status: 'pending',
    averageRating: 0,
    ratingCount: 0,
    downloadCount: 0,
    createdAt: iso(1, 22),
    reportedCount: 0,
    tags: ['python', 'pandas'],
  },
  {
    id: 'ctr_exam_leak',
    documentId: 'ctr_exam_leak_doc',
    title: 'Đề giữa kỳ CTDL&GT — kèm đáp án chi tiết',
    description: 'Ai cần đề giữa kỳ và đáp án? Download nhanh kẻo hết.',
    courseId: 'crs_dsa',
    courseName: COURSES.crs_dsa.name,
    contributor: authorOf('usr_student_07'),
    resourceType: 'pdf',
    status: 'rejected',
    reviewNote: 'Vi phạm quyền riêng tư học thuật: đề chưa phát hành công khai.',
    reviewedBy: authorOf('usr_teacher_01'),
    reviewedAt: iso(19, 8),
    averageRating: 1.5,
    ratingCount: 6,
    downloadCount: 24,
    createdAt: iso(21, 3),
    reportedCount: 3,
    tags: ['sap-xep'],
  },
];

/* ============================ BÁO CÁO VI PHẠM ============================ */

export const mockModerationReports: ReportItem[] = [
  {
    targetId: 'q_15',
    targetType: 'forum-question',
    reason: 'spam',
    description: 'Bài rao "mua đề" vi phạm quy định học thuật của diễn đàn.',
    id: 'rep_01',
    reporter: authorOf('usr_student_02'),
    targetTitle: 'Mua đề giữa kỳ uy tín lớp khác',
    createdAt: iso(19, 7),
    status: 'new',
  },
  {
    targetId: 'ctr_exam_leak',
    targetType: 'contribution',
    reason: 'copyright',
    description: 'Đề thi chưa phát hành bị đăng công khai trước giờ thi.',
    id: 'rep_02',
    reporter: authorOf('usr_student_06'),
    targetTitle: 'Đề giữa kỳ CTDL&GT — kèm đáp án chi tiết',
    createdAt: iso(20, 9),
    status: 'resolved',
    handledBy: 'TS. Nguyễn Thị Hồng Nhung',
    resolutionNote: 'Đã từ chối đóng góp và cảnh báo tài khoản đăng tải.',
  },
];

/** Đếm nhanh số câu hỏi có đáp án dùng được cho kênh diễn đàn (ai-router mốc 3) */
export function usableForumAnswerCount(): number {
  return mockForumQuestions.filter(
    (question) => question.hasAcceptedAnswer || question.teacherVerified,
  ).length;
}
