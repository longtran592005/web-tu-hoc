import { questionCacheKey } from '@/lib/ai-questions';
import { dayOffset } from '../mock-utils';
import type { AiCacheEntry, AiCitation, AiCorpusChunk, AiForumThread } from '@/types';

/**
 * Kho dữ liệu cho AI cố vấn (mốc 3).
 *
 * Gồm ba phần phục vụ đường ống phân luồng tiết kiệm AI:
 * 1. `mockCorpusChunks` — kho truy xuất (giáo trình/slide/video/nội dung bài giảng/ghi chú)
 *    cho 9 môn CNTT, kèm số trang PDF và mốc giây video để sinh trích dẫn.
 * 2. `mockCacheEntries` — 25 câu trả lời đã lưu (kênh miễn phí thứ hai).
 * 3. `mockForumThreads` — 10 chủ đề diễn đàn đã kiểm chứng (kênh miễn phí thứ ba).
 *
 * Từ khoá ở đây đã bỏ dấu để khớp trực tiếp với `tokenize()` của `lib/ai-questions`.
 */

const COURSE_NAMES: Record<string, string> = {
  crs_dsa: 'CTDL & GT',
  crs_db: 'CSDL',
  crs_net: 'Mạng MT',
  crs_os: 'HĐH',
  crs_c: 'Lập trình C',
  crs_java: 'OOP Java',
  crs_web: 'Web',
  crs_py: 'Python',
  crs_ai: 'AI',
};

const TITLES: Record<string, string> = {
  doc_dsa_textbook: 'Giáo trình Cấu trúc dữ liệu và Giải thuật',
  doc_dsa_slide_graph: 'Slide bài giảng - Chương 5: Đồ thị và thuật toán đồ thị',
  doc_dsa_youtube_linkedlist: 'Video bài giảng: Danh sách liên kết từ cơ bản đến nâng cao',
  doc_db_textbook: 'Giáo trình Cơ sở dữ liệu - Bản 2026',
  doc_db_slide_sql: 'Slide bài giảng - Chương 3: Ngôn ngữ SQL',
  doc_net_textbook: 'Giáo trình Mạng máy tính',
  doc_net_slide_routing: 'Slide bài giảng - Chương 4: Định tuyến và địa chỉ IP',
  doc_os_textbook: 'Giáo trình Hệ điều hành',
  doc_my_ppt_os: 'Slide ôn thi Hệ điều hành (tổng hợp từ lớp)',
  doc_c_textbook: 'Giáo trình Lập trình C và kỹ thuật gỡ lỗi',
  doc_java_textbook: 'Giáo trình Lập trình hướng đối tượng với Java',
  doc_my_pdf_java_oop: 'Tóm tắt Lập trình hướng đối tượng (bản mình tự soạn)',
  doc_web_textbook: 'Giáo trình Lập trình Web hiện đại',
  doc_ai_textbook: 'Giáo trình Trí tuệ nhân tạo',
  doc_py_textbook: 'Giáo trình Lập trình Python cho phân tích dữ liệu',
  doc_my_yt_sorting: 'Thuật toán sắp xếp trực quan hoá đầy đủ (bubble, merge, quick, heap)',
  doc_my_yt_python: 'Python cơ bản trong 4 giờ - tự học để làm đồ án dữ liệu',
  doc_my_yt_react: 'React hooks từ A đến Z - làm nền cho đồ án Web',
  doc_my_yt_sql: 'SQL nâng cao: window function, index và tối ưu truy vấn',
  doc_my_pdf_dsa_notes: 'Ghi chú tổng hợp CTDL&GT - bản in của mình',
  doc_my_note_normalization: 'Ghi chú chuẩn hoá 1NF - BCNF kèm bài tập mẫu',
  doc_com_os_summary: 'Tóm tắt Hệ điều hành trong 30 trang (cộng đồng chia sẻ)',
  doc_com_net_lab: 'Hướng dẫn làm bài lab mạng với Cisco Packet Tracer',
  doc_my_community_graph: 'Bộ bài tập đồ thị mình sưu tầm (đang chờ duyệt chia sẻ)',
  doc_my_video_mp4: 'Video bài giảng tự tải lên (mp4) - minh hoạ trình phát file',
};

interface ChunkSeed {
  id: string;
  kind: AiCorpusChunk['kind'];
  documentId: keyof typeof TITLES;
  courseId: keyof typeof COURSE_NAMES;
  chapterId?: string;
  pageNumber?: number;
  timeSeconds?: number;
  text: string;
  keywords: string[];
  fromSharedCache?: boolean;
}

const chunkSeeds: ChunkSeed[] = [
  /* ------------------------------- CTDL & GT ------------------------------- */
  {
    id: 'corp_dsa_1',
    kind: 'document',
    documentId: 'doc_dsa_textbook',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_2',
    pageNumber: 41,
    text: 'Danh sách liên kết là tập hợp các node được cấp phát động, mỗi node lưu dữ liệu và con trỏ tới node kế tiếp. Con trỏ head trỏ tới node đầu tiên và danh sách rỗng khi head bằng NULL.',
    keywords: ['danh', 'sach', 'lien', 'ket', 'node', 'head', 'null'],
  },
  {
    id: 'corp_dsa_2',
    kind: 'document',
    documentId: 'doc_dsa_textbook',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_2',
    pageNumber: 45,
    text: 'Chèn vào đầu danh sách liên kết đơn gồm ba bước: cấp phát node mới, gán next của node mới bằng head hiện tại, rồi cập nhật head bằng node mới. Độ phức tạp O(1). Muốn xoá một node phải lưu con trỏ tạm tới node cần xoá trước khi giải phóng bộ nhớ.',
    keywords: ['chen', 'xoa', 'node', 'dau', 'danh', 'sach', 'con', 'tro', 'tam', 'free', 'o(1)', 'phuc', 'tap'],
  },
  {
    id: 'corp_dsa_3',
    kind: 'document',
    documentId: 'doc_dsa_textbook',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_3',
    pageNumber: 148,
    text: 'Cây nhị phân tìm kiếm là cây nhị phân trong đó với mọi node, giá trị của mọi node trong cây con trái nhỏ hơn và trong cây con phải lớn hơn giá trị của node đó. Duyệt giữa cho dãy tăng dần.',
    keywords: ['cay', 'nhi', 'phan', 'tim', 'kiem', 'bst', 'duyet', 'dinh', 'nghia'],
  },
  {
    id: 'corp_dsa_4',
    kind: 'document',
    documentId: 'doc_dsa_textbook',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_5',
    pageNumber: 254,
    text: 'Thuật toán Dijkstra tìm đường đi ngắn nhất từ một đỉnh nguồn tới mọi đỉnh còn lại trên đồ thị có trọng số không âm. Độ phức tạp O((V + E) log V) khi dùng hàng đợi ưu tiên. Với trọng số âm phải dùng Bellman-Ford.',
    keywords: ['dijkstra', 'duong', 'di', 'ngan', 'nhat', 'do', 'thi', 'trong', 'so', 'am', 'bellman', 'ford'],
  },
  {
    id: 'corp_dsa_5',
    kind: 'document',
    documentId: 'doc_dsa_textbook',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_5',
    pageNumber: 262,
    text: 'Phát hiện chu trình trong danh sách liên kết dùng thuật toán hai con trỏ Floyd: con trỏ chậm đi một bước, con trỏ nhanh đi hai bước; nếu có chu trình hai con trỏ sẽ gặp nhau.',
    keywords: ['chu', 'trinh', 'floyd', 'hai', 'con', 'tro', 'nhanh', 'cham', 'cycle'],
  },
  {
    id: 'corp_dsa_6',
    kind: 'document',
    documentId: 'doc_dsa_textbook',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_6',
    pageNumber: 288,
    text: 'Sắp xếp trộn chia mảng làm hai nửa, sắp xếp từng nửa rồi trộn lại; độ phức tạp thời gian O(n log n) trong mọi trường hợp nhưng cần thêm bộ nhớ O(n).',
    keywords: ['sap', 'xep', 'tron', 'merge', 'sort', 'nlogn', 'chia', 'de', 'tri'],
  },
  {
    id: 'corp_dsa_vid_1',
    kind: 'video',
    documentId: 'doc_dsa_youtube_linkedlist',
    courseId: 'crs_dsa',
    timeSeconds: 640,
    text: 'Khi chèn node vào giữa danh sách liên kết, phải nối node mới với node phía sau TRƯỚC rồi mới nối node phía trước với node mới, nếu không sẽ mất phần đuôi danh sách.',
    keywords: ['chen', 'giua', 'danh', 'sach', 'thu', 'tu', 'con', 'tro', 'mat', 'duoi'],
  },
  {
    id: 'corp_dsa_vid_2',
    kind: 'video',
    documentId: 'doc_dsa_youtube_linkedlist',
    courseId: 'crs_dsa',
    timeSeconds: 1640,
    text: 'Thuật toán Floyd dùng hai con trỏ nhanh chậm để phát hiện chu trình với bộ nhớ O(1). Nếu chỉ đếm số bước thì không biết khi nào dừng.',
    keywords: ['floyd', 'chu', 'trinh', 'hai', 'con', 'tro', 'dem', 'buoc', 'dung'],
  },
  {
    id: 'corp_dsa_vid_3',
    kind: 'video',
    documentId: 'doc_dsa_youtube_linkedlist',
    courseId: 'crs_dsa',
    timeSeconds: 2400,
    text: 'Giải phóng bộ nhớ: luôn giữ con trỏ tạm trỏ tới node cần xoá, cập nhật liên kết của node trước, rồi mới gọi free để tránh rò rỉ và lỗi use-after-free.',
    keywords: ['giai', 'phong', 'bo', 'nho', 'free', 'use', 'after', 'ro', 'ri', 'tam', 'xoa', 'node', 'danh', 'sach', 'lien', 'ket'],
  },
  {
    id: 'corp_dsa_vid_4',
    kind: 'video',
    documentId: 'doc_my_yt_sorting',
    courseId: 'crs_dsa',
    timeSeconds: 700,
    text: 'Sắp xếp nhanh (quick sort) chọn chốt, phân hoạch mảng rồi đệ quy; trung bình O(n log n) nhưng trường hợp xấu nhất là O(n²) khi chốt luôn là phần tử nhỏ nhất hoặc lớn nhất.',
    keywords: ['quick', 'sort', 'sap', 'xep', 'nhanh', 'chot', 'pivot', 'phan', 'hoach'],
  },
  {
    id: 'corp_dsa_7',
    kind: 'document',
    documentId: 'doc_dsa_slide_graph',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_5',
    pageNumber: 12,
    text: 'Biểu diễn đồ thị bằng ma trận kề tốn O(V²) bộ nhớ, còn danh sách kề tốn O(V + E) nên phù hợp với đồ thị thưa.',
    keywords: ['bieu', 'dien', 'do', 'thi', 'ma', 'tran', 'ke', 'danh', 'sach', 'ke', 'thua'],
  },
  /* -------------------------------- CSDL -------------------------------- */
  {
    id: 'corp_db_1',
    kind: 'document',
    documentId: 'doc_db_textbook',
    courseId: 'crs_db',
    chapterId: 'ch_db_4',
    pageNumber: 142,
    text: 'Một quan hệ đạt dạng chuẩn 3NF nếu đạt 2NF và mọi thuộc tính không khoá đều không phụ thuộc bắc cầu vào khoá chính. 2NF loại bỏ phụ thuộc bộ phận.',
    keywords: ['chuan', 'hoa', '3nf', '2nf', 'phu', 'thuoc', 'bac', 'cau', 'khoa'],
  },
  {
    id: 'corp_db_2',
    kind: 'document',
    documentId: 'doc_db_textbook',
    courseId: 'crs_db',
    chapterId: 'ch_db_6',
    pageNumber: 208,
    text: 'Index B-cây hỗ trợ tìm kiếm theo khoảng hiệu quả nhờ cấu trúc cây cân bằng. Truy vấn bao phủ (covering query) chỉ đọc index mà không cần đọc bảng gốc. Bọc hàm lên cột sẽ làm mất tính sargable và khiến index không được dùng.',
    keywords: ['index', 'b', 'cay', 'truy', 'van', 'toi', 'uu', 'covering', 'sargable', 'where', 'year'],
  },
  {
    id: 'corp_db_3',
    kind: 'document',
    documentId: 'doc_db_textbook',
    courseId: 'crs_db',
    chapterId: 'ch_db_5',
    pageNumber: 176,
    text: 'Giao dịch phải đảm bảo bốn tính chất ACID. Mức cô lập thấp hơn cho phép đọc bẩn hoặc đọc không lặp lại; mức cô lập cao hơn làm giảm đồng thời.',
    keywords: ['giao', 'dich', 'acid', 'co', 'lap', 'doc', 'ban', 'dong', 'thoi'],
  },
  {
    id: 'corp_db_4',
    kind: 'document',
    documentId: 'doc_db_slide_sql',
    courseId: 'crs_db',
    chapterId: 'ch_db_3',
    pageNumber: 30,
    text: 'Hàm cửa sổ (window function) tính toán trên một nhóm dòng liên quan mà không gộp chúng lại, ví dụ ROW_NUMBER, RANK, SUM OVER (PARTITION BY … ORDER BY …).',
    keywords: ['window', 'function', 'cua', 'so', 'row_number', 'rank', 'over', 'partition'],
  },
  {
    id: 'corp_db_vid_1',
    kind: 'video',
    documentId: 'doc_my_yt_sql',
    courseId: 'crs_db',
    timeSeconds: 1200,
    text: 'Composite index chỉ hữu ích khi truy vấn dùng tiền tố trái của chỉ mục. Thứ tự cột trong chỉ mục quyết định khả năng lọc, nên đặt cột có tính chọn lọc cao lên trước.',
    keywords: ['composite', 'index', 'chi', 'muc', 'to', 'hop', 'tien', 'to', 'trai', 'thu', 'tu', 'cot', 'chon', 'loc', 'don', 'nhieu'],
  },
  {
    id: 'corp_db_5',
    kind: 'document',
    documentId: 'doc_my_note_normalization',
    courseId: 'crs_db',
    chapterId: 'ch_db_4',
    pageNumber: 3,
    text: 'Ghi chú của mình: khi tách bảng để đạt 3NF, phải kiểm tra phân rã không mất thông tin bằng phép nối tự nhiên và bảo toàn phụ thuộc hàm.',
    keywords: ['phan', 'ra', 'khong', 'mat', 'thong', 'tin', 'noi', 'tu', 'nhien', 'bao', 'toan'],
  },
  /* ------------------------------- Mạng máy tính ------------------------------- */
  {
    id: 'corp_net_1',
    kind: 'document',
    documentId: 'doc_net_textbook',
    courseId: 'crs_net',
    chapterId: 'ch_net_3',
    pageNumber: 96,
    text: 'TCP thiết lập kết nối bằng ba bước bắt tay (SYN, SYN-ACK, ACK), đảm bảo truyền tin cậy theo thứ tự và điều khiển tắc nghẽn bằng cửa sổ trượt.',
    keywords: ['tcp', 'ba', 'buoc', 'bat', 'tay', 'syn', 'ack', 'cua', 'so', 'truot', 'tac', 'nghen'],
  },
  {
    id: 'corp_net_2',
    kind: 'document',
    documentId: 'doc_net_textbook',
    courseId: 'crs_net',
    chapterId: 'ch_net_4',
    pageNumber: 210,
    text: 'IPv4 dài 32 bit gồm phần mạng và phần host; chia mạng con (subnetting) bằng mặt nạ, còn định tuyến liên mạng dùng bảng định tuyến và giao thức OSPF trong nội bộ.',
    keywords: ['ipv4', 'subnet', 'mat', 'na', 'dinh', 'tuyen', 'ospf', 'bang', 'dinh', 'tuyen'],
  },
  {
    id: 'corp_net_3',
    kind: 'document',
    documentId: 'doc_net_slide_routing',
    courseId: 'crs_net',
    chapterId: 'ch_net_4',
    pageNumber: 25,
    text: 'UDP không thiết lập kết nối, không đảm bảo thứ tự nhưng độ trễ thấp nên phù hợp với truyền video, DNS và game trực tuyến.',
    keywords: ['udp', 'khong', 'ket', 'noi', 'do', 'tre', 'thap', 'dns', 'video', 'game'],
  },
  {
    id: 'corp_net_4',
    kind: 'document',
    documentId: 'doc_net_textbook',
    courseId: 'crs_net',
    chapterId: 'ch_net_2',
    pageNumber: 58,
    text: 'DNS phân giải tên miền thành địa chỉ IP theo cơ chế phân cấp: root, TLD, máy chủ có thẩm quyền và bộ nhớ đệm đệ quy.',
    keywords: ['dns', 'phan', 'giai', 'ten', 'mien', 'dia', 'chi', 'ip', 'tld', 'cache'],
  },
  {
    id: 'corp_net_5',
    kind: 'document',
    documentId: 'doc_com_net_lab',
    courseId: 'crs_net',
    pageNumber: 7,
    text: 'Bài lab Cisco Packet Tracer: cấu hình địa chỉ IP cho từng interface, bật định tuyến, rồi dùng lệnh ping và traceroute để kiểm tra kết nối giữa các subnet.',
    keywords: ['packet', 'tracer', 'lab', 'ping', 'traceroute', 'kiem', 'tra', 'ket', 'noi'],
  },
  /* ------------------------------- Hệ điều hành ------------------------------- */
  {
    id: 'corp_os_1',
    kind: 'document',
    documentId: 'doc_os_textbook',
    courseId: 'crs_os',
    chapterId: 'ch_os_4',
    pageNumber: 88,
    text: 'Bốn điều kiện cần để xảy ra bế tắc: loại trừ tương hỗ, giữ và chờ, không tước đoạt được và chờ vòng. Phá vỡ một trong bốn điều kiện là cách phòng tránh bế tắc.',
    keywords: ['be', 'tac', 'deadlock', 'bon', 'dieu', 'kien', 'loai', 'tru', 'tuong', 'ho', 'giu', 'cho', 'vong'],
  },
  {
    id: 'corp_os_2',
    kind: 'document',
    documentId: 'doc_os_textbook',
    courseId: 'crs_os',
    chapterId: 'ch_os_3',
    pageNumber: 92,
    text: 'Định thời Round Robin cấp CPU cho từng tiến trình theo lượng tử thời gian (quantum) cố định; muốn tính thời gian chờ trung bình phải vẽ biểu đồ Gantt rồi cộng thời gian chờ của từng tiến trình.',
    keywords: ['round', 'robin', 'dinh', 'thoi', 'cpu', 'quantum', 'thoi', 'gian', 'cho', 'gantt'],
  },
  {
    id: 'corp_os_3',
    kind: 'document',
    documentId: 'doc_os_textbook',
    courseId: 'crs_os',
    chapterId: 'ch_os_4',
    pageNumber: 150,
    text: 'Bộ nhớ ảo cho phép tiến trình dùng không gian địa chỉ lớn hơn RAM thật nhờ phân trang; khi thiếu trang xảy ra lỗi trang và hệ điều hành phải thay trang theo thuật toán LRU hoặc FIFO.',
    keywords: ['bo', 'nho', 'ao', 'phan', 'trang', 'loi', 'trang', 'thay', 'trang', 'lru', 'fifo'],
  },
  {
    id: 'corp_os_4',
    kind: 'document',
    documentId: 'doc_com_os_summary',
    courseId: 'crs_os',
    pageNumber: 12,
    text: 'Tóm tắt cộng đồng: semaphore là biến đếm dùng cho đồng bộ hoá, mutex là khoá nhị phân đảm bảo loại trừ tương hỗ; monitor gói dữ liệu và thao tác trong một khối đồng bộ.',
    keywords: ['semaphore', 'mutex', 'monitor', 'dong', 'bo', 'hoa', 'loai', 'tru'],
  },
  {
    id: 'corp_os_5',
    kind: 'document',
    documentId: 'doc_my_ppt_os',
    courseId: 'crs_os',
    chapterId: 'ch_os_3',
    pageNumber: 8,
    text: 'Slide ôn thi: so sánh FCFS, SJF và Round Robin. SJF cho thời gian chờ trung bình nhỏ nhất nhưng cần biết trước thời gian chạy, nên thực tế dùng SJF với dự đoán.',
    keywords: ['fcfs', 'sjf', 'round', 'robin', 'so', 'sanh', 'thoi', 'gian', 'cho', 'trung', 'binh'],
  },
  /* ------------------------------- Lập trình C ------------------------------- */
  {
    id: 'corp_c_1',
    kind: 'document',
    documentId: 'doc_c_textbook',
    courseId: 'crs_c',
    chapterId: 'ch_c_3',
    pageNumber: 88,
    text: 'Con trỏ lưu địa chỉ của biến. Tên mảng suy biến thành con trỏ tới phần tử đầu, nên a[i] tương đương *(a + i); số học con trỏ tự nhân với kích thước kiểu dữ liệu.',
    keywords: ['con', 'tro', 'pointer', 'mang', 'array', 'dia', 'chi', 'so', 'hoc'],
  },
  {
    id: 'corp_c_2',
    kind: 'document',
    documentId: 'doc_c_textbook',
    courseId: 'crs_c',
    chapterId: 'ch_c_4',
    pageNumber: 132,
    text: 'malloc cấp phát vùng nhớ trên heap và trả về void*, cần ép kiểu và luôn kiểm tra NULL. Quên free gây rò rỉ bộ nhớ; dùng sau free gây lỗi use-after-free.',
    keywords: ['malloc', 'calloc', 'realloc', 'free', 'heap', 'ro', 'ri', 'bo', 'nho', 'null'],
  },
  {
    id: 'corp_c_3',
    kind: 'document',
    documentId: 'doc_c_textbook',
    courseId: 'crs_c',
    chapterId: 'ch_c_5',
    pageNumber: 168,
    text: 'Khi gỡ lỗi, nên bật cảnh báo -Wall -Wextra, chạy valgrind để phát hiện rò rỉ và lỗi truy cập bộ nhớ; dùng gdb với breakpoint để lần theo luồng thực thi.',
    keywords: ['gdb', 'valgrind', 'go', 'loi', 'debug', 'wall', 'wextra', 'breakpoint'],
  },
  {
    id: 'corp_c_4',
    kind: 'document',
    documentId: 'doc_c_textbook',
    courseId: 'crs_c',
    chapterId: 'ch_c_1',
    pageNumber: 40,
    text: 'Lỗi kinh điển của người mới học C: dùng dấu = thay vì == trong điều kiện if, quên khởi tạo biến, và truy cập mảng vượt biên dẫn tới hành vi không xác định.',
    keywords: ['loi', 'if', 'dau', 'bang', 'khoi', 'tao', 'mang', 'vuot', 'bien', 'undefined'],
  },
  /* ----------------------------- Lập trình Java (OOP) ----------------------------- */
  {
    id: 'corp_java_1',
    kind: 'document',
    documentId: 'doc_java_textbook',
    courseId: 'crs_java',
    chapterId: 'ch_java_2',
    pageNumber: 88,
    text: 'Đa hình cho phép gọi phương thức của lớp con thông qua tham chiếu lớp cha; phương thức được quyết định tại thời điểm chạy (dynamic dispatch). Nạp chồng quyết định lúc biên dịch.',
    keywords: ['da', 'hinh', 'polymorphism', 'ke', 'thua', 'ghi', 'de', 'override', 'nap', 'chong'],
  },
  {
    id: 'corp_java_2',
    kind: 'document',
    documentId: 'doc_java_textbook',
    courseId: 'crs_java',
    chapterId: 'ch_java_3',
    pageNumber: 140,
    text: 'Collection trong Java: List giữ thứ tự và cho phép trùng, Set không trùng, Map ánh xạ khoá sang giá trị. HashMap trung bình O(1), TreeMap O(log n).',
    keywords: ['collection', 'list', 'set', 'map', 'hashmap', 'treemap', 'generic', 'iterator'],
  },
  {
    id: 'corp_java_3',
    kind: 'document',
    documentId: 'doc_java_textbook',
    courseId: 'crs_java',
    chapterId: 'ch_java_4',
    pageNumber: 196,
    text: 'Xử lý ngoại lệ: checked exception bắt buộc khai báo hoặc bắt, unchecked exception phát sinh lúc chạy. Dùng try-with-resources để tự đóng tài nguyên.',
    keywords: ['ngoai', 'le', 'exception', 'try', 'catch', 'checked', 'unchecked', 'resource'],
  },
  {
    id: 'corp_java_4',
    kind: 'document',
    documentId: 'doc_my_pdf_java_oop',
    courseId: 'crs_java',
    chapterId: 'ch_java_1',
    pageNumber: 5,
    text: 'Tóm tắt của mình: bốn tính chất OOP là đóng gói, kế thừa, đa hình và trừu tượng. Đóng gói dùng private + getter/setter để kiểm soát truy cập.',
    keywords: ['oop', 'dong', 'goi', 'ke', 'thua', 'da', 'hinh', 'truu', 'tuong', 'encapsulation'],
  },
  /* ------------------------------- Lập trình Web ------------------------------- */
  {
    id: 'corp_web_1',
    kind: 'document',
    documentId: 'doc_web_textbook',
    courseId: 'crs_web',
    chapterId: 'ch_web_3',
    pageNumber: 96,
    text: 'DOM là biểu diễn dạng cây của tài liệu HTML, cho phép JavaScript truy cập và thay đổi cấu trúc, nội dung và kiểu dáng của trang. Uỷ quyền sự kiện giúp giảm số listener.',
    keywords: ['dom', 'cay', 'html', 'javascript', 'su', 'kien', 'event', 'delegation'],
  },
  {
    id: 'corp_web_2',
    kind: 'document',
    documentId: 'doc_web_textbook',
    courseId: 'crs_web',
    chapterId: 'ch_web_4',
    pageNumber: 210,
    text: 'useEffect đồng bộ component với hệ thống ngoài và cần hàm dọn dẹp. Ở React StrictMode thời điểm phát triển, effect chạy hai lần để phát hiện thiếu cleanup — đây không phải lỗi.',
    keywords: ['useeffect', 'react', 'hook', 'cleanup', 'strictmode', 'chay', 'hai', 'lan'],
  },
  {
    id: 'corp_web_3',
    kind: 'document',
    documentId: 'doc_web_textbook',
    courseId: 'crs_web',
    chapterId: 'ch_web_5',
    pageNumber: 268,
    text: 'REST API dùng HTTP method và mã trạng thái đúng nghĩa; xác thực bằng JWT nên đặt trong cookie httpOnly để tránh XSS đánh cắp token, kèm CORS và CSRF khi cần.',
    keywords: ['rest', 'api', 'jwt', 'cookie', 'httponly', 'xss', 'cors', 'csrf', 'xac', 'thuc'],
  },
  {
    id: 'corp_web_vid_1',
    kind: 'video',
    documentId: 'doc_my_yt_react',
    courseId: 'crs_web',
    timeSeconds: 900,
    text: 'Race condition khi gọi API trong useEffect: nếu component unmount hoặc tham số đổi nhanh, phản hồi cũ có thể ghi đè kết quả mới. Dùng AbortController trong hàm cleanup để huỷ request.',
    keywords: ['race', 'condition', 'abortcontroller', 'useeffect', 'api', 'unmount', 'cleanup'],
  },
  {
    id: 'corp_web_vid_2',
    kind: 'video',
    documentId: 'doc_my_yt_react',
    courseId: 'crs_web',
    timeSeconds: 1800,
    text: 'useMemo và useCallback chỉ nên dùng khi đã đo được vấn đề hiệu năng; lạm dụng sẽ làm code khó đọc và thêm chi phí so sánh phụ thuộc.',
    keywords: ['usememo', 'usecallback', 'hieu', 'nang', 'performance', 'toi', 'uu'],
  },
  /* ------------------------------- Python ------------------------------- */
  {
    id: 'corp_py_1',
    kind: 'document',
    documentId: 'doc_py_textbook',
    courseId: 'crs_py',
    chapterId: 'ch_py_1',
    pageNumber: 60,
    text: 'Trong Python, list là mảng động có thứ tự, dict là bảng băm lưu cặp khoá - giá trị, set lưu phần tử không trùng. Cú pháp comprehension giúp tạo dữ liệu ngắn gọn.',
    keywords: ['python', 'list', 'dict', 'set', 'tuple', 'comprehension'],
  },
  {
    id: 'corp_py_2',
    kind: 'document',
    documentId: 'doc_py_textbook',
    courseId: 'crs_py',
    chapterId: 'ch_py_4',
    pageNumber: 180,
    text: 'pandas DataFrame dùng để đọc, làm sạch và gom nhóm dữ liệu. Vector hoá thay cho vòng lặp giúp chạy nhanh hơn nhiều lần nhờ tận dụng NumPy ở tầng C.',
    keywords: ['pandas', 'dataframe', 'numpy', 'vector', 'hoa', 'groupby', 'lam', 'sach'],
  },
  {
    id: 'corp_py_vid_1',
    kind: 'video',
    documentId: 'doc_my_yt_python',
    courseId: 'crs_py',
    timeSeconds: 900,
    text: 'Đọc tệp CSV bằng pandas.read_csv, xử lý giá trị thiếu với fillna hoặc dropna, rồi lưu kết quả bằng to_csv; luôn đặt encoding="utf-8" cho dữ liệu tiếng Việt.',
    keywords: ['csv', 'pandas', 'read_csv', 'fillna', 'dropna', 'encoding', 'utf', '8'],
  },
  /* ------------------------------- Trí tuệ nhân tạo ------------------------------- */
  {
    id: 'corp_ai_1',
    kind: 'document',
    documentId: 'doc_ai_textbook',
    courseId: 'crs_ai',
    chapterId: 'ch_ai_2',
    pageNumber: 45,
    text: 'Thuật toán A* kết hợp chi phí đã đi g(n) với heuristic h(n). Nếu heuristic chấp nhận được (không đánh giá cao hơn chi phí thật) thì A* tìm được đường đi tối ưu.',
    keywords: ['a', 'sao', 'astar', 'heuristic', 'tim', 'kiem', 'toi', 'uu', 'admissible'],
  },
  {
    id: 'corp_ai_2',
    kind: 'document',
    documentId: 'doc_ai_textbook',
    courseId: 'crs_ai',
    chapterId: 'ch_ai_4',
    pageNumber: 120,
    text: 'Học có giám sát cần dữ liệu gán nhãn; đánh giá mô hình bằng cách chia tập huấn luyện/kiểm định/kiểm tra để phát hiện quá khớp (overfitting).',
    keywords: ['hoc', 'co', 'giam', 'sat', 'supervised', 'overfitting', 'train', 'test', 'danh', 'gia'],
  },
  {
    id: 'corp_ai_3',
    kind: 'document',
    documentId: 'doc_ai_textbook',
    courseId: 'crs_ai',
    chapterId: 'ch_ai_5',
    pageNumber: 240,
    text: 'Mạng nơ-ron lan truyền ngược tính gradient của hàm mất mát theo từng trọng số rồi cập nhật bằng thuật toán tối ưu như SGD hoặc Adam; cần chuẩn hoá dữ liệu đầu vào.',
    keywords: ['mang', 'no', 'ron', 'lan', 'truyen', 'nguoc', 'backpropagation', 'gradient', 'adam'],
  },
  {
    id: 'corp_ai_4',
    kind: 'document',
    documentId: 'doc_ai_textbook',
    courseId: 'crs_ai',
    chapterId: 'ch_ai_6',
    pageNumber: 300,
    text: 'Thiên lệch trong AI có thể đến từ dữ liệu huấn luyện không đại diện hoặc từ nhãn do con người gán. Cần kiểm thử công bằng và ghi rõ giới hạn của mô hình.',
    keywords: ['thien', 'lech', 'bias', 'dao', 'duc', 'ai', 'cong', 'bang', 'gioi', 'han'],
  },
  /* ---------------- Nội dung bài giảng do giảng viên biên soạn (Bổ sung B) ---------------- */
  {
    id: 'corp_note_1',
    kind: 'lecture-note',
    documentId: 'doc_dsa_textbook',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_2',
    pageNumber: 45,
    text: 'Nội dung bài giảng (thầy Nhung): khi cài danh sách liên kết đơn, hãy vẽ hình ba bước chèn đầu rồi mới viết mã. Nhớ cập nhật head CUỐI CÙNG để không mất danh sách.',
    keywords: ['noi', 'dung', 'bai', 'giang', 'danh', 'sach', 'lien', 'ket', 'chen', 'dau', 'head'],
  },
  {
    id: 'corp_note_2',
    kind: 'lecture-note',
    documentId: 'doc_web_textbook',
    courseId: 'crs_web',
    chapterId: 'ch_web_4',
    pageNumber: 210,
    text: 'Nội dung bài giảng (cô Ngọc): luôn viết hàm cleanup cho useEffect khi đăng ký listener hoặc gọi API. Trả hàm huỷ trong chính useEffect để tránh rò rỉ bộ nhớ.',
    keywords: ['noi', 'dung', 'bai', 'giang', 'useeffect', 'cleanup', 'listener', 'api', 'ro', 'ri'],
  },
  /* ---------------- Ghi chú cá nhân của sinh viên (kênh truy xuất hợp lệ) ---------------- */
  {
    id: 'corp_mynote_1',
    kind: 'personal-note',
    documentId: 'doc_my_pdf_dsa_notes',
    courseId: 'crs_dsa',
    chapterId: 'ch_dsa_5',
    pageNumber: 6,
    text: 'Ghi chú của mình về đồ thị: Dijkstra sai với trọng số âm; nhớ phân biệt đồ thị có hướng và vô hướng trước khi chọn thuật toán; BFS dùng hàng đợi, DFS dùng ngăn xếp đệ quy.',
    keywords: ['ghi', 'chu', 'do', 'thi', 'dijkstra', 'trong', 'so', 'am', 'bfs', 'dfs', 'co', 'huong'],
  },
];

export const mockCorpusChunks: AiCorpusChunk[] = chunkSeeds.map((seed) => ({
  id: seed.id,
  kind: seed.kind,
  documentId: seed.documentId,
  documentTitle: TITLES[seed.documentId],
  courseId: seed.courseId,
  courseName: COURSE_NAMES[seed.courseId],
  chapterId: seed.chapterId,
  pageNumber: seed.pageNumber,
  timeSeconds: seed.timeSeconds,
  text: seed.text,
  keywords: seed.keywords,
  fromSharedCache: seed.fromSharedCache ?? true,
}));

/* ============================ CACHE NGỮ NGHĨA MẪU ============================ */

interface CacheSeed {
  id: string;
  question: string;
  answer: string;
  origin: AiCacheEntry['origin'];
  citation: AiCitation;
  courseId: string;
  hitCount: number;
}

function citation(input: Omit<AiCitation, 'id' | 'relevance' | 'fromSharedCache'> & { id?: string; relevance?: number }): AiCitation {
  return {
    id: input.id ?? `cit_${input.documentId ?? 'x'}_${input.pageNumber ?? input.timeSeconds ?? 0}`,
    kind: input.kind,
    title: input.title,
    subtitle: input.subtitle,
    documentId: input.documentId,
    pageNumber: input.pageNumber,
    timeSeconds: input.timeSeconds,
    timeLabel: input.timeLabel,
    snippet: input.snippet,
    relevance: input.relevance ?? 0.9,
    fromSharedCache: true,
  };
}

const cacheSeeds: CacheSeed[] = [
  {
    id: 'cache_dsa_1',
    question: 'Vì sao chèn vào giữa danh sách liên kết là O(n)?',
    answer:
      'Vì phải **duyệt từ head** để tìm vị trí chèn nên chi phí là O(n). Chỉ khi đã có sẵn con trỏ tới node trước vị trí chèn thì thao tác nối mới là O(1). [1]',
    origin: 'cache',
    courseId: 'crs_dsa',
    hitCount: 42,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_dsa_textbook,
      subtitle: 'Chương 2. Danh sách liên kết',
      documentId: 'doc_dsa_textbook',
      pageNumber: 45,
      snippet: 'Chèn vào đầu danh sách liên kết đơn gồm ba bước: cấp phát node mới, gán next của node mới bằng head hiện tại, rồi cập nhật head bằng node mới. Độ phức tạp O(1).',
    }),
  },
  {
    id: 'cache_dsa_2',
    question: 'Tại sao phải lưu con trỏ tạm trước khi giải phóng một node?',
    answer:
      'Sau khi `free`, vùng nhớ không còn hợp lệ. Nếu đọc trường `next` sau khi free sẽ gây lỗi use-after-free và bạn mất khả năng truy cập phần còn lại của danh sách. [1]',
    origin: 'cache',
    courseId: 'crs_dsa',
    hitCount: 31,
    citation: citation({
      kind: 'video',
      title: TITLES.doc_dsa_youtube_linkedlist,
      subtitle: 'Phần 4: Xoá node và giải phóng bộ nhớ',
      documentId: 'doc_dsa_youtube_linkedlist',
      timeSeconds: 2400,
      timeLabel: '40:00',
      snippet: 'Luôn giữ con trỏ tạm trỏ tới node cần xoá, cập nhật liên kết của node trước, rồi mới gọi free để tránh rò rỉ và lỗi use-after-free.',
    }),
  },
  {
    id: 'cache_dsa_3',
    question: 'Dijkstra có dùng được với đồ thị có trọng số âm không?',
    answer:
      'Không. Với trọng số âm, kết luận "đã tối ưu" của Dijkstra trở nên sai. Hãy dùng **Bellman-Ford** O(V·E) hoặc Johnson cho đồ thị thưa. [1]',
    origin: 'cache',
    courseId: 'crs_dsa',
    hitCount: 58,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_dsa_textbook,
      subtitle: 'Chương 6. Đồ thị và thuật toán đồ thị',
      documentId: 'doc_dsa_textbook',
      pageNumber: 254,
      snippet: 'Thuật toán Dijkstra tìm đường đi ngắn nhất từ một đỉnh nguồn tới mọi đỉnh còn lại trên đồ thị có trọng số không âm.',
    }),
  },
  {
    id: 'cache_dsa_4',
    question: 'Độ phức tạp của sắp xếp trộn là bao nhiêu?',
    answer:
      'Sắp xếp trộn có độ phức tạp thời gian **O(n log n)** trong mọi trường hợp nhưng cần thêm bộ nhớ O(n) cho mảng tạm. [1]',
    origin: 'cache',
    courseId: 'crs_dsa',
    hitCount: 22,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_dsa_textbook,
      subtitle: 'Chương 6. Sắp xếp và tìm kiếm',
      documentId: 'doc_dsa_textbook',
      pageNumber: 288,
      snippet: 'Sắp xếp trộn chia mảng làm hai nửa, sắp xếp từng nửa rồi trộn lại; độ phức tạp thời gian O(n log n).',
    }),
  },
  {
    id: 'cache_dsa_5',
    question: 'Sự khác nhau giữa 2NF và 3NF là gì?',
    answer:
      '**2NF** loại bỏ phụ thuộc bộ phận vào khoá chính; **3NF** loại bỏ thêm phụ thuộc bắc cầu giữa thuộc tính không khoá và khoá chính. Mọi quan hệ 3NF đều đạt 2NF. [1]',
    origin: 'cache',
    courseId: 'crs_db',
    hitCount: 47,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_db_textbook,
      subtitle: 'Chương 4. Chuẩn hoá dữ liệu',
      documentId: 'doc_db_textbook',
      pageNumber: 142,
      snippet: 'Một quan hệ đạt dạng chuẩn 3NF nếu đạt 2NF và mọi thuộc tính không khoá đều không phụ thuộc bắc cầu vào khoá chính.',
    }),
  },
  {
    id: 'cache_db_1',
    question: 'Vì sao WHERE YEAR(ngay_tao) = 2026 không dùng được index?',
    answer:
      'Vì đã bọc hàm lên cột nên biểu thức mất tính **sargable**, hệ quản trị không dùng được index. Hãy viết thành khoảng so sánh `ngay_tao >= … AND ngay_tao < …`. [1]',
    origin: 'cache',
    courseId: 'crs_db',
    hitCount: 39,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_db_textbook,
      subtitle: 'Chương 6. Chỉ mục và tối ưu truy vấn',
      documentId: 'doc_db_textbook',
      pageNumber: 208,
      snippet: 'Bọc hàm lên cột sẽ làm mất tính sargable và khiến index không được dùng.',
    }),
  },
  {
    id: 'cache_db_2',
    question: 'Khi nào nên dùng composite index?',
    answer:
      'Chỉ mục tổ hợp hữu ích khi truy vấn dùng **tiền tố trái** của chỉ mục. Đặt cột có tính chọn lọc cao lên trước để lọc nhanh hơn. [1]',
    origin: 'cache',
    courseId: 'crs_db',
    hitCount: 18,
    citation: citation({
      kind: 'video',
      title: TITLES.doc_my_yt_sql,
      subtitle: 'Phần 3: Index và tối ưu truy vấn',
      documentId: 'doc_my_yt_sql',
      timeSeconds: 1200,
      timeLabel: '20:00',
      snippet: 'Composite index chỉ hữu ích khi truy vấn dùng tiền tố trái của chỉ mục.',
    }),
  },
  {
    id: 'cache_db_3',
    question: 'Hàm cửa sổ trong SQL khác gì GROUP BY?',
    answer:
      '`GROUP BY` gộp nhiều dòng thành một dòng; **hàm cửa sổ** (`OVER (PARTITION BY …)`) tính trên nhóm dòng mà vẫn giữ nguyên số dòng. [1]',
    origin: 'cache',
    courseId: 'crs_db',
    hitCount: 26,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_db_slide_sql,
      subtitle: 'Chương 3. Ngôn ngữ SQL',
      documentId: 'doc_db_slide_sql',
      pageNumber: 30,
      snippet: 'Hàm cửa sổ tính toán trên một nhóm dòng liên quan mà không gộp chúng lại.',
    }),
  },
  {
    id: 'cache_db_4',
    question: 'ACID là gì?',
    answer:
      'ACID gồm **A**tomicity, **C**onsistency, **I**solation và **D**urability — bốn tính chất bắt buộc của một giao dịch cơ sở dữ liệu. [1]',
    origin: 'cache',
    courseId: 'crs_db',
    hitCount: 33,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_db_textbook,
      subtitle: 'Chương 5. Giao dịch và điều khiển đồng thời',
      documentId: 'doc_db_textbook',
      pageNumber: 176,
      snippet: 'Giao dịch phải đảm bảo bốn tính chất ACID.',
    }),
  },
  {
    id: 'cache_net_1',
    question: 'TCP thiết lập kết nối như thế nào?',
    answer:
      'TCP dùng **bắt tay ba bước**: client gửi SYN, server trả SYN-ACK, client gửi ACK. Sau đó dữ liệu truyền tin cậy theo thứ tự với cửa sổ trượt. [1]',
    origin: 'cache',
    courseId: 'crs_net',
    hitCount: 44,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_net_textbook,
      subtitle: 'Chương 3. Tầng giao vận',
      documentId: 'doc_net_textbook',
      pageNumber: 96,
      snippet: 'TCP thiết lập kết nối bằng ba bước bắt tay (SYN, SYN-ACK, ACK).',
    }),
  },
  {
    id: 'cache_net_2',
    question: 'Vì sao UDP phù hợp với truyền video?',
    answer:
      'UDP **không thiết lập kết nối** và không đảm bảo thứ tự nên độ trễ thấp, phù hợp với video trực tuyến, DNS và game nơi mất mát nhỏ được chấp nhận. [1]',
    origin: 'cache',
    courseId: 'crs_net',
    hitCount: 21,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_net_slide_routing,
      subtitle: 'Chương 4. Định tuyến và địa chỉ IP',
      documentId: 'doc_net_slide_routing',
      pageNumber: 25,
      snippet: 'UDP không thiết lập kết nối, không đảm bảo thứ tự nhưng độ trễ thấp.',
    }),
  },
  {
    id: 'cache_net_3',
    question: 'Subnetting là gì?',
    answer:
      'Subnetting là chia một mạng IP thành nhiều mạng con bằng **mặt nạ mạng**, giúp quản lý địa chỉ và giảm miền quảng bá. [1]',
    origin: 'cache',
    courseId: 'crs_net',
    hitCount: 15,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_net_textbook,
      subtitle: 'Chương 4. Tầng mạng',
      documentId: 'doc_net_textbook',
      pageNumber: 210,
      snippet: 'IPv4 dài 32 bit gồm phần mạng và phần host; chia mạng con bằng mặt nạ.',
    }),
  },
  {
    id: 'cache_net_4',
    question: 'DNS phân giải tên miền như thế nào?',
    answer:
      'DNS phân giải theo cơ chế **phân cấp**: hỏi root, TLD rồi máy chủ có thẩm quyền, và lưu kết quả vào bộ nhớ đệm để trả lời nhanh cho các lần sau. [1]',
    origin: 'cache',
    courseId: 'crs_net',
    hitCount: 12,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_net_textbook,
      subtitle: 'Chương 2. Tầng ứng dụng',
      documentId: 'doc_net_textbook',
      pageNumber: 58,
      snippet: 'DNS phân giải tên miền thành địa chỉ IP theo cơ chế phân cấp.',
    }),
  },
  {
    id: 'cache_os_1',
    question: 'Bốn điều kiện cần để xảy ra bế tắc là gì?',
    answer:
      'Loại trừ tương hỗ, **giữ và chờ**, không tước đoạt được và **chờ vòng**. Phá vỡ một trong bốn điều kiện là cách phòng tránh bế tắc. [1]',
    origin: 'cache',
    courseId: 'crs_os',
    hitCount: 37,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_os_textbook,
      subtitle: 'Chương 4. Bế tắc và quản lý bộ nhớ',
      documentId: 'doc_os_textbook',
      pageNumber: 88,
      snippet: 'Bốn điều kiện cần để xảy ra bế tắc: loại trừ tương hỗ, giữ và chờ, không tước đoạt được và chờ vòng.',
    }),
  },
  {
    id: 'cache_os_2',
    question: 'Làm sao tính thời gian chờ trung bình của Round Robin?',
    answer:
      'Vẽ **biểu đồ Gantt** cho từng lượng tử thời gian, xác định khoảng chờ của mỗi tiến trình rồi lấy trung bình. Nhớ tính cả thời gian chờ ở các vòng sau. [1]',
    origin: 'cache',
    courseId: 'crs_os',
    hitCount: 29,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_os_textbook,
      subtitle: 'Chương 3. Định thời CPU và đồng bộ hoá',
      documentId: 'doc_os_textbook',
      pageNumber: 92,
      snippet: 'Định thời Round Robin cấp CPU theo lượng tử thời gian; muốn tính thời gian chờ trung bình phải vẽ biểu đồ Gantt.',
    }),
  },
  {
    id: 'cache_os_3',
    question: 'Semaphore khác mutex ở điểm nào?',
    answer:
      '**Semaphore** là biến đếm dùng cho đồng bộ hoá tổng quát; **mutex** là khoá nhị phân chỉ đảm bảo loại trừ tương hỗ. Semaphore đếm được, mutex thì không. [1]',
    origin: 'cache',
    courseId: 'crs_os',
    hitCount: 24,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_com_os_summary,
      subtitle: 'Tóm tắt cộng đồng',
      documentId: 'doc_com_os_summary',
      pageNumber: 12,
      snippet: 'Semaphore là biến đếm dùng cho đồng bộ hoá, mutex là khoá nhị phân đảm bảo loại trừ tương hỗ.',
    }),
  },
  {
    id: 'cache_c_1',
    question: 'Vì sao a[i] tương đương *(a + i) trong C?',
    answer:
      'Vì **tên mảng suy biến thành con trỏ** tới phần tử đầu tiên. Số học con trỏ tự nhân với kích thước kiểu dữ liệu, nên `a[i]` chính là `*(a + i)`. [1]',
    origin: 'cache',
    courseId: 'crs_c',
    hitCount: 30,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_c_textbook,
      subtitle: 'Chương 3. Mảng, chuỗi và con trỏ',
      documentId: 'doc_c_textbook',
      pageNumber: 88,
      snippet: 'Tên mảng suy biến thành con trỏ tới phần tử đầu, nên a[i] tương đương *(a + i).',
    }),
  },
  {
    id: 'cache_c_2',
    question: 'Lỗi use-after-free xảy ra khi nào?',
    answer:
      'Khi bạn **truy cập vùng nhớ sau khi đã `free`**. Vùng nhớ đó có thể đã được cấp cho đối tượng khác nên giá trị đọc được là rác, dẫn tới hành vi không xác định. [1]',
    origin: 'cache',
    courseId: 'crs_c',
    hitCount: 19,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_c_textbook,
      subtitle: 'Chương 4. Struct và cấp phát động',
      documentId: 'doc_c_textbook',
      pageNumber: 132,
      snippet: 'Quên free gây rò rỉ bộ nhớ; dùng sau free gây lỗi use-after-free.',
    }),
  },
  {
    id: 'cache_java_1',
    question: 'Đa hình trong Java hoạt động thế nào?',
    answer:
      'Đa hình cho phép gọi phương thức của **lớp con qua tham chiếu lớp cha**; phương thức được quyết định tại thời điểm chạy (dynamic dispatch). Nạp chồng thì quyết định lúc biên dịch. [1]',
    origin: 'cache',
    courseId: 'crs_java',
    hitCount: 28,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_java_textbook,
      subtitle: 'Chương 2. Kế thừa và đa hình',
      documentId: 'doc_java_textbook',
      pageNumber: 88,
      snippet: 'Đa hình cho phép gọi phương thức của lớp con thông qua tham chiếu lớp cha.',
    }),
  },
  {
    id: 'cache_java_2',
    question: 'HashMap và TreeMap khác nhau thế nào?',
    answer:
      '**HashMap** cho truy cập trung bình O(1) nhưng không đảm bảo thứ tự khoá; **TreeMap** giữ khoá theo thứ tự với chi phí O(log n). Chọn theo nhu cầu sắp xếp. [1]',
    origin: 'cache',
    courseId: 'crs_java',
    hitCount: 17,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_java_textbook,
      subtitle: 'Chương 3. Collection và Generic',
      documentId: 'doc_java_textbook',
      pageNumber: 140,
      snippet: 'HashMap trung bình O(1), TreeMap O(log n).',
    }),
  },
  {
    id: 'cache_web_1',
    question: 'Vì sao effect trong useEffect chạy hai lần?',
    answer:
      'Do **React StrictMode** ở môi trường phát triển cố ý mount và unmount để phát hiện effect thiếu hàm dọn dẹp. Đây không phải lỗi và không xảy ra trên production. [1]',
    origin: 'cache',
    courseId: 'crs_web',
    hitCount: 52,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_web_textbook,
      subtitle: 'Chương 4. React và thành phần',
      documentId: 'doc_web_textbook',
      pageNumber: 210,
      snippet: 'Ở React StrictMode thời điểm phát triển, effect chạy hai lần để phát hiện thiếu cleanup.',
    }),
  },
  {
    id: 'cache_web_2',
    question: 'Race condition khi gọi API trong useEffect xử lý thế nào?',
    answer:
      'Dùng **AbortController** trong hàm cleanup để huỷ request cũ khi tham số đổi hoặc component unmount, tránh phản hồi cũ ghi đè kết quả mới. [1]',
    origin: 'cache',
    courseId: 'crs_web',
    hitCount: 34,
    citation: citation({
      kind: 'video',
      title: TITLES.doc_my_yt_react,
      subtitle: 'Phần 5: Race condition và cleanup',
      documentId: 'doc_my_yt_react',
      timeSeconds: 900,
      timeLabel: '15:00',
      snippet: 'Dùng AbortController trong hàm cleanup để huỷ request.',
    }),
  },
  {
    id: 'cache_web_3',
    question: 'Vì sao nên lưu JWT trong cookie httpOnly?',
    answer:
      'Vì cookie **httpOnly** không đọc được bằng JavaScript nên hạn chế bị đánh cắp qua XSS. Cần kèm CORS và CSRF cho an toàn. [1]',
    origin: 'cache',
    courseId: 'crs_web',
    hitCount: 23,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_web_textbook,
      subtitle: 'Chương 5. REST API và xác thực',
      documentId: 'doc_web_textbook',
      pageNumber: 268,
      snippet: 'Xác thực bằng JWT nên đặt trong cookie httpOnly để tránh XSS.',
    }),
  },
  {
    id: 'cache_py_1',
    question: 'Làm sao đọc tệp CSV bằng pandas?',
    answer:
      'Dùng `pandas.read_csv`, xử lý giá trị thiếu bằng `fillna`/`dropna`, rồi lưu kết quả bằng `to_csv`. Với dữ liệu tiếng Việt nên đặt `encoding="utf-8"`. [1]',
    origin: 'cache',
    courseId: 'crs_py',
    hitCount: 20,
    citation: citation({
      kind: 'video',
      title: TITLES.doc_my_yt_python,
      subtitle: 'Phần 2: Đọc và làm sạch dữ liệu',
      documentId: 'doc_my_yt_python',
      timeSeconds: 900,
      timeLabel: '15:00',
      snippet: 'Đọc tệp CSV bằng pandas.read_csv, xử lý giá trị thiếu với fillna hoặc dropna.',
    }),
  },
  {
    id: 'cache_ai_1',
    question: 'A* tối ưu khi nào?',
    answer:
      'A* tìm được đường đi **tối ưu** nếu heuristic `h(n)` là **chấp nhận được** (không đánh giá cao hơn chi phí thật tới đích). Heuristic nhất quán thì còn không cần mở lại node. [1]',
    origin: 'cache',
    courseId: 'crs_ai',
    hitCount: 27,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_ai_textbook,
      subtitle: 'Chương 2. Tìm kiếm và tối ưu',
      documentId: 'doc_ai_textbook',
      pageNumber: 45,
      snippet: 'Nếu heuristic chấp nhận được thì A* tìm được đường đi tối ưu.',
    }),
  },
  {
    id: 'cache_ai_2',
    question: 'Overfitting là gì và phát hiện thế nào?',
    answer:
      'Overfitting là mô hình học quá khớp tập huấn luyện nên kém trên dữ liệu mới. Phát hiện bằng cách chia **train/validation/test** và theo dõi khoảng cách giữa lỗi huấn luyện và lỗi kiểm định. [1]',
    origin: 'cache',
    courseId: 'crs_ai',
    hitCount: 25,
    citation: citation({
      kind: 'document',
      title: TITLES.doc_ai_textbook,
      subtitle: 'Chương 4. Học máy cơ bản',
      documentId: 'doc_ai_textbook',
      pageNumber: 120,
      snippet: 'Đánh giá mô hình bằng cách chia tập huấn luyện/kiểm định/kiểm tra để phát hiện quá khớp.',
    }),
  },
  /* Trích dẫn trỏ tới nguồn đã bị xoá — dùng để kiểm thử trạng thái "Nguồn không còn khả dụng" */
  {
    id: 'cache_stale_1',
    question: 'Quy tắc chuyển đổi tín chỉ của khoá 2026 là gì?',
    answer: 'Theo quy chế đào tạo, sinh viên tích luỹ tối thiểu 140 tín chỉ. Xem chi tiết ở tài liệu quy chế. [1]',
    origin: 'cache',
    courseId: 'crs_dsa',
    hitCount: 4,
    citation: citation({
      kind: 'document',
      title: 'Quy chế đào tạo tín chỉ 2026 (đã bị xoá)',
      documentId: 'doc_deleted_regulation',
      pageNumber: 4,
      snippet: 'Sinh viên tích luỹ tối thiểu 140 tín chỉ trong toàn khoá.',
    }),
  },
];

export const mockCacheEntries: AiCacheEntry[] = cacheSeeds.map((seed, index) => {
  const createdAt = dayOffset(-(index + 1)).toISOString();
  return {
    id: seed.id,
    cacheKey: questionCacheKey({ question: seed.question, mode: 'rag', scope: 'all' }),
    question: seed.question,
    answer: seed.answer,
    origin: seed.origin,
    citations: [seed.citation],
    courseId: seed.courseId,
    documentId: seed.citation.documentId,
    hitCount: seed.hitCount,
    tokensSaved: seed.hitCount * 620,
    createdAt,
    updatedAt: createdAt,
  };
});

/* ============================ DIỄN ĐÀN MẪU (KÊNH MIỄN PHÍ) ============================ */

interface ForumSeed {
  id: string;
  title: string;
  question: string;
  answerPreview: string;
  courseId: string;
  answerCount: number;
  hasAcceptedAnswer: boolean;
  verifiedByTeacher: boolean;
  votes: number;
  bestAnswerAuthor: string;
  documentId?: keyof typeof TITLES;
  pageNumber?: number;
  timeSeconds?: number;
}

const forumSeeds: ForumSeed[] = [
  {
    id: 'forum_1',
    title: 'Vì sao chèn giữa danh sách liên kết là O(n)?',
    question: 'Em không hiểu vì sao chèn vào giữa danh sách liên kết là O(n) mà không phải O(1).',
    answerPreview:
      'Vì phải duyệt từ head để tìm vị trí chèn, chi phí O(n). Chỉ khi có con trỏ tới node trước đó mới là O(1). (3 câu trả lời)',
    courseId: 'crs_dsa',
    answerCount: 3,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 46,
    bestAnswerAuthor: 'TS. Nguyễn Thị Hồng Nhung',
    documentId: 'doc_dsa_textbook',
    pageNumber: 45,
  },
  {
    id: 'forum_2',
    title: 'Hai con trỏ Floyd có bộ nhớ bao nhiêu?',
    question: 'Thuật toán phát hiện chu trình Floyd dùng thêm bao nhiêu bộ nhớ ngoài danh sách?',
    answerPreview: 'Chỉ O(1): hai con trỏ chậm và nhanh, không cần cấu trúc dữ liệu phụ. Nếu chỉ đếm số bước thì không biết khi nào dừng. (2 câu trả lời)',
    courseId: 'crs_dsa',
    answerCount: 2,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 31,
    bestAnswerAuthor: 'Nguyễn Đức Huy',
    documentId: 'doc_dsa_youtube_linkedlist',
    timeSeconds: 1640,
  },
  {
    id: 'forum_3',
    title: 'Khi nào cần covering index?',
    question: 'Em đọc thấy covering index nhanh hơn nhưng không rõ khi nào nên tạo.',
    answerPreview:
      'Khi truy vấn chỉ cần các cột có trong index thì hệ quản trị đọc index là đủ, không cần đọc bảng gốc. (4 câu trả lời)',
    courseId: 'crs_db',
    answerCount: 4,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 38,
    bestAnswerAuthor: 'TS. Nguyễn Thị Hồng Nhung',
    documentId: 'doc_db_textbook',
    pageNumber: 208,
  },
  {
    id: 'forum_4',
    title: '3NF có bắt buộc phải phân rã không mất thông tin?',
    question: 'Vì sao phân rã đạt 3NF nhưng vẫn bị mất thông tin là sai?',
    answerPreview:
      'Phân rã hợp lệ phải không mất thông tin (nối tự nhiên khôi phục được) và bảo toàn phụ thuộc hàm. Đạt 3NF mà nối lại ra nhiều dòng là sai. (3 câu trả lời)',
    courseId: 'crs_db',
    answerCount: 3,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 25,
    bestAnswerAuthor: 'Trần Văn Long',
    documentId: 'doc_my_note_normalization',
    pageNumber: 3,
  },
  {
    id: 'forum_5',
    title: 'SYN-ACK bị mất thì TCP làm gì?',
    question: 'Nếu gói SYN-ACK bị mất thì TCP xử lý thế nào ạ?',
    answerPreview:
      'Client sẽ hết thời gian chờ và gửi lại SYN (retransmission) theo bộ đếm thời gian; kết nối chỉ mở khi đủ ba bước bắt tay. (2 câu trả lời)',
    courseId: 'crs_net',
    answerCount: 2,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 22,
    bestAnswerAuthor: 'TS. Phan Thị Bích Ngọc',
    documentId: 'doc_net_textbook',
    pageNumber: 96,
  },
  {
    id: 'forum_6',
    title: 'Semaphore đếm được dùng khi nào?',
    question: 'Em phân biệt semaphore đếm và mutex thế nào ạ?',
    answerPreview:
      'Semaphore đếm quản lý một số tài nguyên giới hạn (ví dụ 5 kết nối), mutex chỉ loại trừ tương hỗ một tài nguyên. (5 câu trả lời)',
    courseId: 'crs_os',
    answerCount: 5,
    hasAcceptedAnswer: false,
    verifiedByTeacher: false,
    votes: 19,
    bestAnswerAuthor: 'Hoàng Thùy Linh',
    documentId: 'doc_com_os_summary',
    pageNumber: 12,
  },
  {
    id: 'forum_7',
    title: 'Vì sao phải kiểm tra malloc trả về NULL?',
    question: 'Em thấy nhiều bạn không kiểm tra kết quả malloc. Có cần không ạ?',
    answerPreview:
      'Cần, vì malloc có thể thất bại khi hết bộ nhớ. Nếu dùng con trỏ NULL sẽ bị lỗi phân đoạn; hãy kiểm tra và xử lý lỗi. (3 câu trả lời)',
    courseId: 'crs_c',
    answerCount: 3,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 27,
    bestAnswerAuthor: 'ThS. Đặng Văn Kiên',
    documentId: 'doc_c_textbook',
    pageNumber: 132,
  },
  {
    id: 'forum_8',
    title: 'Override và overload khác nhau thế nào?',
    question: 'Em hay nhầm giữa override và overload trong Java.',
    answerPreview:
      'Override ghi đè phương thức lớp cha và quyết định lúc chạy; overload là nhiều phương thức cùng tên khác tham số, quyết định lúc biên dịch. (4 câu trả lời)',
    courseId: 'crs_java',
    answerCount: 4,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 33,
    bestAnswerAuthor: 'TS. Nguyễn Thị Hồng Nhung',
    documentId: 'doc_java_textbook',
    pageNumber: 88,
  },
  {
    id: 'forum_9',
    title: 'useMemo có phải lúc nào cũng nên dùng?',
    question: 'Em có nên bọc mọi giá trị tính toán bằng useMemo không?',
    answerPreview:
      'Không. Chỉ dùng khi đã đo thấy vấn đề hiệu năng, vì useMemo thêm chi phí so sánh phụ thuộc và làm code khó đọc. (6 câu trả lời)',
    courseId: 'crs_web',
    answerCount: 6,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 41,
    bestAnswerAuthor: 'TS. Phan Thị Bích Ngọc',
    documentId: 'doc_my_yt_react',
    timeSeconds: 1800,
  },
  {
    id: 'forum_10',
    title: 'Heuristic chấp nhận được nghĩa là gì?',
    question: 'Em chưa hiểu điều kiện "heuristic chấp nhận được" trong A*.',
    answerPreview:
      'Nghĩa là h(n) không bao giờ lớn hơn chi phí thật từ n tới đích. Điều kiện này đảm bảo A* trả về đường đi tối ưu. (3 câu trả lời)',
    courseId: 'crs_ai',
    answerCount: 3,
    hasAcceptedAnswer: true,
    verifiedByTeacher: true,
    votes: 29,
    bestAnswerAuthor: 'ThS. Trương Minh Đức',
    documentId: 'doc_ai_textbook',
    pageNumber: 45,
  },
];

export const mockForumThreads: AiForumThread[] = forumSeeds.map((seed, index) => ({
  id: seed.id,
  title: seed.title,
  question: seed.question,
  answerPreview: seed.answerPreview,
  courseId: seed.courseId,
  courseName: COURSE_NAMES[seed.courseId],
  answerCount: seed.answerCount,
  hasAcceptedAnswer: seed.hasAcceptedAnswer,
  verifiedByTeacher: seed.verifiedByTeacher,
  votes: seed.votes,
  bestAnswerAuthor: seed.bestAnswerAuthor,
  documentId: seed.documentId,
  pageNumber: seed.pageNumber,
  timeSeconds: seed.timeSeconds,
  createdAt: dayOffset(-(index + 2)).toISOString(),
}));

/** Tiêu đề tài liệu/video theo id, dùng khi dựng trích dẫn từ kho truy xuất */
export function documentTitleOf(documentId: string): string {
  return TITLES[documentId] ?? documentId;
}

/** Tên môn rút gọn theo id */
export function courseNameOf(courseId: string): string {
  return COURSE_NAMES[courseId] ?? courseId;
}

/** Nhóm nguồn của một tài liệu, dùng để lọc theo phạm vi tìm kiếm */
export type CorpusAudience = 'school' | 'community' | 'personal';

export function corpusAudience(documentId: string): CorpusAudience {
  if (documentId.startsWith('doc_my_')) return 'personal';
  if (documentId.startsWith('doc_com_')) return 'community';
  return 'school';
}
