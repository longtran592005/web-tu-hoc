import type { Chapter, Course, EnrolledCourse, Major, Semester } from '@/types';
import { dayOffset } from '../mock-utils';
import { FACULTIES, MAJORS } from '@/lib/school';

export const mockMajors: Major[] = MAJORS.map((m) => {
  const fac = FACULTIES.find((f) => f.id === m.facultyId);
  return {
    id: m.id,
    code: m.code,
    name: m.nameVi,
    description: `Ngành ${m.nameVi} (${m.code}) trực thuộc ${fac?.nameVi ?? ''}.`,
    totalCredits: m.totalCredits ?? 140,
    courseIds: m.code === 'CNTT'
      ? ['crs_c', 'crs_dsa', 'crs_db', 'crs_java', 'crs_web', 'crs_os', 'crs_net', 'crs_py', 'crs_ai', 'crs_algo_adv', 'crs_se']
      : [],
  };
});

const currentSemesterStart = dayOffset(-56);
const currentSemesterEnd = dayOffset(62);

export const mockSemesters: Semester[] = [
  {
    id: 'sem_2025_2',
    code: 'HK2-2025',
    name: 'Học kỳ 2, năm học 2025 - 2026',
    startDate: dayOffset(-340).toISOString(),
    endDate: dayOffset(-150).toISOString(),
    isCurrent: false,
  },
  {
    id: 'sem_2026_1',
    code: 'HK1-2026',
    name: 'Học kỳ 1, năm học 2026 - 2027',
    startDate: currentSemesterStart.toISOString(),
    endDate: currentSemesterEnd.toISOString(),
    isCurrent: true,
  },
  {
    id: 'sem_2026_2',
    code: 'HK2-2026',
    name: 'Học kỳ 2, năm học 2026 - 2027',
    startDate: dayOffset(70).toISOString(),
    endDate: dayOffset(260).toISOString(),
    isCurrent: false,
  },
];

export const CURRENT_SEMESTER_ID = 'sem_2026_1';

interface CourseSeed {
  id: string;
  code: string;
  name: string;
  shortName: string;
  description: string;
  credits: number;
  majorId: string;
  majorName: string;
  colorHex: string;
  icon: string;
  teacherIds: string[];
  chapterCount: number;
  documentCount: number;
  studentCount: number;
  selfRatedDifficulty: number;
  tags: string[];
}

const courseSeeds: CourseSeed[] = [
  {
    id: 'crs_dsa',
    code: 'INT2203',
    name: 'Cấu trúc dữ liệu và Giải thuật',
    shortName: 'CTDL & GT',
    description:
      'Phân tích độ phức tạp, danh sách liên kết, ngăn xếp, hàng đợi, cây, bảng băm, đồ thị và các thuật toán sắp xếp, tìm kiếm.',
    credits: 4,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#2563eb',
    icon: 'binary',
    teacherIds: ['usr_teacher_01'],
    chapterCount: 7,
    documentCount: 24,
    studentCount: 186,
    selfRatedDifficulty: 4.3,
    tags: ['Thuật toán', 'Cấu trúc dữ liệu', 'Độ phức tạp', 'Đồ thị'],
  },
  {
    id: 'crs_db',
    code: 'INT2211',
    name: 'Cơ sở dữ liệu',
    shortName: 'CSDL',
    description:
      'Mô hình quan hệ, đại số quan hệ, SQL, chuẩn hoá, giao dịch, chỉ mục, tối ưu truy vấn và thiết kế cơ sở dữ liệu.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#7c3aed',
    icon: 'database',
    teacherIds: ['usr_teacher_01'],
    chapterCount: 6,
    documentCount: 21,
    studentCount: 210,
    selfRatedDifficulty: 3.4,
    tags: ['SQL', 'Chuẩn hoá', 'Giao dịch', 'Chỉ mục'],
  },
  {
    id: 'crs_net',
    code: 'INT2210',
    name: 'Mạng máy tính',
    shortName: 'Mạng MT',
    description:
      'Mô hình OSI và TCP/IP, tầng ứng dụng, giao vận, mạng, liên kết; định tuyến, địa chỉ IP, socket và an toàn mạng.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#0891b2',
    icon: 'network',
    teacherIds: ['usr_teacher_03'],
    chapterCount: 6,
    documentCount: 18,
    studentCount: 168,
    selfRatedDifficulty: 3.8,
    tags: ['TCP/IP', 'Định tuyến', 'Socket', 'Bảo mật mạng'],
  },
  {
    id: 'crs_os',
    code: 'INT2204',
    name: 'Hệ điều hành',
    shortName: 'HĐH',
    description:
      'Tiến trình và luồng, định thời CPU, đồng bộ hoá, bế tắc, quản lý bộ nhớ, bộ nhớ ảo, hệ thống tập tin và nhập xuất.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#db2777',
    icon: 'cpu',
    teacherIds: ['usr_teacher_02'],
    chapterCount: 5,
    documentCount: 16,
    studentCount: 152,
    selfRatedDifficulty: 4.1,
    tags: ['Tiến trình', 'Định thời', 'Bế tắc', 'Bộ nhớ ảo'],
  },
  {
    id: 'crs_c',
    code: 'INT2201',
    name: 'Lập trình C',
    shortName: 'Lập trình C',
    description: 'Cú pháp C nâng cao, con trỏ, mảng, chuỗi, struct, cấp phát động, tệp và kỹ thuật gỡ lỗi.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#0d9488',
    icon: 'file-code-2',
    teacherIds: ['usr_teacher_02'],
    chapterCount: 6,
    documentCount: 19,
    studentCount: 195,
    selfRatedDifficulty: 3.6,
    tags: ['Con trỏ', 'Cấp phát động', 'Struct', 'Gỡ lỗi'],
  },
  {
    id: 'crs_java',
    code: 'INT2202',
    name: 'Lập trình hướng đối tượng (Java)',
    shortName: 'OOP Java',
    description:
      'Lớp và đối tượng, kế thừa, đa hình, lớp trừu tượng, giao diện, collection, ngoại lệ, đa luồng và JDBC.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#ea580c',
    icon: 'coffee',
    teacherIds: ['usr_teacher_02'],
    chapterCount: 6,
    documentCount: 17,
    studentCount: 178,
    selfRatedDifficulty: 3.2,
    tags: ['OOP', 'Kế thừa', 'Đa hình', 'Collection'],
  },
  {
    id: 'crs_web',
    code: 'INT2213',
    name: 'Lập trình Web',
    shortName: 'Web',
    description: 'HTML, CSS, JavaScript, DOM, HTTP, REST API, React, xác thực, triển khai và bảo mật web.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#4f46e5',
    icon: 'globe',
    teacherIds: ['usr_teacher_03'],
    chapterCount: 6,
    documentCount: 20,
    studentCount: 230,
    selfRatedDifficulty: 3.1,
    tags: ['JavaScript', 'React', 'REST API', 'Xác thực'],
  },
  {
    id: 'crs_py',
    code: 'INT2209',
    name: 'Lập trình Python',
    shortName: 'Python',
    description: 'Cú pháp Python, cấu trúc dữ liệu, module, xử lý tệp, NumPy, pandas, trực quan hoá và scripting.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#16a34a',
    icon: 'terminal',
    teacherIds: ['usr_teacher_04'],
    chapterCount: 5,
    documentCount: 15,
    studentCount: 205,
    selfRatedDifficulty: 2.8,
    tags: ['Python', 'pandas', 'NumPy', 'Xử lý dữ liệu'],
  },
  {
    id: 'crs_ai',
    code: 'INT2216',
    name: 'Trí tuệ nhân tạo',
    shortName: 'AI',
    description:
      'Tìm kiếm và tối ưu, logic mệnh đề, học máy cơ bản, mạng nơ-ron, xử lý ngôn ngữ tự nhiên và đạo đức AI.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#9333ea',
    icon: 'brain-circuit',
    teacherIds: ['usr_teacher_04'],
    chapterCount: 6,
    documentCount: 14,
    studentCount: 142,
    selfRatedDifficulty: 4.5,
    tags: ['Học máy', 'Tìm kiếm', 'Nơ-ron', 'NLP'],
  },
  {
    id: 'crs_algo_adv',
    code: 'INT3210',
    name: 'Giải thuật nâng cao',
    shortName: 'GT nâng cao',
    description: 'Quy hoạch động nâng cao, luồng cực đại, thuật toán tham lam, xấp xỉ và tính toán song song.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#b45309',
    icon: 'git-branch',
    teacherIds: ['usr_teacher_01'],
    chapterCount: 5,
    documentCount: 11,
    studentCount: 96,
    selfRatedDifficulty: 4.7,
    tags: ['Quy hoạch động', 'Luồng', 'Tham lam'],
  },
  {
    id: 'crs_se',
    code: 'INT2214',
    name: 'Kỹ thuật phần mềm',
    shortName: 'KTPM',
    description: 'Vòng đời phát triển, yêu cầu, thiết kế, kiểm thử, quản lý phiên bản và quy trình Agile/Scrum.',
    credits: 3,
    majorId: 'maj_cntt',
    majorName: 'Công nghệ thông tin',
    colorHex: '#0284c7',
    icon: 'workflow',
    teacherIds: ['usr_teacher_01'],
    chapterCount: 5,
    documentCount: 12,
    studentCount: 176,
    selfRatedDifficulty: 2.6,
    tags: ['Agile', 'Kiểm thử', 'Thiết kế hệ thống'],
  },
];

export const mockCourses: Course[] = courseSeeds.map((seed, index) => ({
  id: seed.id,
  code: seed.code,
  name: seed.name,
  shortName: seed.shortName,
  description: seed.description,
  credits: seed.credits,
  semesterId: index === 9 ? 'sem_2026_2' : CURRENT_SEMESTER_ID,
  semesterName: index === 9 ? 'Học kỳ 2, năm học 2026 - 2027' : 'Học kỳ 1, năm học 2026 - 2027',
  majorId: seed.majorId,
  majorName: seed.majorName,
  colorHex: seed.colorHex,
  icon: seed.icon,
  teacherIds: seed.teacherIds,
  chapterCount: seed.chapterCount,
  documentCount: seed.documentCount,
  studentCount: seed.studentCount,
  selfRatedDifficulty: seed.selfRatedDifficulty,
  tags: seed.tags,
}));

interface ChapterSeed {
  courseId: string;
  title: string;
  description: string;
  expectedMinutes: number;
  documentCount: number;
}

const chapterSeeds: Record<string, ChapterSeed[]> = {
  crs_dsa: [
    { courseId: 'crs_dsa', title: 'Tổng quan và phân tích độ phức tạp', description: 'Ký hiệu O lớn, phân tích trường hợp xấu nhất và trung bình.', expectedMinutes: 120, documentCount: 4 },
    { courseId: 'crs_dsa', title: 'Danh sách liên kết và ngăn xếp, hàng đợi', description: 'Danh sách liên kết đơn, đôi, vòng; stack và queue cùng ứng dụng.', expectedMinutes: 150, documentCount: 4 },
    { courseId: 'crs_dsa', title: 'Cây và cây nhị phân tìm kiếm', description: 'Duyệt cây, BST, cây cân bằng AVL và cây đỏ đen.', expectedMinutes: 180, documentCount: 4 },
    { courseId: 'crs_dsa', title: 'Bảng băm và tập hợp', description: 'Hàm băm, xử lý va chạm, bảng băm động và ứng dụng.', expectedMinutes: 90, documentCount: 3 },
    { courseId: 'crs_dsa', title: 'Đồ thị và thuật toán đồ thị', description: 'Biểu diễn đồ thị, BFS, DFS, Dijkstra, MST.', expectedMinutes: 200, documentCount: 4 },
    { courseId: 'crs_dsa', title: 'Sắp xếp và tìm kiếm', description: 'Sắp xếp nổi bọt, chèn, nhanh, trộn, vun đống và tìm kiếm nhị phân.', expectedMinutes: 160, documentCount: 3 },
    { courseId: 'crs_dsa', title: 'Quy hoạch động', description: 'Nguyên lý tối ưu, ghi nhớ và các bài toán kinh điển.', expectedMinutes: 180, documentCount: 2 },
  ],
  crs_db: [
    { courseId: 'crs_db', title: 'Tổng quan hệ cơ sở dữ liệu', description: 'Kiến trúc DBMS, mô hình dữ liệu, lược đồ và khoá.', expectedMinutes: 100, documentCount: 4 },
    { courseId: 'crs_db', title: 'Mô hình quan hệ và đại số quan hệ', description: 'Quan hệ, phép chọn, chiếu, kết nối và biểu thức quan hệ.', expectedMinutes: 140, documentCount: 4 },
    { courseId: 'crs_db', title: 'Ngôn ngữ SQL', description: 'DDL, DML, truy vấn lồng, gom nhóm và cửa sổ dữ liệu.', expectedMinutes: 200, documentCount: 5 },
    { courseId: 'crs_db', title: 'Chuẩn hoá dữ liệu', description: 'Phụ thuộc hàm, 1NF đến BCNF và phân rã không mất thông tin.', expectedMinutes: 150, documentCount: 3 },
    { courseId: 'crs_db', title: 'Giao dịch và điều khiển đồng thời', description: 'ACID, khoá, mức cô lập và deadlock.', expectedMinutes: 130, documentCount: 3 },
    { courseId: 'crs_db', title: 'Chỉ mục và tối ưu truy vấn', description: 'B-cây, hash index, kế hoạch thực thi và tinh chỉnh.', expectedMinutes: 120, documentCount: 2 },
  ],
  crs_net: [
    { courseId: 'crs_net', title: 'Tổng quan mạng máy tính', description: 'Mô hình OSI, TCP/IP, phân loại mạng và thiết bị mạng.', expectedMinutes: 110, documentCount: 3 },
    { courseId: 'crs_net', title: 'Tầng ứng dụng', description: 'HTTP, DNS, SMTP, FTP và kiến trúc client - server.', expectedMinutes: 130, documentCount: 3 },
    { courseId: 'crs_net', title: 'Tầng giao vận', description: 'TCP, UDP, điều khiển tắc nghẽn và thiết lập kết nối.', expectedMinutes: 160, documentCount: 3 },
    { courseId: 'crs_net', title: 'Tầng mạng', description: 'IPv4, IPv6, subnetting, định tuyến và giao thức OSPF, BGP.', expectedMinutes: 180, documentCount: 4 },
    { courseId: 'crs_net', title: 'Tầng liên kết và mạng cục bộ', description: 'Ethernet, ARP, chuyển mạch, VLAN và mạng không dây.', expectedMinutes: 140, documentCount: 3 },
    { courseId: 'crs_net', title: 'An toàn mạng', description: 'TLS, tường lửa, phát hiện xâm nhập và tấn công phổ biến.', expectedMinutes: 120, documentCount: 2 },
  ],
  crs_os: [
    { courseId: 'crs_os', title: 'Tổng quan hệ điều hành', description: 'Cấu trúc hệ điều hành, lời gọi hệ thống và nhân.', expectedMinutes: 100, documentCount: 3 },
    { courseId: 'crs_os', title: 'Tiến trình và luồng', description: 'Trạng thái tiến trình, chuyển ngữ cảnh, luồng và mô hình đa luồng.', expectedMinutes: 150, documentCount: 4 },
    { courseId: 'crs_os', title: 'Định thời CPU và đồng bộ hoá', description: 'FCFS, SJF, Round Robin, semaphore và monitor.', expectedMinutes: 170, documentCount: 4 },
    { courseId: 'crs_os', title: 'Bế tắc và quản lý bộ nhớ', description: 'Bốn điều kiện bế tắc, phân trang, phân đoạn và bộ nhớ ảo.', expectedMinutes: 160, documentCount: 3 },
    { courseId: 'crs_os', title: 'Hệ thống tập tin và nhập xuất', description: 'Cấu trúc tập tin, FAT, inode, đĩa và lập lịch đĩa.', expectedMinutes: 140, documentCount: 2 },
  ],
  crs_c: [
    { courseId: 'crs_c', title: 'Giới thiệu và cú pháp cơ bản', description: 'Biên dịch, kiểu dữ liệu, toán tử và luồng điều khiển.', expectedMinutes: 110, documentCount: 4 },
    { courseId: 'crs_c', title: 'Hàm và đệ quy', description: 'Khai báo hàm, phạm vi, truyền tham số và đệ quy.', expectedMinutes: 130, documentCount: 3 },
    { courseId: 'crs_c', title: 'Mảng, chuỗi và con trỏ', description: 'Quan hệ mảng - con trỏ, số học con trỏ và xử lý chuỗi.', expectedMinutes: 170, documentCount: 4 },
    { courseId: 'crs_c', title: 'Struct và cấp phát động', description: 'struct, union, malloc, realloc và quản lý bộ nhớ.', expectedMinutes: 150, documentCount: 4 },
    { courseId: 'crs_c', title: 'Tệp và tiền xử lý', description: 'Đọc ghi tệp nhị phân, macro và biên dịch nhiều tệp.', expectedMinutes: 120, documentCount: 2 },
    { courseId: 'crs_c', title: 'Gỡ lỗi và kỹ thuật tốt', description: 'GDB, valgrind, kiểm tra bộ nhớ và phong cách mã.', expectedMinutes: 100, documentCount: 2 },
  ],
  crs_java: [
    { courseId: 'crs_java', title: 'Lớp và đối tượng', description: 'Thuộc tính, phương thức, constructor và đóng gói.', expectedMinutes: 120, documentCount: 3 },
    { courseId: 'crs_java', title: 'Kế thừa và đa hình', description: 'Kế thừa, ghi đè, nạp chồng, abstract và interface.', expectedMinutes: 150, documentCount: 3 },
    { courseId: 'crs_java', title: 'Collection và Generic', description: 'List, Set, Map, iterator, generic và so sánh đối tượng.', expectedMinutes: 140, documentCount: 3 },
    { courseId: 'crs_java', title: 'Xử lý ngoại lệ và I/O', description: 'try-catch, ngoại lệ tuỳ biến, luồng tệp và tuần tự hoá.', expectedMinutes: 120, documentCount: 3 },
    { courseId: 'crs_java', title: 'Đa luồng', description: 'Thread, Runnable, đồng bộ hoá và ExecutorService.', expectedMinutes: 150, documentCount: 3 },
    { courseId: 'crs_java', title: 'JDBC và mẫu thiết kế', description: 'Kết nối CSDL, DAO, Singleton, Factory và MVC.', expectedMinutes: 130, documentCount: 2 },
  ],
  crs_web: [
    { courseId: 'crs_web', title: 'HTML và cấu trúc trang', description: 'Thẻ ngữ nghĩa, form, accessibility và SEO cơ bản.', expectedMinutes: 100, documentCount: 4 },
    { courseId: 'crs_web', title: 'CSS và bố cục hiện đại', description: 'Flexbox, Grid, responsive và biến CSS.', expectedMinutes: 130, documentCount: 4 },
    { courseId: 'crs_web', title: 'JavaScript và DOM', description: 'Kiểu dữ liệu, hàm, sự kiện, DOM và fetch API.', expectedMinutes: 170, documentCount: 4 },
    { courseId: 'crs_web', title: 'React và thành phần', description: 'props, state, hooks, quản lý trạng thái và định tuyến.', expectedMinutes: 190, documentCount: 4 },
    { courseId: 'crs_web', title: 'REST API và xác thực', description: 'Thiết kế API, JWT, cookie, CORS và bảo mật.', expectedMinutes: 160, documentCount: 3 },
    { courseId: 'crs_web', title: 'Triển khai và tối ưu', description: 'Build, CDN, caching, đo hiệu năng và CI/CD.', expectedMinutes: 120, documentCount: 1 },
  ],
  crs_py: [
    { courseId: 'crs_py', title: 'Cú pháp và cấu trúc dữ liệu', description: 'list, dict, set, tuple, comprehension và hàm.', expectedMinutes: 110, documentCount: 4 },
    { courseId: 'crs_py', title: 'Module, tệp và ngoại lệ', description: 'Package, virtualenv, đọc ghi tệp và xử lý lỗi.', expectedMinutes: 120, documentCount: 3 },
    { courseId: 'crs_py', title: 'Lập trình hướng đối tượng trong Python', description: 'class, kế thừa, dunder method và dataclass.', expectedMinutes: 130, documentCount: 3 },
    { courseId: 'crs_py', title: 'NumPy và pandas', description: 'Mảng, vector hoá, DataFrame, gom nhóm và làm sạch dữ liệu.', expectedMinutes: 170, documentCount: 3 },
    { courseId: 'crs_py', title: 'Trực quan hoá và scripting', description: 'matplotlib, seaborn, tự động hoá tác vụ và xử lý API.', expectedMinutes: 140, documentCount: 2 },
  ],
  crs_ai: [
    { courseId: 'crs_ai', title: 'Tổng quan trí tuệ nhân tạo', description: 'Lịch sử, tác tử, môi trường và phân loại bài toán.', expectedMinutes: 100, documentCount: 3 },
    { courseId: 'crs_ai', title: 'Tìm kiếm và tối ưu', description: 'Tìm kiếm mù, heuristic, A*, leo đồi và tìm kiếm cục bộ.', expectedMinutes: 170, documentCount: 3 },
    { courseId: 'crs_ai', title: 'Logic và biểu diễn tri thức', description: 'Logic mệnh đề, vị từ, suy diễn và biểu diễn tri thức.', expectedMinutes: 150, documentCount: 2 },
    { courseId: 'crs_ai', title: 'Học máy cơ bản', description: 'Học có giám sát, đánh giá mô hình, cây quyết định và SVM.', expectedMinutes: 190, documentCount: 3 },
    { courseId: 'crs_ai', title: 'Mạng nơ-ron và học sâu', description: 'Perceptron, lan truyền ngược, CNN và huấn luyện mô hình.', expectedMinutes: 200, documentCount: 2 },
    { courseId: 'crs_ai', title: 'NLP và đạo đức AI', description: 'Biểu diễn văn bản, mô hình ngôn ngữ, thiên lệch và trách nhiệm.', expectedMinutes: 140, documentCount: 1 },
  ],
  crs_algo_adv: [
    { courseId: 'crs_algo_adv', title: 'Quy hoạch động nâng cao', description: 'Trạng thái phức tạp, tối ưu hoá và chia để trị kết hợp.', expectedMinutes: 190, documentCount: 3 },
    { courseId: 'crs_algo_adv', title: 'Luồng cực đại và ghép cặp', description: 'Ford-Fulkerson, Dinic và bài toán ghép cặp.', expectedMinutes: 170, documentCount: 2 },
    { courseId: 'crs_algo_adv', title: 'Thuật toán tham lam và xấp xỉ', description: 'Chứng minh tham lam, tỉ lệ xấp xỉ và ứng dụng.', expectedMinutes: 150, documentCount: 2 },
    { courseId: 'crs_algo_adv', title: 'Cấu trúc dữ liệu nâng cao', description: 'Segment tree, Fenwick, disjoint set và trie.', expectedMinutes: 180, documentCount: 3 },
    { courseId: 'crs_algo_adv', title: 'Tính toán song song và NP', description: 'Song song hoá, độ phức tạp NP và giảm dẫn.', expectedMinutes: 160, documentCount: 1 },
  ],
  crs_se: [
    { courseId: 'crs_se', title: 'Vòng đời phát triển phần mềm', description: 'Mô hình thác nước, xoắn ốc, Agile và Scrum.', expectedMinutes: 100, documentCount: 3 },
    { courseId: 'crs_se', title: 'Kỹ nghệ yêu cầu', description: 'Thu thập, đặc tả, use case và truy vết yêu cầu.', expectedMinutes: 130, documentCount: 3 },
    { courseId: 'crs_se', title: 'Thiết kế kiến trúc', description: 'Nguyên lý SOLID, mẫu thiết kế và kiến trúc phân lớp.', expectedMinutes: 150, documentCount: 3 },
    { courseId: 'crs_se', title: 'Kiểm thử phần mềm', description: 'Kiểm thử đơn vị, tích hợp, hộp đen, hộp trắng và tự động hoá.', expectedMinutes: 140, documentCount: 2 },
    { courseId: 'crs_se', title: 'Quản lý dự án và cấu hình', description: 'Ước lượng, lập kế hoạch, Git và quản lý phiên bản.', expectedMinutes: 110, documentCount: 1 },
  ],
};

export const mockChapters: Chapter[] = Object.values(chapterSeeds).flatMap((chapters) =>
  chapters.map((chapter, index) => ({
    id: `ch_${chapter.courseId.replace('crs_', '')}_${index + 1}`,
    courseId: chapter.courseId,
    index: index + 1,
    title: chapter.title,
    description: chapter.description,
    documentCount: chapter.documentCount,
    expectedMinutes: chapter.expectedMinutes,
  })),
);

/** Tiến độ của sinh viên demo với từng môn đang học */
interface EnrollmentSeed {
  courseId: string;
  progressPercent: number;
  studyMinutes: number;
  completedDocuments: number;
  totalDocuments: number;
  currentScore: number;
  daysAgo: number;
  status?: EnrolledCourse['enrollmentStatus'];
}

const enrollmentSeeds: EnrollmentSeed[] = [
  { courseId: 'crs_dsa', progressPercent: 46, studyMinutes: 1_420, completedDocuments: 9, totalDocuments: 24, currentScore: 7.4, daysAgo: 0 },
  { courseId: 'crs_db', progressPercent: 62, studyMinutes: 1_180, completedDocuments: 12, totalDocuments: 21, currentScore: 8.1, daysAgo: 1 },
  { courseId: 'crs_web', progressPercent: 71, studyMinutes: 1_650, completedDocuments: 14, totalDocuments: 20, currentScore: 8.6, daysAgo: 0 },
  { courseId: 'crs_java', progressPercent: 38, studyMinutes: 860, completedDocuments: 6, totalDocuments: 17, currentScore: 6.9, daysAgo: 2 },
  { courseId: 'crs_net', progressPercent: 29, studyMinutes: 640, completedDocuments: 5, totalDocuments: 18, currentScore: 6.4, daysAgo: 3 },
  { courseId: 'crs_os', progressPercent: 21, studyMinutes: 520, completedDocuments: 3, totalDocuments: 16, currentScore: 5.8, daysAgo: 4 },
  { courseId: 'crs_py', progressPercent: 55, studyMinutes: 720, completedDocuments: 8, totalDocuments: 15, currentScore: 7.9, daysAgo: 2 },
];

export const mockEnrolledCourses: EnrolledCourse[] = enrollmentSeeds.flatMap((seed) => {
  const course = mockCourses.find((item) => item.id === seed.courseId);
  if (!course) return [];
  const lastStudied = dayOffset(-seed.daysAgo);
  lastStudied.setHours(20, 10, 0, 0);
  return [
    {
      ...course,
      progressPercent: seed.progressPercent,
      studyMinutes: seed.studyMinutes,
      completedDocuments: seed.completedDocuments,
      totalDocuments: seed.totalDocuments,
      currentScore: seed.currentScore,
      lastStudiedAt: lastStudied.toISOString(),
      enrollmentStatus: seed.status ?? 'enrolled',
    },
  ];
});

export function findMockCourse(id: string): Course | undefined {
  return mockCourses.find((course) => course.id === id);
}

export function findMockChapter(id: string): Chapter | undefined {
  return mockChapters.find((chapter) => chapter.id === id);
}

export function findMockChaptersByCourse(courseId: string): Chapter[] {
  return mockChapters.filter((chapter) => chapter.courseId === courseId).sort((a, b) => a.index - b.index);
}
