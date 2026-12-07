import type { Concept, ConceptRelation, DifficultyLevel, ID } from '@/types';

/**
 * Kho khái niệm (chủ đề) chuẩn của mốc 4.
 *
 * Đây là **nguồn sự thật duy nhất** cho "chủ đề": ngân hàng câu hỏi, flashcard,
 * tài liệu/video, bài code (mốc 5), lộ trình, sơ đồ kiến thức và cố vấn nghề
 * nghiệp đều nối về `conceptId`.
 *
 * Quan hệ tiên quyết (`prerequisite`) tạo thành một đồ thị có hướng **không có
 * chu trình** (DAG). `lib/knowledge-gaps.ts` kiểm tra tính chất này khi nạp dữ
 * liệu và từ chối đồ thị có chu trình.
 */

interface CourseInfo {
  name: string;
  shortName: string;
}

const COURSE_INFO: Record<ID, CourseInfo> = {
  crs_dsa: { name: 'Cấu trúc dữ liệu và Giải thuật', shortName: 'CTDL & GT' },
  crs_db: { name: 'Cơ sở dữ liệu', shortName: 'CSDL' },
  crs_net: { name: 'Mạng máy tính', shortName: 'Mạng MT' },
  crs_os: { name: 'Hệ điều hành', shortName: 'HĐH' },
  crs_c: { name: 'Lập trình C', shortName: 'Lập trình C' },
  crs_java: { name: 'Lập trình hướng đối tượng (Java)', shortName: 'OOP Java' },
  crs_web: { name: 'Lập trình Web', shortName: 'Web' },
  crs_py: { name: 'Lập trình Python', shortName: 'Python' },
  crs_ai: { name: 'Trí tuệ nhân tạo', shortName: 'AI' },
};

interface ConceptSeed {
  id: string;
  slug: string;
  courseId: ID;
  name: string;
  nameEn: string;
  description: string;
  chapter: number;
  difficulty: DifficultyLevel;
  minutes: number;
  docs: ID[];
  decks?: ID[];
  prereq?: ID[];
  related?: ID[];
  /** Khái niệm cha (quan hệ `contains`) */
  parent?: ID;
  weight?: number;
  tags: string[];
}

const conceptSeeds: ConceptSeed[] = [
  /* ------------------------------- CTDL & GT ------------------------------- */
  {
    id: 'cpt_dsa_complexity', slug: 'dsa-complexity', courseId: 'crs_dsa',
    name: 'Phân tích độ phức tạp', nameEn: 'Complexity analysis',
    description: 'Ký hiệu O lớn, phân tích trường hợp xấu nhất/trung bình và cách so sánh hai thuật toán.',
    chapter: 1, difficulty: 'medium', minutes: 60, docs: ['doc_dsa_textbook'], decks: ['deck_dsa_core'],
    weight: 1.5, tags: ['Độ phức tạp', 'Big-O'],
  },
  {
    id: 'cpt_dsa_list', slug: 'dsa-linked-list', courseId: 'crs_dsa',
    name: 'Danh sách liên kết', nameEn: 'Linked list',
    description: 'Danh sách liên kết đơn/đôi/vòng, chèn xoá và giải phóng bộ nhớ.',
    chapter: 2, difficulty: 'medium', minutes: 70, docs: ['doc_dsa_textbook', 'doc_dsa_youtube_linkedlist'], decks: ['deck_dsa_core'],
    prereq: ['cpt_dsa_complexity'], tags: ['Danh sách liên kết', 'Con trỏ'],
  },
  {
    id: 'cpt_dsa_stack_queue', slug: 'dsa-stack-queue', courseId: 'crs_dsa',
    name: 'Ngăn xếp và hàng đợi', nameEn: 'Stack and queue',
    description: 'Nguyên tắc LIFO/FIFO, cài đặt bằng mảng hoặc danh sách liên kết và ứng dụng.',
    chapter: 2, difficulty: 'easy', minutes: 50, docs: ['doc_dsa_textbook'], decks: ['deck_dsa_core'],
    prereq: ['cpt_dsa_list'], tags: ['Ngăn xếp', 'Hàng đợi'],
  },
  {
    id: 'cpt_dsa_tree', slug: 'dsa-tree', courseId: 'crs_dsa',
    name: 'Cây và duyệt cây', nameEn: 'Trees and traversal',
    description: 'Cây nhị phân, các phép duyệt trước/giữa/sau và theo mức.',
    chapter: 3, difficulty: 'medium', minutes: 70, docs: ['doc_dsa_textbook'], decks: ['deck_dsa_core'],
    prereq: ['cpt_dsa_list'], tags: ['Cây', 'Duyệt cây'],
  },
  {
    id: 'cpt_dsa_bst', slug: 'dsa-bst', courseId: 'crs_dsa',
    name: 'Cây nhị phân tìm kiếm', nameEn: 'Binary search tree',
    description: 'Tính chất BST, tìm kiếm/chèn/xoá, cây AVL và cây đỏ-đen.',
    chapter: 3, difficulty: 'hard', minutes: 90, docs: ['doc_dsa_textbook', 'doc_dsa_slide_graph'], decks: ['deck_dsa_core'],
    prereq: ['cpt_dsa_tree'], parent: 'cpt_dsa_tree', tags: ['BST', 'AVL'],
  },
  {
    id: 'cpt_dsa_hash', slug: 'dsa-hash', courseId: 'crs_dsa',
    name: 'Bảng băm', nameEn: 'Hash table',
    description: 'Hàm băm, xử lý va chạm bằng chuỗi liên kết hoặc thăm dò, độ phức tạp trung bình O(1).',
    chapter: 4, difficulty: 'medium', minutes: 60, docs: ['doc_dsa_textbook'], decks: ['deck_dsa_core'],
    prereq: ['cpt_dsa_complexity', 'cpt_dsa_list'], tags: ['Bảng băm', 'Va chạm'],
  },
  {
    id: 'cpt_dsa_sort_search', slug: 'dsa-sorting', courseId: 'crs_dsa',
    name: 'Sắp xếp và tìm kiếm', nameEn: 'Sorting and searching',
    description: 'Sắp xếp nổi bọt, chèn, nhanh, trộn, vun đống; tìm kiếm tuyến tính và nhị phân.',
    chapter: 6, difficulty: 'medium', minutes: 80, docs: ['doc_dsa_textbook', 'doc_my_yt_sorting'], decks: ['deck_dsa_core'],
    prereq: ['cpt_dsa_complexity'], tags: ['Sắp xếp', 'Tìm kiếm nhị phân'],
  },
  {
    id: 'cpt_dsa_graph', slug: 'dsa-graph', courseId: 'crs_dsa',
    name: 'Đồ thị, BFS và DFS', nameEn: 'Graphs, BFS and DFS',
    description: 'Biểu diễn đồ thị bằng ma trận kề/danh sách kề, duyệt theo chiều rộng và chiều sâu.',
    chapter: 5, difficulty: 'hard', minutes: 100, docs: ['doc_dsa_textbook', 'doc_dsa_slide_graph', 'doc_my_community_graph'],
    decks: ['deck_dsa_graph'], prereq: ['cpt_dsa_tree', 'cpt_dsa_stack_queue'], weight: 1.3,
    tags: ['Đồ thị', 'BFS', 'DFS'],
  },
  {
    id: 'cpt_dsa_shortest_path', slug: 'dsa-dijkstra', courseId: 'crs_dsa',
    name: 'Đường đi ngắn nhất (Dijkstra)', nameEn: 'Shortest path (Dijkstra)',
    description: 'Dijkstra với hàng đợi ưu tiên, giới hạn trọng số không âm, so sánh với Bellman-Ford.',
    chapter: 5, difficulty: 'hard', minutes: 90, docs: ['doc_dsa_textbook', 'doc_dsa_slide_graph'],
    decks: ['deck_dsa_graph'], prereq: ['cpt_dsa_graph'], parent: 'cpt_dsa_graph', tags: ['Dijkstra', 'Đồ thị'],
  },
  {
    id: 'cpt_dsa_dp', slug: 'dsa-dp', courseId: 'crs_dsa',
    name: 'Quy hoạch động', nameEn: 'Dynamic programming',
    description: 'Nguyên lý tối ưu, bài toán con gối nhau, ghi nhớ (memo) và bảng phương án.',
    chapter: 7, difficulty: 'hard', minutes: 110, docs: ['doc_dsa_textbook'], decks: ['deck_dsa_graph'],
    prereq: ['cpt_dsa_complexity'], weight: 1.2, tags: ['Quy hoạch động', 'Đệ quy'],
  },

  /* ------------------------------- Cơ sở dữ liệu ------------------------------- */
  {
    id: 'cpt_db_model', slug: 'db-relational-model', courseId: 'crs_db',
    name: 'Mô hình quan hệ', nameEn: 'Relational model',
    description: 'Quan hệ, thuộc tính, khoá chính, khoá ngoại và ràng buộc toàn vẹn.',
    chapter: 1, difficulty: 'easy', minutes: 50, docs: ['doc_db_textbook'], decks: ['deck_db_sql'],
    weight: 1.2, tags: ['Quan hệ', 'Khoá'],
  },
  {
    id: 'cpt_db_algebra', slug: 'db-relational-algebra', courseId: 'crs_db',
    name: 'Đại số quan hệ', nameEn: 'Relational algebra',
    description: 'Phép chọn, chiếu, kết nối, hợp, giao và biểu diễn truy vấn.',
    chapter: 2, difficulty: 'medium', minutes: 60, docs: ['doc_db_textbook'],
    prereq: ['cpt_db_model'], tags: ['Đại số quan hệ', 'Kết nối'],
  },
  {
    id: 'cpt_db_sql_basic', slug: 'db-sql-basic', courseId: 'crs_db',
    name: 'SQL cơ bản', nameEn: 'Basic SQL',
    description: 'SELECT, WHERE, ORDER BY, DDL/DML và ràng buộc dữ liệu.',
    chapter: 3, difficulty: 'easy', minutes: 60, docs: ['doc_db_textbook', 'doc_db_slide_sql'], decks: ['deck_db_sql'],
    prereq: ['cpt_db_algebra'], tags: ['SQL'],
  },
  {
    id: 'cpt_db_join', slug: 'db-sql-join', courseId: 'crs_db',
    name: 'Kết nối bảng (JOIN)', nameEn: 'SQL joins',
    description: 'INNER/LEFT/RIGHT/FULL JOIN, self join và hiểu NULL khi kết nối.',
    chapter: 3, difficulty: 'medium', minutes: 70, docs: ['doc_db_textbook', 'doc_db_slide_sql', 'doc_my_yt_sql'],
    decks: ['deck_db_sql'], prereq: ['cpt_db_sql_basic'], parent: 'cpt_db_sql_basic', tags: ['JOIN', 'SQL'],
  },
  {
    id: 'cpt_db_sql_advanced', slug: 'db-sql-advanced', courseId: 'crs_db',
    name: 'Truy vấn nâng cao', nameEn: 'Advanced SQL',
    description: 'Truy vấn lồng, gom nhóm, hàm cửa sổ (window functions) và CTE.',
    chapter: 3, difficulty: 'hard', minutes: 80, docs: ['doc_db_textbook', 'doc_my_yt_sql'], decks: ['deck_db_index'],
    prereq: ['cpt_db_join'], tags: ['Truy vấn lồng', 'Window function'],
  },
  {
    id: 'cpt_db_normalization', slug: 'db-normalization', courseId: 'crs_db',
    name: 'Chuẩn hoá dữ liệu', nameEn: 'Normalization',
    description: 'Phụ thuộc hàm, 1NF → BCNF và phân rã không mất thông tin.',
    chapter: 4, difficulty: 'hard', minutes: 80, docs: ['doc_db_textbook', 'doc_my_note_normalization'], decks: ['deck_db_sql'],
    prereq: ['cpt_db_model'], weight: 1.2, tags: ['Chuẩn hoá', 'Phụ thuộc hàm'],
  },
  {
    id: 'cpt_db_transaction', slug: 'db-transaction', courseId: 'crs_db',
    name: 'Giao dịch và ACID', nameEn: 'Transactions and ACID',
    description: 'Bốn tính chất ACID, mức cô lập, khoá và hiện tượng đọc bẩn/đọc lặp.',
    chapter: 5, difficulty: 'medium', minutes: 70, docs: ['doc_db_textbook'], decks: ['deck_db_sql'],
    prereq: ['cpt_db_sql_basic'], related: ['cpt_os_sync'], tags: ['ACID', 'Cô lập'],
  },
  {
    id: 'cpt_db_index', slug: 'db-index', courseId: 'crs_db',
    name: 'Chỉ mục và tối ưu truy vấn', nameEn: 'Indexing and query tuning',
    description: 'B-cây, index bao phủ, sargable và đọc kế hoạch thực thi.',
    chapter: 6, difficulty: 'hard', minutes: 80, docs: ['doc_db_textbook', 'doc_my_yt_sql'], decks: ['deck_db_index'],
    prereq: ['cpt_db_sql_advanced', 'cpt_dsa_bst'], tags: ['Chỉ mục', 'B-cây', 'Tối ưu'],
  },

  /* ------------------------------- Mạng máy tính ------------------------------- */
  {
    id: 'cpt_net_osi', slug: 'net-osi', courseId: 'crs_net',
    name: 'Mô hình OSI và TCP/IP', nameEn: 'OSI and TCP/IP models',
    description: 'Bảy tầng OSI, bốn tầng TCP/IP và vai trò của từng tầng.',
    chapter: 1, difficulty: 'easy', minutes: 50, docs: ['doc_net_textbook'], decks: ['deck_net_tcp'],
    weight: 1.2, tags: ['OSI', 'TCP/IP'],
  },
  {
    id: 'cpt_net_application', slug: 'net-application', courseId: 'crs_net',
    name: 'Tầng ứng dụng (HTTP, DNS)', nameEn: 'Application layer',
    description: 'HTTP/HTTPS, DNS, SMTP, FTP và mô hình client - server.',
    chapter: 2, difficulty: 'easy', minutes: 60, docs: ['doc_net_textbook'], decks: ['deck_net_tcp'],
    prereq: ['cpt_net_osi'], tags: ['HTTP', 'DNS'],
  },
  {
    id: 'cpt_net_transport', slug: 'net-transport-tcp', courseId: 'crs_net',
    name: 'TCP, UDP và điều khiển tắc nghẽn', nameEn: 'TCP and UDP',
    description: 'Bắt tay ba bước, cửa sổ trượt, truyền lại và so sánh với UDP.',
    chapter: 3, difficulty: 'medium', minutes: 80, docs: ['doc_net_textbook'], decks: ['deck_net_tcp'],
    prereq: ['cpt_net_application'], weight: 1.2, tags: ['TCP', 'UDP'],
  },
  {
    id: 'cpt_net_ip', slug: 'net-ip-subnet', courseId: 'crs_net',
    name: 'Địa chỉ IP và chia mạng con', nameEn: 'IP addressing and subnetting',
    description: 'IPv4/IPv6, mặt nạ mạng, CIDR và tính số host dùng được.',
    chapter: 4, difficulty: 'medium', minutes: 70, docs: ['doc_net_textbook', 'doc_net_slide_routing'], decks: ['deck_net_tcp'],
    prereq: ['cpt_net_osi'], tags: ['IPv4', 'Subnetting'],
  },
  {
    id: 'cpt_net_routing', slug: 'net-routing', courseId: 'crs_net',
    name: 'Định tuyến', nameEn: 'Routing',
    description: 'Thuật toán định tuyến, OSPF, BGP, bảng định tuyến và NAT.',
    chapter: 4, difficulty: 'hard', minutes: 90, docs: ['doc_net_textbook', 'doc_net_slide_routing'], decks: ['deck_net_tcp'],
    prereq: ['cpt_net_ip'], parent: 'cpt_net_ip', tags: ['Định tuyến', 'OSPF'],
  },
  {
    id: 'cpt_net_link', slug: 'net-link-ethernet', courseId: 'crs_net',
    name: 'Tầng liên kết và Ethernet', nameEn: 'Link layer and Ethernet',
    description: 'Khung Ethernet, ARP, chuyển mạch, VLAN và phát hiện lỗi.',
    chapter: 5, difficulty: 'medium', minutes: 60, docs: ['doc_net_textbook', 'doc_com_net_lab'],
    prereq: ['cpt_net_osi'], tags: ['Ethernet', 'ARP', 'VLAN'],
  },
  {
    id: 'cpt_net_wireless', slug: 'net-wireless', courseId: 'crs_net',
    name: 'Mạng không dây', nameEn: 'Wireless networks',
    description: 'Wi-Fi 802.11, đa truy cập, roaming và các vấn đề nhiễu.',
    chapter: 5, difficulty: 'medium', minutes: 50, docs: ['doc_net_textbook'],
    prereq: ['cpt_net_link'], tags: ['Wi-Fi', '802.11'],
  },
  {
    id: 'cpt_net_security', slug: 'net-security', courseId: 'crs_net',
    name: 'An toàn mạng', nameEn: 'Network security',
    description: 'TLS, tường lửa, phát hiện xâm nhập và các dạng tấn công phổ biến.',
    chapter: 6, difficulty: 'hard', minutes: 70, docs: ['doc_net_textbook'], related: ['cpt_web_auth'],
    prereq: ['cpt_net_transport'], tags: ['TLS', 'Tường lửa'],
  },

  /* ------------------------------- Hệ điều hành ------------------------------- */
  {
    id: 'cpt_os_process', slug: 'os-process', courseId: 'crs_os',
    name: 'Tiến trình và lời gọi hệ thống', nameEn: 'Processes and system calls',
    description: 'Khối điều khiển tiến trình, trạng thái, chuyển ngữ cảnh và fork.',
    chapter: 2, difficulty: 'medium', minutes: 70, docs: ['doc_os_textbook'], decks: ['deck_os_process'],
    weight: 1.2, tags: ['Tiến trình', 'fork'],
  },
  {
    id: 'cpt_os_thread', slug: 'os-thread', courseId: 'crs_os',
    name: 'Luồng (thread)', nameEn: 'Threads',
    description: 'Luồng so với tiến trình, mô hình đa luồng và chia sẻ tài nguyên.',
    chapter: 2, difficulty: 'medium', minutes: 60, docs: ['doc_os_textbook', 'doc_my_ppt_os'], decks: ['deck_os_process'],
    prereq: ['cpt_os_process'], parent: 'cpt_os_process', tags: ['Luồng', 'Đa luồng'],
  },
  {
    id: 'cpt_os_scheduling', slug: 'os-scheduling', courseId: 'crs_os',
    name: 'Định thời CPU', nameEn: 'CPU scheduling',
    description: 'FCFS, SJF, Round Robin, độ ưu tiên, thời gian chờ và đói tiến trình.',
    chapter: 3, difficulty: 'hard', minutes: 80, docs: ['doc_os_textbook', 'doc_com_os_summary'], decks: ['deck_os_process'],
    prereq: ['cpt_os_process'], weight: 1.3, tags: ['Định thời', 'Round Robin'],
  },
  {
    id: 'cpt_os_sync', slug: 'os-sync', courseId: 'crs_os',
    name: 'Đồng bộ hoá tiến trình', nameEn: 'Process synchronization',
    description: 'Vùng tranh chấp, semaphore, monitor và bài toán kinh điển.',
    chapter: 3, difficulty: 'hard', minutes: 90, docs: ['doc_os_textbook'], decks: ['deck_os_process'],
    prereq: ['cpt_os_thread'], weight: 1.2, tags: ['Semaphore', 'Đồng bộ'],
  },
  {
    id: 'cpt_os_deadlock', slug: 'os-deadlock', courseId: 'crs_os',
    name: 'Bế tắc (deadlock)', nameEn: 'Deadlock',
    description: 'Bốn điều kiện cần, đồ thị cấp phát tài nguyên, phòng tránh và phát hiện.',
    chapter: 4, difficulty: 'hard', minutes: 70, docs: ['doc_os_textbook'], decks: ['deck_os_process'],
    prereq: ['cpt_os_sync'], tags: ['Bế tắc', 'Banker'],
  },
  {
    id: 'cpt_os_memory', slug: 'os-memory', courseId: 'crs_os',
    name: 'Quản lý bộ nhớ', nameEn: 'Memory management',
    description: 'Cấp phát liên tục, phân trang, phân đoạn và thay thế trang.',
    chapter: 4, difficulty: 'medium', minutes: 80, docs: ['doc_os_textbook', 'doc_com_os_summary'],
    prereq: ['cpt_os_process'], tags: ['Phân trang', 'Bộ nhớ'],
  },
  {
    id: 'cpt_os_virtual_memory', slug: 'os-virtual-memory', courseId: 'crs_os',
    name: 'Bộ nhớ ảo', nameEn: 'Virtual memory',
    description: 'Page fault, thuật toán thay thế trang (LRU, FIFO) và thrashing.',
    chapter: 4, difficulty: 'hard', minutes: 80, docs: ['doc_os_textbook'],
    prereq: ['cpt_os_memory'], parent: 'cpt_os_memory', tags: ['Bộ nhớ ảo', 'LRU'],
  },
  {
    id: 'cpt_os_filesystem', slug: 'os-filesystem', courseId: 'crs_os',
    name: 'Hệ thống tập tin và nhập xuất', nameEn: 'File systems and I/O',
    description: 'inode, FAT, lập lịch đĩa và bộ đệm nhập xuất.',
    chapter: 5, difficulty: 'medium', minutes: 60, docs: ['doc_os_textbook', 'doc_my_ppt_os'], decks: ['deck_os_process'],
    prereq: ['cpt_os_memory'], tags: ['inode', 'Lập lịch đĩa'],
  },

  /* ------------------------------- Lập trình C ------------------------------- */
  {
    id: 'cpt_c_syntax', slug: 'c-syntax', courseId: 'crs_c',
    name: 'Cú pháp C cơ bản', nameEn: 'C syntax basics',
    description: 'Kiểu dữ liệu, toán tử, luồng điều khiển và biên dịch chương trình C.',
    chapter: 1, difficulty: 'easy', minutes: 60, docs: ['doc_c_textbook'],
    prereq: [], weight: 1.3, tags: ['C', 'Cú pháp'],
  },
  {
    id: 'cpt_c_function', slug: 'c-function', courseId: 'crs_c',
    name: 'Hàm và đệ quy', nameEn: 'Functions and recursion',
    description: 'Khai báo hàm, phạm vi biến, truyền tham số theo giá trị và đệ quy.',
    chapter: 2, difficulty: 'medium', minutes: 60, docs: ['doc_c_textbook'],
    prereq: ['cpt_c_syntax'], tags: ['Hàm', 'Đệ quy'],
  },
  {
    id: 'cpt_c_array_string', slug: 'c-array-string', courseId: 'crs_c',
    name: 'Mảng và chuỗi', nameEn: 'Arrays and strings',
    description: 'Mảng một/hai chiều, chuỗi kết thúc bằng ký tự null và các hàm thư viện.',
    chapter: 3, difficulty: 'medium', minutes: 70, docs: ['doc_c_textbook'],
    prereq: ['cpt_c_syntax'], tags: ['Mảng', 'Chuỗi'],
  },
  {
    id: 'cpt_c_pointer', slug: 'c-pointer', courseId: 'crs_c',
    name: 'Con trỏ', nameEn: 'Pointers',
    description: 'Quan hệ mảng - con trỏ, số học con trỏ, con trỏ hàm và lỗi truy cập.',
    chapter: 3, difficulty: 'hard', minutes: 90, docs: ['doc_c_textbook'],
    prereq: ['cpt_c_array_string'], weight: 1.5, tags: ['Con trỏ', 'Bộ nhớ'],
  },
  {
    id: 'cpt_c_struct', slug: 'c-struct', courseId: 'crs_c',
    name: 'Struct và union', nameEn: 'Structs and unions',
    description: 'Kiểu dữ liệu tự định nghĩa, căn lề bộ nhớ, typedef và mảng struct.',
    chapter: 4, difficulty: 'medium', minutes: 60, docs: ['doc_c_textbook'],
    prereq: ['cpt_c_pointer'], tags: ['Struct', 'typedef'],
  },
  {
    id: 'cpt_c_malloc', slug: 'c-malloc', courseId: 'crs_c',
    name: 'Cấp phát động', nameEn: 'Dynamic allocation',
    description: 'malloc/calloc/realloc/free, rò rỉ bộ nhớ và con trỏ treo.',
    chapter: 4, difficulty: 'hard', minutes: 80, docs: ['doc_c_textbook'],
    prereq: ['cpt_c_pointer'], weight: 1.3, tags: ['malloc', 'Rò rỉ bộ nhớ'],
  },
  {
    id: 'cpt_c_file', slug: 'c-file-io', courseId: 'crs_c',
    name: 'Tệp và tiền xử lý', nameEn: 'File I/O and preprocessor',
    description: 'Đọc ghi tệp văn bản/nhị phân, macro, biên dịch nhiều tệp.',
    chapter: 5, difficulty: 'medium', minutes: 60, docs: ['doc_c_textbook'],
    prereq: ['cpt_c_struct'], tags: ['Tệp', 'Macro'],
  },
  {
    id: 'cpt_c_debug', slug: 'c-debug', courseId: 'crs_c',
    name: 'Gỡ lỗi và kỹ thuật tốt', nameEn: 'Debugging and good practices',
    description: 'GDB, valgrind, kiểm tra bộ nhớ và phong cách mã C.',
    chapter: 6, difficulty: 'medium', minutes: 50, docs: ['doc_c_textbook'],
    prereq: ['cpt_c_malloc'], tags: ['GDB', 'valgrind'],
  },

  /* ------------------------------- OOP Java ------------------------------- */
  {
    id: 'cpt_java_class', slug: 'java-class', courseId: 'crs_java',
    name: 'Lớp và đối tượng', nameEn: 'Classes and objects',
    description: 'Thuộc tính, phương thức, constructor, đóng gói và từ khoá static.',
    chapter: 1, difficulty: 'easy', minutes: 60, docs: ['doc_java_textbook'],
    weight: 1.3, tags: ['OOP', 'Đóng gói'],
  },
  {
    id: 'cpt_java_inheritance', slug: 'java-inheritance', courseId: 'crs_java',
    name: 'Kế thừa', nameEn: 'Inheritance',
    description: 'Kế thừa, super, lớp trừu tượng và thứ tự khởi tạo đối tượng.',
    chapter: 2, difficulty: 'medium', minutes: 70, docs: ['doc_java_textbook', 'doc_my_pdf_java_oop'],
    prereq: ['cpt_java_class'], tags: ['Kế thừa', 'abstract'],
  },
  {
    id: 'cpt_java_polymorphism', slug: 'java-polymorphism', courseId: 'crs_java',
    name: 'Đa hình', nameEn: 'Polymorphism',
    description: 'Ghi đè, nạp chồng, liên kết động và ép kiểu.',
    chapter: 2, difficulty: 'hard', minutes: 70, docs: ['doc_java_textbook', 'doc_my_pdf_java_oop'],
    prereq: ['cpt_java_inheritance'], parent: 'cpt_java_inheritance', tags: ['Đa hình', 'Ghi đè'],
  },
  {
    id: 'cpt_java_interface', slug: 'java-interface', courseId: 'crs_java',
    name: 'Giao diện và lớp trừu tượng', nameEn: 'Interfaces and abstract classes',
    description: 'interface, default method, so sánh với abstract class và đa kế thừa hành vi.',
    chapter: 2, difficulty: 'medium', minutes: 60, docs: ['doc_java_textbook'],
    prereq: ['cpt_java_polymorphism'], tags: ['interface', 'Trừu tượng'],
  },
  {
    id: 'cpt_java_collection', slug: 'java-collection', courseId: 'crs_java',
    name: 'Collection và Generic', nameEn: 'Collections and generics',
    description: 'List, Set, Map, iterator, generic và so sánh đối tượng (Comparable/Comparator).',
    chapter: 3, difficulty: 'medium', minutes: 80, docs: ['doc_java_textbook'], decks: ['deck_dsa_core'],
    prereq: ['cpt_java_interface', 'cpt_dsa_hash'], weight: 1.2, tags: ['Collection', 'Generic'],
  },
  {
    id: 'cpt_java_exception', slug: 'java-exception', courseId: 'crs_java',
    name: 'Xử lý ngoại lệ', nameEn: 'Exception handling',
    description: 'try-catch-finally, ngoại lệ kiểm tra/không kiểm tra và ngoại lệ tuỳ biến.',
    chapter: 4, difficulty: 'medium', minutes: 60, docs: ['doc_java_textbook'],
    prereq: ['cpt_java_inheritance'], tags: ['Ngoại lệ', 'try-catch'],
  },
  {
    id: 'cpt_java_io', slug: 'java-io', courseId: 'crs_java',
    name: 'Nhập xuất và tuần tự hoá', nameEn: 'Java I/O and serialization',
    description: 'Luồng byte/ký tự, buffer, tệp nhị phân và tuần tự hoá đối tượng.',
    chapter: 4, difficulty: 'medium', minutes: 60, docs: ['doc_java_textbook'],
    prereq: ['cpt_java_exception'], tags: ['I/O', 'Serialization'],
  },
  {
    id: 'cpt_java_thread', slug: 'java-thread', courseId: 'crs_java',
    name: 'Đa luồng trong Java', nameEn: 'Java multithreading',
    description: 'Thread, Runnable, đồng bộ hoá, ExecutorService và an toàn luồng.',
    chapter: 5, difficulty: 'hard', minutes: 80, docs: ['doc_java_textbook'],
    prereq: ['cpt_java_exception', 'cpt_os_thread'], tags: ['Thread', 'Executor'],
  },
  {
    id: 'cpt_java_jdbc', slug: 'java-jdbc', courseId: 'crs_java',
    name: 'JDBC và mẫu thiết kế', nameEn: 'JDBC and design patterns',
    description: 'Kết nối cơ sở dữ liệu, PreparedStatement, DAO, Singleton và MVC.',
    chapter: 6, difficulty: 'medium', minutes: 70, docs: ['doc_java_textbook'],
    prereq: ['cpt_java_collection', 'cpt_db_sql_basic'], tags: ['JDBC', 'DAO'],
  },

  /* ------------------------------- Lập trình Web ------------------------------- */
  {
    id: 'cpt_web_html', slug: 'web-html', courseId: 'crs_web',
    name: 'HTML và cấu trúc trang', nameEn: 'HTML and page structure',
    description: 'Thẻ ngữ nghĩa, form, accessibility và SEO cơ bản.',
    chapter: 1, difficulty: 'easy', minutes: 50, docs: ['doc_web_textbook'],
    weight: 1.2, tags: ['HTML', 'Accessibility'],
  },
  {
    id: 'cpt_web_css', slug: 'web-css', courseId: 'crs_web',
    name: 'CSS và bố cục hiện đại', nameEn: 'CSS and modern layout',
    description: 'Flexbox, Grid, responsive, biến CSS và dark mode.',
    chapter: 2, difficulty: 'medium', minutes: 70, docs: ['doc_web_textbook'],
    prereq: ['cpt_web_html'], tags: ['CSS', 'Flexbox', 'Grid'],
  },
  {
    id: 'cpt_web_js', slug: 'web-javascript', courseId: 'crs_web',
    name: 'JavaScript cơ bản', nameEn: 'JavaScript basics',
    description: 'Kiểu dữ liệu, hàm, closure, promise/async-await và fetch API.',
    chapter: 3, difficulty: 'medium', minutes: 90, docs: ['doc_web_textbook'],
    prereq: ['cpt_web_html'], weight: 1.4, tags: ['JavaScript', 'Promise'],
  },
  {
    id: 'cpt_web_dom', slug: 'web-dom', courseId: 'crs_web',
    name: 'DOM và sự kiện', nameEn: 'DOM and events',
    description: 'Truy vấn DOM, thao tác phần tử, uỷ quyền sự kiện và vòng đời trang.',
    chapter: 3, difficulty: 'medium', minutes: 60, docs: ['doc_web_textbook'],
    prereq: ['cpt_web_js'], parent: 'cpt_web_js', tags: ['DOM', 'Sự kiện'],
  },
  {
    id: 'cpt_web_react', slug: 'web-react', courseId: 'crs_web',
    name: 'React và thành phần', nameEn: 'React components',
    description: 'JSX, props, state, danh sách - khoá và luồng dữ liệu một chiều.',
    chapter: 4, difficulty: 'medium', minutes: 90, docs: ['doc_web_textbook', 'doc_my_yt_react'], decks: ['deck_web_shared_react'],
    prereq: ['cpt_web_js'], weight: 1.3, tags: ['React', 'JSX'],
  },
  {
    id: 'cpt_web_hooks', slug: 'web-react-hooks', courseId: 'crs_web',
    name: 'React hooks', nameEn: 'React hooks',
    description: 'useState, useEffect, useMemo, useCallback, cleanup và bẫy phụ thuộc.',
    chapter: 4, difficulty: 'hard', minutes: 90, docs: ['doc_my_yt_react', 'doc_web_textbook'], decks: ['deck_web_shared_react'],
    prereq: ['cpt_web_react'], parent: 'cpt_web_react', tags: ['Hooks', 'useEffect'],
  },
  {
    id: 'cpt_web_rest_api', slug: 'web-rest-api', courseId: 'crs_web',
    name: 'REST API', nameEn: 'REST API',
    description: 'Thiết kế tài nguyên, mã trạng thái, versioning và tài liệu API.',
    chapter: 5, difficulty: 'medium', minutes: 70, docs: ['doc_web_textbook'],
    prereq: ['cpt_web_js'], related: ['cpt_net_application'], tags: ['REST', 'HTTP'],
  },
  {
    id: 'cpt_web_auth', slug: 'web-auth', courseId: 'crs_web',
    name: 'Xác thực và bảo mật web', nameEn: 'Web authentication and security',
    description: 'Session/cookie, JWT, CORS, XSS/CSRF và nguyên tắc tối thiểu quyền.',
    chapter: 5, difficulty: 'hard', minutes: 80, docs: ['doc_web_textbook'],
    prereq: ['cpt_web_rest_api'], tags: ['JWT', 'CORS', 'Bảo mật'],
  },
  {
    id: 'cpt_web_deploy', slug: 'web-deploy', courseId: 'crs_web',
    name: 'Triển khai và tối ưu', nameEn: 'Deployment and optimization',
    description: 'Build, CDN, caching, đo hiệu năng (Lighthouse) và CI/CD.',
    chapter: 6, difficulty: 'medium', minutes: 60, docs: ['doc_my_video_mp4'],
    prereq: ['cpt_web_react'], tags: ['CI/CD', 'Hiệu năng'],
  },

  /* ------------------------------- Python ------------------------------- */
  {
    id: 'cpt_py_syntax', slug: 'py-syntax', courseId: 'crs_py',
    name: 'Cú pháp Python', nameEn: 'Python syntax',
    description: 'Biến, kiểu dữ liệu, điều kiện, vòng lặp, comprehension và hàm.',
    chapter: 1, difficulty: 'easy', minutes: 50, docs: ['doc_py_textbook', 'doc_my_yt_python'],
    weight: 1.2, tags: ['Python', 'Comprehension'],
  },
  {
    id: 'cpt_py_collections', slug: 'py-collections', courseId: 'crs_py',
    name: 'Cấu trúc dữ liệu trong Python', nameEn: 'Python data structures',
    description: 'list, tuple, dict, set, slicing và độ phức tạp của từng phép toán.',
    chapter: 1, difficulty: 'medium', minutes: 60, docs: ['doc_py_textbook', 'doc_my_yt_python'],
    prereq: ['cpt_py_syntax'], parent: 'cpt_py_syntax', tags: ['dict', 'list'],
  },
  {
    id: 'cpt_py_module', slug: 'py-module-file', courseId: 'crs_py',
    name: 'Module, tệp và ngoại lệ', nameEn: 'Modules, files and exceptions',
    description: 'Package, virtualenv, đọc ghi tệp, context manager và xử lý lỗi.',
    chapter: 2, difficulty: 'medium', minutes: 60, docs: ['doc_py_textbook'],
    prereq: ['cpt_py_syntax'], tags: ['Module', 'Ngoại lệ'],
  },
  {
    id: 'cpt_py_oop', slug: 'py-oop', courseId: 'crs_py',
    name: 'Lập trình hướng đối tượng trong Python', nameEn: 'OOP in Python',
    description: 'class, kế thừa, dunder method, property và dataclass.',
    chapter: 3, difficulty: 'medium', minutes: 70, docs: ['doc_py_textbook'],
    prereq: ['cpt_py_module'], related: ['cpt_java_class'], tags: ['class', 'dataclass'],
  },
  {
    id: 'cpt_py_numpy', slug: 'py-numpy', courseId: 'crs_py',
    name: 'NumPy', nameEn: 'NumPy',
    description: 'Mảng nhiều chiều, vector hoá, broadcasting và phép toán ma trận.',
    chapter: 4, difficulty: 'medium', minutes: 70, docs: ['doc_py_textbook'],
    prereq: ['cpt_py_collections'], tags: ['NumPy', 'Vector hoá'],
  },
  {
    id: 'cpt_py_pandas', slug: 'py-pandas', courseId: 'crs_py',
    name: 'pandas', nameEn: 'pandas',
    description: 'DataFrame, Series, lọc, gom nhóm, nối bảng và làm sạch dữ liệu.',
    chapter: 4, difficulty: 'medium', minutes: 80, docs: ['doc_py_textbook'],
    prereq: ['cpt_py_numpy'], tags: ['pandas', 'DataFrame'],
  },
  {
    id: 'cpt_py_visualization', slug: 'py-visualization', courseId: 'crs_py',
    name: 'Trực quan hoá dữ liệu', nameEn: 'Data visualization',
    description: 'matplotlib, seaborn, chọn loại biểu đồ phù hợp và đọc biểu đồ.',
    chapter: 5, difficulty: 'easy', minutes: 50, docs: ['doc_py_textbook'],
    prereq: ['cpt_py_pandas'], tags: ['matplotlib', 'Biểu đồ'],
  },
  {
    id: 'cpt_py_scripting', slug: 'py-scripting', courseId: 'crs_py',
    name: 'Tự động hoá và scripting', nameEn: 'Automation scripting',
    description: 'Gọi API, xử lý tệp hàng loạt, argparse và lập lịch tác vụ.',
    chapter: 5, difficulty: 'medium', minutes: 60, docs: ['doc_my_yt_python'],
    prereq: ['cpt_py_module', 'cpt_web_rest_api'], tags: ['Automation', 'CLI'],
  },

  /* ------------------------------- Trí tuệ nhân tạo ------------------------------- */
  {
    id: 'cpt_ai_agents', slug: 'ai-agents', courseId: 'crs_ai',
    name: 'Tác tử và môi trường', nameEn: 'Agents and environments',
    description: 'Khái niệm tác tử, môi trường quan sát được, tính xác định và hàm hiệu dụng.',
    chapter: 1, difficulty: 'easy', minutes: 50, docs: ['doc_ai_textbook'], decks: ['deck_ai_shared_ml'],
    tags: ['Tác tử', 'AI'],
  },
  {
    id: 'cpt_ai_search', slug: 'ai-search', courseId: 'crs_ai',
    name: 'Tìm kiếm mù và có thông tin', nameEn: 'Search algorithms',
    description: 'Tìm kiếm theo chiều rộng/sâu, chi phí đồng nhất và tìm kiếm A*.',
    chapter: 2, difficulty: 'medium', minutes: 80, docs: ['doc_ai_textbook'], decks: ['deck_ai_shared_ml'],
    prereq: ['cpt_ai_agents'], related: ['cpt_dsa_graph'], weight: 1.2, tags: ['A*', 'Heuristic'],
  },
  {
    id: 'cpt_ai_logic', slug: 'ai-logic', courseId: 'crs_ai',
    name: 'Logic và biểu diễn tri thức', nameEn: 'Logic and knowledge representation',
    description: 'Logic mệnh đề, logic vị từ, suy diễn và hợp giải.',
    chapter: 3, difficulty: 'hard', minutes: 80, docs: ['doc_ai_textbook'],
    prereq: ['cpt_ai_agents'], tags: ['Logic', 'Suy diễn'],
  },
  {
    id: 'cpt_ai_ml', slug: 'ai-ml-supervised', courseId: 'crs_ai',
    name: 'Học có giám sát', nameEn: 'Supervised learning',
    description: 'Hồi quy, phân loại, cây quyết định, SVM và quy trình huấn luyện.',
    chapter: 4, difficulty: 'hard', minutes: 100, docs: ['doc_ai_textbook'], decks: ['deck_ai_shared_ml'],
    prereq: ['cpt_ai_search', 'cpt_py_pandas'], weight: 1.4, tags: ['Học máy', 'Phân loại'],
  },
  {
    id: 'cpt_ai_eval', slug: 'ai-model-eval', courseId: 'crs_ai',
    name: 'Đánh giá mô hình', nameEn: 'Model evaluation',
    description: 'Chia tập dữ liệu, kiểm định chéo, precision/recall/F1 và overfitting.',
    chapter: 4, difficulty: 'medium', minutes: 70, docs: ['doc_ai_textbook'], decks: ['deck_ai_shared_ml'],
    prereq: ['cpt_ai_ml'], parent: 'cpt_ai_ml', weight: 1.2, tags: ['Overfitting', 'F1'],
  },
  {
    id: 'cpt_ai_neural', slug: 'ai-neural-net', courseId: 'crs_ai',
    name: 'Mạng nơ-ron và học sâu', nameEn: 'Neural networks and deep learning',
    description: 'Perceptron, hàm kích hoạt, lan truyền ngược, CNN và điều chỉnh siêu tham số.',
    chapter: 5, difficulty: 'hard', minutes: 110, docs: ['doc_ai_textbook'],
    prereq: ['cpt_ai_ml'], tags: ['Nơ-ron', 'Backprop'],
  },
  {
    id: 'cpt_ai_nlp', slug: 'ai-nlp', courseId: 'crs_ai',
    name: 'Xử lý ngôn ngữ tự nhiên', nameEn: 'Natural language processing',
    description: 'Biểu diễn văn bản, mô hình ngôn ngữ, embedding và đạo đức AI.',
    chapter: 6, difficulty: 'hard', minutes: 80, docs: ['doc_ai_textbook'], decks: ['deck_ai_shared_ml'],
    prereq: ['cpt_ai_neural'], tags: ['NLP', 'Embedding'],
  },
  {
    id: 'cpt_ai_llm', slug: 'ai-llm', courseId: 'crs_ai',
    name: 'Mô hình ngôn ngữ lớn & GenAI', nameEn: 'Large language models & GenAI',
    description: 'Kiến trúc Transformer, Prompt Engineering, RAG và Fine-tuning trong AI tạo sinh.',
    chapter: 6, difficulty: 'hard', minutes: 90, docs: ['doc_ai_textbook'], decks: ['deck_ai_shared_ml'],
    prereq: ['cpt_ai_nlp'], tags: ['LLM', 'Transformer', 'GenAI'],
  },
];

function chapterIdOf(courseId: string, chapter: number): string {
  return `ch_${courseId.replace('crs_', '')}_${chapter}`;
}

export const mockConcepts: Concept[] = conceptSeeds.map((seed) => {
  const info = COURSE_INFO[seed.courseId] ?? { name: 'Môn học', shortName: 'Môn' };
  return {
    id: seed.id,
    slug: seed.slug,
    courseId: seed.courseId,
    courseName: info.name,
    courseShortName: info.shortName,
    name: seed.name,
    nameEn: seed.nameEn,
    description: seed.description,
    chapterId: chapterIdOf(seed.courseId, seed.chapter),
    difficulty: seed.difficulty,
    estimatedMinutes: seed.minutes,
    documentIds: seed.docs,
    deckIds: seed.decks ?? [],
    weight: seed.weight ?? 1,
    tags: seed.tags,
  };
});

/** Quan hệ tiên quyết/liên quan/chứa — dựng từ seed để tránh gõ trùng */
export const mockConceptRelations: ConceptRelation[] = conceptSeeds.flatMap((seed) => {
  const relations: ConceptRelation[] = [];
  (seed.prereq ?? []).forEach((source) => {
    relations.push({ source, target: seed.id, kind: 'prerequisite', label: 'tiên quyết của' });
  });
  (seed.related ?? []).forEach((target) => {
    relations.push({ source: seed.id, target, kind: 'related', label: 'liên quan' });
  });
  if (seed.parent) {
    relations.push({ source: seed.parent, target: seed.id, kind: 'contains', label: 'bao gồm' });
  }
  return relations;
});

export function findMockConcept(id: string): Concept | undefined {
  return mockConcepts.find((concept) => concept.id === id);
}

export function findMockConceptsByCourse(courseId: string): Concept[] {
  return mockConcepts.filter((concept) => concept.courseId === courseId);
}

/** Khái niệm tiên quyết (trực tiếp) của một khái niệm */
export function prerequisitesOf(conceptId: string): string[] {
  return mockConceptRelations
    .filter((relation) => relation.target === conceptId && relation.kind === 'prerequisite')
    .map((relation) => relation.source);
}
