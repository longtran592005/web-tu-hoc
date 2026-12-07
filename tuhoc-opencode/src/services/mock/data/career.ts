import type { CareerSurveyQuestion, CareerTrack, CareerTrackId, ID } from '@/types';

/**
 * Dữ liệu cho **cố vấn nghề nghiệp** (mốc 4, mục 6).
 *
 * - `mockCareerTracks`: các hướng nghề gợi ý cho sinh viên CNTT.
 * - `mockCareerSurveyQuestions`: bài khảo sát ngắn (12 câu) về sở thích, phong
 *   cách làm việc và mục tiêu. Mỗi lựa chọn mang trọng số cho từng hướng;
 *   `lib/career.ts` chuẩn hoá thành điểm sở thích 0-100.
 * - `REQUIRED_CONCEPTS_BY_TRACK`: khái niệm then chốt của mỗi hướng — dùng để
 *   đối chiếu với mức thành thạo hiện tại và liệt kê kỹ năng còn thiếu.
 *
 * Toàn bộ tính toán mức phù hợp chạy bằng LUẬT (miễn phí), KHÔNG gọi AI.
 */

export const mockCareerTracks: CareerTrack[] = [
  {
    id: 'frontend',
    name: 'Lập trình giao diện Web (Frontend)',
    description:
      'Xây dựng giao diện người dùng bằng HTML/CSS/JavaScript, React và tối ưu trải nghiệm, hiệu năng trên trình duyệt.',
    icon: 'layout',
    colorHex: '#2563eb',
    coreSkills: ['HTML/CSS', 'JavaScript', 'React', 'REST API', 'Kiểm thử giao diện'],
    salaryRange: '8 – 18 triệu/tháng (fresher – junior)',
    demandLevel: 'very-high',
    typicalRoles: ['Frontend Developer', 'React Developer', 'UI Engineer'],
  },
  {
    id: 'backend',
    name: 'Lập trình máy chủ (Backend)',
    description:
      'Thiết kế API, xử lý nghiệp vụ, làm việc với cơ sở dữ liệu và tối ưu truy vấn cho hệ thống phía máy chủ.',
    icon: 'server',
    colorHex: '#7c3aed',
    coreSkills: ['Cấu trúc dữ liệu', 'SQL & CSDL', 'REST API', 'Xác thực & phân quyền', 'Hiệu năng'],
    salaryRange: '9 – 20 triệu/tháng (fresher – junior)',
    demandLevel: 'very-high',
    typicalRoles: ['Backend Developer', 'API Engineer', 'Java/Node Developer'],
  },
  {
    id: 'fullstack',
    name: 'Lập trình viên Fullstack',
    description:
      'Làm được cả giao diện và máy chủ, phù hợp với các dự án nhỏ và đội nhóm tinh gọn ở doanh nghiệp phần mềm.',
    icon: 'layers',
    colorHex: '#0ea5e9',
    coreSkills: ['JavaScript/TypeScript', 'React', 'REST API', 'CSDL', 'Triển khai'],
    salaryRange: '10 – 22 triệu/tháng (fresher – junior)',
    demandLevel: 'very-high',
    typicalRoles: ['Fullstack Developer', 'Web Developer', 'Product Engineer'],
  },
  {
    id: 'mobile',
    name: 'Lập trình di động (Mobile)',
    description:
      'Phát triển ứng dụng trên Android/iOS, làm việc với API, lưu trữ cục bộ và tối ưu trải nghiệm thiết bị.',
    icon: 'smartphone',
    colorHex: '#16a34a',
    coreSkills: ['Java/Kotlin', 'OOP', 'REST API', 'Lưu trữ cục bộ', 'Vòng đời ứng dụng'],
    salaryRange: '9 – 20 triệu/tháng (fresher – junior)',
    demandLevel: 'high',
    typicalRoles: ['Mobile Developer', 'Android Developer', 'Flutter Developer'],
  },
  {
    id: 'ai-ml',
    name: 'Trí tuệ nhân tạo & Học máy',
    description:
      'Xây dựng mô hình học máy, xử lý dữ liệu và ngôn ngữ tự nhiên; đánh giá chất lượng mô hình trước khi triển khai.',
    icon: 'brain',
    colorHex: '#db2777',
    coreSkills: ['Python', 'Học máy', 'Xác suất & tối ưu', 'Xử lý dữ liệu', 'Đánh giá mô hình'],
    salaryRange: '12 – 28 triệu/tháng (fresher – junior)',
    demandLevel: 'very-high',
    typicalRoles: ['AI Engineer', 'Machine Learning Engineer', 'NLP Engineer'],
  },
  {
    id: 'data-engineer',
    name: 'Kỹ sư dữ liệu (Data Engineer)',
    description:
      'Thu thập, làm sạch và tổ chức dữ liệu; xây dựng luồng dữ liệu và kho dữ liệu phục vụ phân tích, báo cáo.',
    icon: 'database',
    colorHex: '#0891b2',
    coreSkills: ['SQL nâng cao', 'CSDL & chỉ mục', 'Python', 'Trực quan hoá', 'Chất lượng dữ liệu'],
    salaryRange: '11 – 25 triệu/tháng (fresher – junior)',
    demandLevel: 'high',
    typicalRoles: ['Data Engineer', 'BI Developer', 'Data Analyst'],
  },
  {
    id: 'devops',
    name: 'DevOps & Hạ tầng',
    description:
      'Tự động hoá triển khai, quản trị máy chủ, giám sát hệ thống và bảo đảm dịch vụ chạy ổn định.',
    icon: 'terminal',
    colorHex: '#ca8a04',
    coreSkills: ['Hệ điều hành Linux', 'Mạng máy tính', 'Triển khai web', 'Kịch bản tự động', 'Bảo mật cơ bản'],
    salaryRange: '12 – 26 triệu/tháng (fresher – junior)',
    demandLevel: 'high',
    typicalRoles: ['DevOps Engineer', 'System Administrator', 'Cloud Engineer'],
  },
  {
    id: 'testing',
    name: 'Kiểm thử phần mềm (QA/QC)',
    description:
      'Thiết kế ca kiểm thử, kiểm thử tự động và bảo đảm chất lượng sản phẩm trước khi phát hành.',
    icon: 'check-circle',
    colorHex: '#059669',
    coreSkills: ['Kiểm thử tự động', 'Phân tích yêu cầu', 'SQL', 'JavaScript', 'Quy trình phát hành'],
    salaryRange: '8 – 18 triệu/tháng (fresher – junior)',
    demandLevel: 'high',
    typicalRoles: ['Manual Tester', 'QA Automation Engineer', 'QC Engineer'],
  },
  {
    id: 'security',
    name: 'An toàn thông tin (Bảo mật)',
    description:
      'Tìm và xử lý lỗ hổng, bảo vệ hệ thống trước các kiểu tấn công phổ biến và xây dựng chính sách bảo mật.',
    icon: 'shield',
    colorHex: '#dc2626',
    coreSkills: ['An ninh mạng', 'Xác thực & phân quyền', 'Mạng máy tính', 'Hệ điều hành', 'OWASP'],
    salaryRange: '12 – 27 triệu/tháng (fresher – junior)',
    demandLevel: 'high',
    typicalRoles: ['Security Engineer', 'Pentester', 'SOC Analyst'],
  },
];

export const mockCareerTracksById: Record<CareerTrackId, CareerTrack> = mockCareerTracks.reduce(
  (accumulator, track) => {
    accumulator[track.id] = track;
    return accumulator;
  },
  {} as Record<CareerTrackId, CareerTrack>,
);

/** Khái niệm then chốt của mỗi hướng nghề (nối với `data/concepts.ts`) */
export const REQUIRED_CONCEPTS_BY_TRACK: Record<CareerTrackId, ID[]> = {
  frontend: ['cpt_web_html', 'cpt_web_css', 'cpt_web_js', 'cpt_web_dom', 'cpt_web_react', 'cpt_web_hooks', 'cpt_web_rest_api'],
  backend: ['cpt_dsa_complexity', 'cpt_dsa_hash', 'cpt_db_sql_basic', 'cpt_db_join', 'cpt_db_index', 'cpt_web_rest_api', 'cpt_web_auth', 'cpt_java_jdbc'],
  fullstack: ['cpt_web_html', 'cpt_web_js', 'cpt_web_react', 'cpt_web_rest_api', 'cpt_web_auth', 'cpt_db_sql_basic', 'cpt_db_join', 'cpt_web_deploy'],
  mobile: ['cpt_java_class', 'cpt_java_inheritance', 'cpt_java_polymorphism', 'cpt_java_interface', 'cpt_java_collection', 'cpt_java_exception', 'cpt_web_rest_api'],
  'ai-ml': ['cpt_py_syntax', 'cpt_py_numpy', 'cpt_ai_ml', 'cpt_ai_neural', 'cpt_ai_eval', 'cpt_ai_nlp', 'cpt_dsa_complexity'],
  'data-engineer': ['cpt_db_sql_basic', 'cpt_db_sql_advanced', 'cpt_db_join', 'cpt_db_index', 'cpt_db_normalization', 'cpt_py_pandas', 'cpt_py_visualization'],
  devops: ['cpt_os_process', 'cpt_os_filesystem', 'cpt_net_osi', 'cpt_net_ip', 'cpt_net_security', 'cpt_web_deploy', 'cpt_py_scripting'],
  testing: ['cpt_c_debug', 'cpt_db_sql_basic', 'cpt_web_js', 'cpt_java_exception', 'cpt_web_deploy', 'cpt_dsa_complexity'],
  security: ['cpt_net_security', 'cpt_net_transport', 'cpt_net_ip', 'cpt_web_auth', 'cpt_os_process', 'cpt_os_filesystem', 'cpt_db_transaction'],
  'game-dev': ['cpt_dsa_graph', 'cpt_dsa_dp', 'cpt_java_polymorphism', 'cpt_ai_agents', 'cpt_dsa_complexity'],
  embedded: ['cpt_c_syntax', 'cpt_c_pointer', 'cpt_c_malloc', 'cpt_c_struct', 'cpt_os_process', 'cpt_os_scheduling'],
};

/* ============================ BÀI KHẢO SÁT NGẮN ============================ */

/**
 * 12 câu hỏi: sở thích (thích làm gì), phong cách làm việc và mục tiêu nghề
 * nghiệp. Mỗi lựa chọn mang trọng số cho các hướng nghề tương ứng.
 */
export const mockCareerSurveyQuestions: CareerSurveyQuestion[] = [
  {
    id: 'cq_01',
    question: 'Bạn thích dành thời gian nhất cho công việc nào?',
    type: 'multiple',
    helperText: 'Có thể chọn nhiều đáp án.',
    options: [
      { value: 'ui', label: 'Dựng giao diện, chỉnh màu sắc và bố cục trang web', weight: { frontend: 3, fullstack: 1 } },
      { value: 'logic', label: 'Viết xử lý nghiệp vụ, thiết kế API và tối ưu truy vấn', weight: { backend: 3, fullstack: 1, 'data-engineer': 1 } },
      { value: 'data', label: 'Phân tích dữ liệu, tìm quy luật và vẽ biểu đồ', weight: { 'data-engineer': 3, 'ai-ml': 2 } },
      { value: 'infra', label: 'Cấu hình máy chủ, tự động hoá triển khai và giám sát', weight: { devops: 3 } },
      { value: 'secure', label: 'Tìm lỗ hổng và bảo vệ hệ thống khỏi tấn công', weight: { security: 3 } },
      { value: 'quality', label: 'Kiểm tra sản phẩm, viết ca kiểm thử và tìm lỗi', weight: { testing: 3 } },
      { value: 'app', label: 'Làm ứng dụng chạy trên điện thoại', weight: { mobile: 3 } },
    ],
  },
  {
    id: 'cq_02',
    question: 'Khi nhận một bài toán mới, bạn thường bắt đầu từ đâu?',
    type: 'single',
    options: [
      { value: 'sketch', label: 'Phác thảo giao diện/trải nghiệm trước', weight: { frontend: 2, mobile: 1 } },
      { value: 'model', label: 'Vẽ mô hình dữ liệu và quan hệ giữa các bảng', weight: { backend: 2, 'data-engineer': 2 } },
      { value: 'algo', label: 'Phân tích thuật toán và độ phức tạp', weight: { backend: 1, 'ai-ml': 2 } },
      { value: 'env', label: 'Chuẩn bị môi trường chạy và cách triển khai', weight: { devops: 2, testing: 1 } },
    ],
  },
  {
    id: 'cq_03',
    question: 'Bạn thấy mình hứng thú nhất với môn học nào?',
    type: 'multiple',
    options: [
      { value: 'web', label: 'Lập trình Web', weight: { frontend: 2, fullstack: 2, backend: 1 } },
      { value: 'db', label: 'Cơ sở dữ liệu', weight: { backend: 2, 'data-engineer': 3 } },
      { value: 'net', label: 'Mạng máy tính', weight: { devops: 2, security: 2 } },
      { value: 'os', label: 'Hệ điều hành', weight: { devops: 3, embedded: 1 } },
      { value: 'ai', label: 'Trí tuệ nhân tạo', weight: { 'ai-ml': 3, 'data-engineer': 1 } },
      { value: 'dsa', label: 'Cấu trúc dữ liệu và giải thuật', weight: { backend: 2, 'ai-ml': 2, 'game-dev': 1 } },
      { value: 'oop', label: 'Lập trình hướng đối tượng (Java)', weight: { mobile: 3, backend: 1 } },
    ],
  },
  {
    id: 'cq_04',
    question: 'Bạn thích phong cách làm việc nào hơn?',
    type: 'single',
    options: [
      { value: 'visual', label: 'Nhìn thấy kết quả trực quan ngay trên màn hình', weight: { frontend: 3, mobile: 2, 'game-dev': 1 } },
      { value: 'deep', label: 'Đào sâu vào một hệ thống phức tạp rồi tối ưu nó', weight: { backend: 2, devops: 2, security: 1 } },
      { value: 'analysis', label: 'Làm việc với số liệu, mô hình và thử nghiệm', weight: { 'ai-ml': 3, 'data-engineer': 2 } },
      { value: 'checklist', label: 'Làm theo quy trình rõ ràng, kiểm tra kỹ từng bước', weight: { testing: 3, devops: 1 } },
    ],
  },
  {
    id: 'cq_05',
    question: 'Kỹ năng nào bạn tự tin nhất hiện tại?',
    type: 'multiple',
    options: [
      { value: 'html-css', label: 'HTML/CSS và bố cục giao diện', weight: { frontend: 3, fullstack: 1 } },
      { value: 'sql', label: 'Viết truy vấn SQL', weight: { backend: 2, 'data-engineer': 3, testing: 1 } },
      { value: 'python', label: 'Python và xử lý dữ liệu', weight: { 'ai-ml': 3, 'data-engineer': 2, devops: 1 } },
      { value: 'linux', label: 'Dòng lệnh Linux và quản trị máy chủ', weight: { devops: 3, security: 1 } },
      { value: 'java', label: 'Java và lập trình hướng đối tượng', weight: { mobile: 3, backend: 1 } },
    ],
  },
  {
    id: 'cq_06',
    question: 'Bạn muốn công việc đầu tiên của mình như thế nào?',
    type: 'single',
    options: [
      { value: 'product', label: 'Làm ra sản phẩm người dùng nhìn thấy và dùng hằng ngày', weight: { frontend: 3, fullstack: 2, mobile: 2 } },
      { value: 'core', label: 'Xây nền tảng kỹ thuật cho cả hệ thống', weight: { backend: 2, devops: 2 } },
      { value: 'research', label: 'Nghiên cứu và thử nghiệm công nghệ mới', weight: { 'ai-ml': 3 } },
      { value: 'protect', label: 'Bảo đảm hệ thống an toàn và chạy ổn định', weight: { security: 3, testing: 1, devops: 1 } },
    ],
  },
  {
    id: 'cq_07',
    question: 'Bạn xử lý lỗi (bug) theo cách nào?',
    type: 'single',
    options: [
      { value: 'repro', label: 'Viết lại các bước tái hiện lỗi rồi kiểm tra từng trường hợp', weight: { testing: 3 } },
      { value: 'log', label: 'Xem log, đọc mã nguồn và truy vết luồng xử lý', weight: { backend: 2, devops: 1 } },
      { value: 'breakpoint', label: 'Đặt điểm dừng và chạy từng bước để soi biến', weight: { mobile: 1, backend: 1, embedded: 1 } },
      { value: 'measure', label: 'Đo đạc, so sánh số liệu và thử nhiều giả thuyết', weight: { 'ai-ml': 2, 'data-engineer': 1 } },
    ],
  },
  {
    id: 'cq_08',
    question: 'Bạn thích nghiên cứu chủ đề nào khi có thời gian rảnh?',
    type: 'multiple',
    options: [
      { value: 'ux', label: 'Trải nghiệm người dùng và thiết kế', weight: { frontend: 3 } },
      { value: 'perf', label: 'Hiệu năng truy vấn và tối ưu cơ sở dữ liệu', weight: { backend: 2, 'data-engineer': 2 } },
      { value: 'cloud', label: 'Cloud, Docker và tự động hoá', weight: { devops: 3 } },
      { value: 'ml', label: 'Mô hình học máy và mạng nơ-ron', weight: { 'ai-ml': 3 } },
      { value: 'hack', label: 'Kỹ thuật tấn công và phòng thủ', weight: { security: 3 } },
      { value: 'test', label: 'Kiểm thử tự động và chất lượng phần mềm', weight: { testing: 3 } },
    ],
  },
  {
    id: 'cq_09',
    question: 'Bạn thấy mình hợp với nhóm làm việc nào?',
    type: 'single',
    options: [
      { value: 'squad', label: 'Nhóm sản phẩm, trao đổi nhiều với thiết kế và người dùng', weight: { frontend: 2, fullstack: 2, mobile: 1 } },
      { value: 'platform', label: 'Nhóm nền tảng, làm việc với hạ tầng và công cụ', weight: { devops: 3, backend: 1 } },
      { value: 'lab', label: 'Nhóm nghiên cứu dữ liệu, ít ồn ào, tập trung sâu', weight: { 'ai-ml': 3, 'data-engineer': 2 } },
      { value: 'assurance', label: 'Nhóm bảo đảm chất lượng và an toàn', weight: { testing: 2, security: 2 } },
    ],
  },
  {
    id: 'cq_10',
    question: 'Mục tiêu nghề nghiệp trong 2 năm tới của bạn là gì?',
    type: 'single',
    options: [
      { value: 'internship', label: 'Có suất thực tập ở công ty phần mềm', weight: { frontend: 1, backend: 1, fullstack: 1, mobile: 1, testing: 1 } },
      { value: 'specialize', label: 'Trở thành chuyên gia ở một mảng kỹ thuật sâu', weight: { security: 2, devops: 2, backend: 1 } },
      { value: 'ai-data', label: 'Làm về AI hoặc dữ liệu', weight: { 'ai-ml': 3, 'data-engineer': 2 } },
      { value: 'product', label: 'Tự làm được sản phẩm hoàn chỉnh từ đầu đến cuối', weight: { fullstack: 3, frontend: 1 } },
    ],
  },
  {
    id: 'cq_11',
    question: 'Bạn đánh giá mức độ quan trọng của tính ổn định hệ thống (1 = không quan trọng, 5 = rất quan trọng)?',
    type: 'scale',
    options: [
      { value: '1', label: 'Rất thấp', weight: {} },
      { value: '3', label: 'Trung bình', weight: { frontend: 1, backend: 1 } },
      { value: '5', label: 'Rất cao', weight: { devops: 2, security: 2, testing: 1 } },
    ],
  },
  {
    id: 'cq_12',
    question: 'Bạn muốn sản phẩm mình làm ra được đánh giá cao ở điểm nào nhất?',
    type: 'multiple',
    options: [
      { value: 'beauty', label: 'Đẹp, mượt và dễ dùng', weight: { frontend: 3, mobile: 2 } },
      { value: 'speed', label: 'Nhanh, chịu tải tốt', weight: { backend: 2, devops: 2 } },
      { value: 'insight', label: 'Đưa ra dự đoán/gợi ý thông minh', weight: { 'ai-ml': 3 } },
      { value: 'safe', label: 'An toàn, không rò rỉ dữ liệu', weight: { security: 3 } },
      { value: 'stable', label: 'Ít lỗi, chất lượng ổn định', weight: { testing: 3 } },
    ],
  },
];
