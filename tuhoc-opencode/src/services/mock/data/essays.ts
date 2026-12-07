import { classFromStudentCode } from '@/lib/school';
import type { Essay, EssayAiFeedback, EssaySubmission, ID, Rubric, RubricCriterion } from '@/types';
import { dayOffset } from '../mock-utils';

/**
 * **Đề tự luận + bảng tiêu chí + bài nộp mẫu** (mốc 5, mục 5).
 *
 * Nguyên tắc của mốc 5 vẫn giữ nguyên: việc tự kiểm tra (độ dài, bố cục, từ khoá,
 * trích dẫn) là **miễn phí và thuần** (`lib/essay-precheck.ts`), còn phản hồi theo
 * rubric do AI đề xuất là **tốn 1 lượt AI** và chỉ mang tính **tham khảo**; điểm
 * chính thức do giảng viên chốt.
 *
 * Bài nộp mẫu thuộc về các sinh viên cùng khoa (dữ liệu mô phỏng) để hàng đợi duyệt
 * của giảng viên có sẵn việc; **sinh viên đang đăng nhập bắt đầu với 0 bài nộp**.
 */

/* =============================== SINH VIÊN CÙNG KHOA =============================== */

export interface EssayPeer {
  id: ID;
  name: string;
  code: string;
}

export const mockEssayPeers: EssayPeer[] = [
  { id: 'usr_student_2300010', name: 'Nguyễn Thị Hồng', code: '2300010' },
  { id: 'usr_student_2300042', name: 'Trần Quốc Bảo', code: '2300042' },
  { id: 'usr_student_2300115', name: 'Lê Minh Châu', code: '2300115' },
  { id: 'usr_student_2400207', name: 'Phạm Đức Huy', code: '2400207' },
];

/** Lớp suy ra từ mã sinh viên (nguồn sự thật duy nhất: `lib/school.ts`) */
export function classNameOfStudentCode(code: string): string {
  return classFromStudentCode(code) ?? 'DH12-CNTT';
}

/* ================================= TIỆN ÍCH ================================= */

function criterion(
  id: ID,
  name: string,
  description: string,
  maxPoints: number,
  weight: number,
): RubricCriterion {
  return { id, name, description, maxPoints, weight };
}

function buildRubric(assignmentId: ID, title: string, criteria: RubricCriterion[]): Rubric {
  return {
    id: `rub_${assignmentId}`,
    assignmentId,
    title,
    criteria,
    maxScore: criteria.reduce((sum, item) => sum + item.maxPoints, 0),
  };
}

const TEACHER_NAME = 'TS. Nguyễn Thị Hồng Nhung';

/* ================================ BẢNG TIÊU CHÍ ================================ */

const rubricOs: RubricCriterion[] = [
  criterion('ess_os_01_c1', 'Hiểu khái niệm', 'Phân biệt đúng tiến trình và luồng, nêu đúng trạng thái.', 3, 0.3),
  criterion('ess_os_01_c2', 'Phân tích kỹ thuật', 'So sánh chi phí chuyển ngữ cảnh và chia sẻ tài nguyên.', 3, 0.3),
  criterion('ess_os_01_c3', 'Ví dụ minh hoạ', 'Có ví dụ code hoặc tình huống cụ thể, chính xác.', 2, 0.2),
  criterion('ess_os_01_c4', 'Trình bày & trích dẫn', 'Bố cục rõ ràng, có trích dẫn tài liệu tham khảo.', 2, 0.2),
];

const rubricNet: RubricCriterion[] = [
  criterion('ess_net_01_c1', 'Kiến thức mô hình', 'Trình bày đúng 7 tầng OSI và 4 tầng TCP/IP.', 3, 0.3),
  criterion('ess_net_01_c2', 'Ánh xạ tầng', 'Chỉ rõ tầng nào của OSI gộp vào tầng nào của TCP/IP.', 3, 0.3),
  criterion('ess_net_01_c3', 'Liên hệ thực tế', 'Gắn với ví dụ truyền dữ liệu thực tế (HTTP, TCP, IP).', 2, 0.2),
  criterion('ess_net_01_c4', 'Trình bày & trích dẫn', 'Bố cục rõ ràng, có trích dẫn tài liệu tham khảo.', 2, 0.2),
];

const rubricDb: RubricCriterion[] = [
  criterion('ess_db_01_c1', 'Khái niệm chuẩn hoá', 'Giải thích đúng phụ thuộc hàm và khoá.', 3, 0.3),
  criterion('ess_db_01_c2', 'Quy trình 3NF', 'Trình bày đúng các bước chuẩn hoá lên 3NF.', 3, 0.3),
  criterion('ess_db_01_c3', 'Ví dụ bảng dữ liệu', 'Có ví dụ bảng và bước tách bảng cụ thể.', 2, 0.2),
  criterion('ess_db_01_c4', 'Trình bày & trích dẫn', 'Bố cục rõ ràng, có trích dẫn tài liệu tham khảo.', 2, 0.2),
];

const rubricDsa: RubricCriterion[] = [
  criterion('ess_dsa_01_c1', 'Phân tích độ phức tạp', 'Nêu đúng độ phức tạp thời gian của từng thuật toán.', 3, 0.3),
  criterion('ess_dsa_01_c2', 'So sánh có căn cứ', 'So sánh dựa trên số phép so sánh và số lần hoán đổi.', 3, 0.3),
  criterion('ess_dsa_01_c3', 'Ví dụ minh hoạ', 'Có ví dụ mô phỏng và bảng so sánh.', 2, 0.2),
  criterion('ess_dsa_01_c4', 'Trình bày & trích dẫn', 'Bố cục rõ ràng, có trích dẫn tài liệu tham khảo.', 2, 0.2),
];

const rubricWeb: RubricCriterion[] = [
  criterion('ess_web_01_c1', 'Thiết kế endpoint', 'Liệt kê đủ endpoint REST với đúng phương thức HTTP.', 3, 0.3),
  criterion('ess_web_01_c2', 'Mã trạng thái', 'Dùng đúng mã trạng thái cho từng tình huống.', 3, 0.3),
  criterion('ess_web_01_c3', 'Ví dụ request/response', 'Có ví dụ JSON cụ thể.', 2, 0.2),
  criterion('ess_web_01_c4', 'Trình bày & trích dẫn', 'Bố cục rõ ràng, có trích dẫn tài liệu tham khảo.', 2, 0.2),
];

export const mockRubrics: Rubric[] = [
  buildRubric('ess_os_01', 'Tiêu chí chấm bài quản lý tiến trình', rubricOs),
  buildRubric('ess_net_01', 'Tiêu chí chấm bài mô hình OSI & TCP/IP', rubricNet),
  buildRubric('ess_db_01', 'Tiêu chí chấm bài chuẩn hoá dữ liệu', rubricDb),
  buildRubric('ess_dsa_01', 'Tiêu chí chấm bài so sánh thuật toán sắp xếp', rubricDsa),
  buildRubric('ess_web_01', 'Tiêu chí chấm bài thiết kế REST API', rubricWeb),
];

/* =================================== ĐỀ BÀI =================================== */

export const mockEssays: Essay[] = [
  {
    id: 'ess_os_01',
    title: 'Phân tích quản lý tiến trình và luồng trong hệ điều hành',
    description: `Trình bày sự khác nhau giữa **tiến trình (process)** và **luồng (thread)** trong hệ điều hành.\n\nYêu cầu:\n1. Nêu khái niệm và trạng thái của tiến trình.\n2. So sánh chi phí tạo, chuyển ngữ cảnh và chia sẻ tài nguyên giữa hai mô hình.\n3. Lấy ví dụ minh hoạ (có thể kèm đoạn code giả lập).`,
    courseId: 'crs_os',
    courseName: 'Hệ điều hành',
    courseShortName: 'HĐH',
    chapterId: 'ch_os_2',
    chapterTitle: 'Chương 2. Tiến trình và luồng',
    conceptId: 'cpt_os_process',
    rubricId: 'rub_ess_os_01',
    rubric: rubricOs,
    wordLimitMin: 180,
    wordLimitMax: 700,
    requiredKeywords: ['tiến trình', 'luồng', 'chuyển ngữ cảnh'],
    minReferences: 2,
    requiredSections: ['mở bài', 'ví dụ code', 'kết luận'],
    materials: [
      { title: 'Bài giảng Chương 2 - Tiến trình', kind: 'document', documentId: 'doc_os_ch2_drive' },
      { title: 'Điều phối tiến trình (video)', kind: 'document', documentId: 'doc_os_ch2_slide' },
    ],
    dueDate: dayOffset(10, 23, 59).toISOString(),
    maxScore: 10,
    allowAiFeedback: true,
    maxSubmissions: 3,
    status: 'open',
    createdBy: 'teacher',
    createdByName: TEACHER_NAME,
    publishedAt: dayOffset(-12).toISOString(),
  },
  {
    id: 'ess_net_01',
    title: 'So sánh mô hình OSI và TCP/IP',
    description: `So sánh mô hình tham chiếu **OSI** (7 tầng) với **TCP/IP** (4 tầng).\n\nYêu cầu nêu rõ:\n1. Chức năng của từng tầng.\n2. Sự ánh xạ giữa hai mô hình.\n3. Vì sao trong thực tế TCP/IP được dùng phổ biến hơn.`,
    courseId: 'crs_net',
    courseName: 'Mạng máy tính',
    courseShortName: 'Mạng MT',
    chapterId: 'ch_net_1',
    chapterTitle: 'Chương 1. Tổng quan về mạng',
    conceptId: 'cpt_net_osi',
    rubricId: 'rub_ess_net_01',
    rubric: rubricNet,
    wordLimitMin: 160,
    wordLimitMax: 600,
    requiredKeywords: ['OSI', 'TCP/IP', 'tầng'],
    minReferences: 2,
    requiredSections: ['mở bài', 'kết luận'],
    materials: [{ title: 'Bài giảng Chương 1 - Mô hình mạng', kind: 'document', documentId: 'doc_net_ch1_slide' }],
    dueDate: dayOffset(5, 23, 59).toISOString(),
    maxScore: 10,
    allowAiFeedback: true,
    maxSubmissions: 3,
    status: 'open',
    createdBy: 'teacher',
    createdByName: TEACHER_NAME,
    publishedAt: dayOffset(-9).toISOString(),
  },
  {
    id: 'ess_db_01',
    title: 'Chuẩn hoá cơ sở dữ liệu lên dạng chuẩn 3NF',
    description: `Cho một bảng dữ liệu chưa chuẩn hoá (chứa dữ liệu trùng lặp). Hãy trình bày quy trình chuẩn hoá bảng đó lên **dạng chuẩn 3NF**.\n\nYêu cầu: nêu phụ thuộc hàm, khoá, các bước tách bảng và giải thích lợi ích đạt được.`,
    courseId: 'crs_db',
    courseName: 'Cơ sở dữ liệu',
    courseShortName: 'CSDL',
    chapterId: 'ch_db_4',
    chapterTitle: 'Chương 4. Chuẩn hoá dữ liệu',
    conceptId: 'cpt_db_normalization',
    rubricId: 'rub_ess_db_01',
    rubric: rubricDb,
    wordLimitMin: 180,
    wordLimitMax: 700,
    requiredKeywords: ['phụ thuộc hàm', '3NF', 'khoá'],
    minReferences: 2,
    requiredSections: ['mở bài', 'kết luận'],
    materials: [{ title: 'Bài giảng Chương 4 - Chuẩn hoá', kind: 'document', documentId: 'doc_db_ch4_drive' }],
    dueDate: dayOffset(14, 23, 59).toISOString(),
    maxScore: 10,
    allowAiFeedback: true,
    maxSubmissions: 3,
    status: 'open',
    createdBy: 'teacher',
    createdByName: TEACHER_NAME,
    publishedAt: dayOffset(-7).toISOString(),
  },
  {
    id: 'ess_dsa_01',
    title: 'So sánh độ phức tạp các thuật toán sắp xếp',
    description: `So sánh các thuật toán sắp xếp: **nổi bọt**, **chèn**, **nhanh (quick sort)** và **trộn (merge sort)**.\n\nYêu cầu:\n1. Nêu độ phức tạp thời gian tốt nhất, trung bình, xấu nhất.\n2. Nhận xét trường hợp nên dùng từng thuật toán.\n3. Đưa ví dụ minh hoạ và bảng so sánh.`,
    courseId: 'crs_dsa',
    courseName: 'Cấu trúc dữ liệu và Giải thuật',
    courseShortName: 'CTDL & GT',
    chapterId: 'ch_dsa_6',
    chapterTitle: 'Chương 6. Sắp xếp và tìm kiếm',
    conceptId: 'cpt_dsa_sort_search',
    rubricId: 'rub_ess_dsa_01',
    rubric: rubricDsa,
    wordLimitMin: 200,
    wordLimitMax: 800,
    requiredKeywords: ['độ phức tạp', 'quick sort', 'merge sort'],
    minReferences: 2,
    requiredSections: ['mở bài', 'ví dụ code', 'kết luận'],
    materials: [{ title: 'Slide Chương 6 - Sắp xếp', kind: 'document', documentId: 'doc_dsa_ch6_slide' }],
    dueDate: dayOffset(20, 23, 59).toISOString(),
    maxScore: 10,
    allowAiFeedback: true,
    maxSubmissions: 3,
    status: 'open',
    createdBy: 'teacher',
    createdByName: TEACHER_NAME,
    publishedAt: dayOffset(-4).toISOString(),
  },
  {
    id: 'ess_web_01',
    title: 'Thiết kế REST API cho ứng dụng học tập',
    description: `Thiết kế **REST API** cho chức năng luyện code của ứng dụng học tập.\n\nYêu cầu:\n1. Liệt kê endpoint cho bài code, bài nộp và chấm bài.\n2. Dùng đúng phương thức HTTP và mã trạng thái.\n3. Có ví dụ request/response dạng JSON.`,
    courseId: 'crs_web',
    courseName: 'Lập trình Web',
    courseShortName: 'Web',
    chapterId: 'ch_web_7',
    chapterTitle: 'Chương 7. REST API',
    conceptId: 'cpt_web_rest_api',
    rubricId: 'rub_ess_web_01',
    rubric: rubricWeb,
    wordLimitMin: 160,
    wordLimitMax: 600,
    requiredKeywords: ['REST', 'endpoint', 'mã trạng thái'],
    minReferences: 2,
    requiredSections: ['mở bài', 'kết luận'],
    materials: [{ title: 'Tài liệu REST API', kind: 'document', documentId: 'doc_web_ch7_drive' }],
    dueDate: dayOffset(7, 23, 59).toISOString(),
    maxScore: 10,
    allowAiFeedback: true,
    maxSubmissions: 3,
    status: 'open',
    createdBy: 'teacher',
    createdByName: TEACHER_NAME,
    publishedAt: dayOffset(-6).toISOString(),
  },
];

export function findMockEssay(id: ID): Essay | undefined {
  return mockEssays.find((essay) => essay.id === id);
}

/* =============================== BÀI NỘP MẪU =============================== */

const CONTENT_OS = `**Mở bài.** Tiến trình và luồng là hai đơn vị thực thi trung tâm của hệ điều hành hiện đại. Hiểu rõ khác biệt giữa chúng giúp lập trình viên chọn đúng mô hình lập trình song song [1].

**Khái niệm.** Tiến trình là một chương trình đang thực thi, sở hữu không gian địa chỉ riêng, bao gồm các trạng thái new, ready, running, waiting và terminated. Luồng là đơn vị thực thi nhỏ hơn nằm trong tiến trình, chia sẻ vùng nhớ và tài nguyên với các luồng khác cùng tiến trình.

**So sánh.** Tạo tiến trình tốn kém hơn tạo luồng vì phải cấp phát không gian địa chỉ mới. Khi chuyển ngữ cảnh giữa hai tiến trình, hệ điều hành phải đổi bảng trang và xoá TLB; giữa hai luồng cùng tiến trình thì chi phí này nhỏ hơn nhiều. Đổi lại, lỗi ở một luồng có thể làm sập cả tiến trình, nên mức độ cô lập của tiến trình cao hơn.

**Ví dụ code minh hoạ.** Đoạn mã dưới đây tính tổng một mảng lớn bằng hai luồng:

    int tong = 0;
    for (int i = 0; i < n; i++)
        tong += a[i];

Nếu tách mảng thành hai nửa và cho hai luồng cùng cộng vào biến chung thì phải dùng khoá để tránh tranh chấp dữ liệu.

**Kết luận.** Tiến trình cho mức cô lập cao, luồng cho hiệu năng tốt hơn nhờ chia sẻ bộ nhớ. Lựa chọn mô hình phụ thuộc vào yêu cầu về an toàn dữ liệu và chi phí chuyển ngữ cảnh.

**Tài liệu tham khảo**

[1] Silberschatz, A. (2018). *Operating System Concepts*. Wiley.
[2] Tanenbaum, A. S. (2015). *Modern Operating Systems*. Pearson.`;

const CONTENT_NET = `**Mở bài.** Mô hình OSI và TCP/IP là hai cách tiếp cận kinh điển để phân tầng giao thức mạng, giúp việc thiết kế và gỡ lỗi trở nên có hệ thống [1].

**Nội dung.** OSI gồm bảy tầng: vật lý, liên kết dữ liệu, mạng, vận chuyển, phiên, trình diễn và ứng dụng. TCP/IP gộp lại thành bốn tầng: giao tiếp mạng, liên mạng, vận chuyển và ứng dụng. Tầng phiên và trình diễn của OSI được đưa vào tầng ứng dụng của TCP/IP, còn tầng vật lý và liên kết dữ liệu gộp thành tầng giao tiếp mạng.

**Ánh xạ và thực tế.** Khi trình duyệt tải một trang, HTTP nằm ở tầng ứng dụng, TCP đảm nhiệm tầng vận chuyển, IP định tuyến ở tầng liên mạng. TCP/IP được dùng phổ biến vì ra đời gắn với thực tiễn ARPANET, ít tầng hơn nên triển khai đơn giản, và bộ giao thức đi kèm đã được cài đặt sẵn trong mọi hệ điều hành.

**Kết luận.** OSI hữu ích như mô hình tham chiếu khi giảng dạy và phân tích, còn TCP/IP là mô hình được hiện thực hoá trong thực tế. Nắm được ánh xạ giữa hai mô hình giúp đọc tài liệu mạng chính xác hơn.

**Tài liệu tham khảo**

[1] Kurose, J. (2021). *Computer Networking: A Top-Down Approach*. Pearson.
[2] Forouzan, B. (2017). *Data Communications and Networking*. McGraw-Hill.`;

const CONTENT_DB = `**Mở bài.** Chuẩn hoá là quá trình tổ chức lại các bảng dữ liệu nhằm giảm trùng lặp và tránh dị thường khi cập nhật [1].

**Khái niệm.** Trong một bảng chưa chuẩn hoá, mỗi phụ thuộc hàm thể hiện quan hệ giữa các thuộc tính; khoá chính xác định duy nhất một hàng. Ví dụ bảng "Điểm" lưu cả mã sinh viên, tên sinh viên và tên môn học sẽ lặp lại tên sinh viên ở mọi môn.

**Quy trình lên 3NF.** Trước tiên đưa bảng về 1NF bằng cách loại bỏ thuộc tính đa trị. Tiếp theo đạt 2NF bằng cách tách các thuộc tính phụ thuộc vào một phần của khoá ghép. Cuối cùng loại bỏ phụ thuộc bắc cầu để đạt 3NF: tách "Sinh viên" (mã, tên, lớp) và "Điểm" (mã sinh viên, mã môn, điểm) thành hai bảng riêng.

**Lợi ích.** Sau khi chuẩn hoá, việc sửa tên sinh viên chỉ cần một lần cập nhật, không còn nguy cơ dữ liệu mâu thuẫn giữa các hàng. Đổi lại, truy vấn cần nhiều phép nối hơn nên phải cân nhắc khi tối ưu hiệu năng đọc.

**Kết luận.** Chuẩn hoá lên 3NF là bước bắt buộc để có lược đồ quan hệ trong sáng, là nền tảng trước khi nghĩ tới phi chuẩn hoá phục vụ hiệu năng.

**Tài liệu tham khảo**

[1] Elmasri, R. (2016). *Fundamentals of Database Systems*. Pearson.
[2] Silberschatz, A. (2019). *Database System Concepts*. McGraw-Hill.`;

function feedbackOf(essay: Essay, scores: Array<[ID, number, string]>, summary: string, strengths: string[], improvements: string[]): EssayAiFeedback {
  return {
    id: `fb_${essay.id}`,
    submissionId: '',
    summary,
    strengths,
    improvements,
    rubricScores: scores.map(([criterionId, points, comment]) => ({ criterionId, points, comment })),
    overallScore: scores.reduce((sum, [, points]) => sum + points, 0),
    suggestions: essay.materials.slice(0, 2).map((material) => ({
      title: material.title,
      detail: `Xem lại "${material.title}" để bổ sung dẫn chứng cho phần phân tích.`,
      documentId: material.documentId,
    })),
    plagiarismRisk: 0.08,
    fromCache: false,
    tokensUsed: 720,
    billed: true,
    quotaRemaining: 17,
    createdAt: dayOffset(-2, 20, 15).toISOString(),
  };
}

const submissions: EssaySubmission[] = [];

/* --------------------------------- Peer 1: chờ chấm --------------------------------- */
{
  const essay = mockEssays[0]!;
  const peer = mockEssayPeers[0]!;
  submissions.push({
    id: 'sub_ess_01',
    assignmentId: essay.id,
    assignmentTitle: essay.title,
    courseId: essay.courseId,
    courseName: essay.courseName,
    userId: peer.id,
    userName: peer.name,
    version: 1,
    content: CONTENT_OS,
    wordCount: 268,
    attachments: [
      {
        id: 'att_ess_01',
        name: 'phan-tich-tien-trinh.pdf',
        sizeKb: 412,
        kind: 'pdf',
        url: '/sample/de-cuong-mon-hoc.pdf',
        uploadedAt: dayOffset(-3, 21, 5).toISOString(),
      },
    ],
    precheck: undefined,
    submittedAt: dayOffset(-3, 21, 10).toISOString(),
    updatedAt: dayOffset(-3, 21, 10).toISOString(),
    status: 'submitted',
    maxScore: essay.maxScore,
    rubricScores: [],
    teacherAdjusted: false,
    gradeHistory: [],
    reopened: false,
  });
}

/* ------------------------- Peer 2: AI đã đề xuất điểm ------------------------- */
{
  const essay = mockEssays[1]!;
  const peer = mockEssayPeers[1]!;
  const feedback = feedbackOf(
    essay,
    [
      ['ess_net_01_c1', 2.5, 'Trình bày đủ bảy tầng nhưng chưa nêu chức năng tầng vật lý.'],
      ['ess_net_01_c2', 3, 'Ánh xạ giữa hai mô hình chính xác, có dẫn chứng.'],
      ['ess_net_01_c3', 2, 'Ví dụ truyền dữ liệu HTTP/TCP/IP rõ ràng.'],
      ['ess_net_01_c4', 1.5, 'Cần thêm một trích dẫn học thuật nữa.'],
    ],
    'Bài làm đủ ý và có ví dụ thực tế; cần bổ sung chức năng tầng vật lý và thêm trích dẫn.',
    ['Ánh xạ tầng chính xác', 'Ví dụ truyền dữ liệu sát thực tế'],
    ['Bổ sung chức năng tầng vật lý', 'Thêm ít nhất một trích dẫn học thuật'],
  );
  feedback.submissionId = 'sub_ess_02';
  submissions.push({
    id: 'sub_ess_02',
    assignmentId: essay.id,
    assignmentTitle: essay.title,
    courseId: essay.courseId,
    courseName: essay.courseName,
    userId: peer.id,
    userName: peer.name,
    version: 1,
    content: CONTENT_NET,
    wordCount: 232,
    attachments: [],
    submittedAt: dayOffset(-2, 20, 10).toISOString(),
    updatedAt: dayOffset(-2, 20, 10).toISOString(),
    status: 'ai-graded',
    maxScore: essay.maxScore,
    rubricScores: [],
    aiFeedback: feedback,
    teacherAdjusted: false,
    gradeHistory: [
      {
        id: 'rev_ess_02_ai',
        submissionId: 'sub_ess_02',
        kind: 'ai',
        rubricScores: feedback.rubricScores,
        totalScore: feedback.overallScore,
        comment: feedback.summary,
        byName: 'Trợ lý AI',
        at: feedback.createdAt,
      },
    ],
    reopened: false,
  });
}

/* ---------------------------- Peer 3: đã chốt điểm ---------------------------- */
{
  const essay = mockEssays[2]!;
  const peer = mockEssayPeers[2]!;
  const rubricScores = [
    { criterionId: 'ess_db_01_c1', points: 3, comment: 'Nêu đúng phụ thuộc hàm và khoá.' },
    { criterionId: 'ess_db_01_c2', points: 2.5, comment: 'Quy trình 3NF đúng, phần 2NF còn sơ lược.' },
    { criterionId: 'ess_db_01_c3', points: 2, comment: 'Ví dụ tách bảng cụ thể, dễ hiểu.' },
    { criterionId: 'ess_db_01_c4', points: 1.5, comment: 'Trình bày tốt, thiếu một trích dẫn.' },
  ];
  submissions.push({
    id: 'sub_ess_03',
    assignmentId: essay.id,
    assignmentTitle: essay.title,
    courseId: essay.courseId,
    courseName: essay.courseName,
    userId: peer.id,
    userName: peer.name,
    version: 2,
    content: CONTENT_DB,
    wordCount: 244,
    attachments: [],
    submittedAt: dayOffset(-5, 19, 40).toISOString(),
    updatedAt: dayOffset(-5, 19, 40).toISOString(),
    status: 'graded',
    score: 9,
    maxScore: essay.maxScore,
    rubricScores,
    overallComment: 'Bài làm chắc kiến thức, cần chú ý trình bày bước 2NF chi tiết hơn.',
    gradedByName: TEACHER_NAME,
    gradedAt: dayOffset(-1, 9, 20).toISOString(),
    teacherAdjusted: true,
    gradeHistory: [
      {
        id: 'rev_ess_03_ai',
        submissionId: 'sub_ess_03',
        kind: 'ai',
        rubricScores: rubricScores.map((item) => ({ ...item, points: Math.max(0, item.points - 0.5) })),
        totalScore: 7.5,
        comment: 'Điểm tham khảo do AI đề xuất.',
        byName: 'Trợ lý AI',
        at: dayOffset(-4, 10, 0).toISOString(),
      },
      {
        id: 'rev_ess_03_teacher',
        submissionId: 'sub_ess_03',
        kind: 'teacher',
        rubricScores,
        totalScore: 9,
        comment: 'Điều chỉnh tăng do phần ví dụ tách bảng rất tốt.',
        byName: TEACHER_NAME,
        at: dayOffset(-1, 9, 15).toISOString(),
      },
      {
        id: 'rev_ess_03_final',
        submissionId: 'sub_ess_03',
        kind: 'final',
        rubricScores,
        totalScore: 9,
        comment: 'Chốt điểm chính thức.',
        byName: TEACHER_NAME,
        at: dayOffset(-1, 9, 20).toISOString(),
      },
    ],
    reopened: false,
  });
}

/* --------------------------- Peer 4: chờ chấm (bản 2) --------------------------- */
{
  const essay = mockEssays[0]!;
  const peer = mockEssayPeers[3]!;
  submissions.push({
    id: 'sub_ess_04',
    assignmentId: essay.id,
    assignmentTitle: essay.title,
    courseId: essay.courseId,
    courseName: essay.courseName,
    userId: peer.id,
    userName: peer.name,
    version: 2,
    content: CONTENT_OS,
    wordCount: 251,
    attachments: [],
    submittedAt: dayOffset(-1, 22, 30).toISOString(),
    updatedAt: dayOffset(-1, 22, 30).toISOString(),
    status: 'submitted',
    maxScore: essay.maxScore,
    rubricScores: [],
    teacherAdjusted: false,
    gradeHistory: [],
    reopened: false,
  });
}

export const mockEssaySubmissions: EssaySubmission[] = submissions;

export function findMockEssaySubmission(id: ID): EssaySubmission | undefined {
  return mockEssaySubmissions.find((submission) => submission.id === id);
}
