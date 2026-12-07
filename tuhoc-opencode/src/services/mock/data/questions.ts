import { PLACEMENT, QUIZ } from '@/lib/constants';
import { buildQuestionSet, createSeed } from '@/lib/quiz-scoring';
import { vnDayStartIso } from '@/lib/vn-date';
import type {
  DifficultyLevel,
  ExamConfig,
  ID,
  PlacementTest,
  QuestionBank,
  QuizDetail,
  QuizOption,
  QuizQuestion,
} from '@/types';

/**
 * Ngân hàng câu hỏi trắc nghiệm của **mốc 4** (mục 2).
 *
 * - Mọi câu đều có **giải thích sẵn** ⇒ khi xem lại đáp án KHÔNG gọi AI.
 * - Mỗi câu gắn `conceptId` trỏ về `data/concepts.ts` để cập nhật mức thành thạo.
 * - Một số câu có `code` (khối mã) và công thức KaTeX trong nội dung.
 *
 * Định dạng seed rút gọn: hậu tố `*` ở cuối nhãn đáp án đánh dấu đáp án đúng;
 * hơn một dấu `*` ⇒ câu nhiều đáp án.
 */

interface QuestionSeed {
  id: string;
  courseId: ID;
  chapter: number;
  chapterTitle: string;
  conceptId: ID;
  topic: string;
  difficulty: DifficultyLevel;
  content: string;
  /** Đáp án; hậu tố `*` = đáp án đúng */
  options: string[];
  explanation: string;
  code?: string;
  codeLanguage?: string;
  /** Câu điền khuyết: dùng đáp án văn bản thay cho `options` */
  answerText?: string;
  /** Ghi đè loại câu (mặc định suy ra từ số đáp án đúng) */
  type?: QuizQuestion['type'];
  points?: number;
}

const COURSE_LABEL: Record<ID, string> = {
  crs_c: 'Lập trình C',
  crs_dsa: 'Cấu trúc dữ liệu và Giải thuật',
  crs_db: 'Cơ sở dữ liệu',
  crs_net: 'Mạng máy tính',
  crs_os: 'Hệ điều hành',
  crs_java: 'Lập trình hướng đối tượng (Java)',
  crs_web: 'Lập trình Web',
  crs_py: 'Lập trình Python',
  crs_ai: 'Trí tuệ nhân tạo',
};

const COURSE_SHORT: Record<ID, string> = {
  crs_c: 'C',
  crs_dsa: 'CTDL&GT',
  crs_db: 'CSDL',
  crs_net: 'Mạng MT',
  crs_os: 'HĐH',
  crs_java: 'OOP Java',
  crs_web: 'Web',
  crs_py: 'Python',
  crs_ai: 'AI',
};

/* ==================================== SEED CÂU HỎI ==================================== */

const questionSeeds: QuestionSeed[] = [
  /* ------------------------------- LẬP TRÌNH C ------------------------------- */
  { id: 'q_c_01', courseId: 'crs_c', chapter: 1, chapterTitle: 'Chương 1. Tổng quan ngôn ngữ C', conceptId: 'cpt_c_syntax', topic: 'Kiểu dữ liệu', difficulty: 'easy',
    content: 'Trên hầu hết trình biên dịch hiện đại, kiểu `int` trong C chiếm bao nhiêu byte?',
    options: ['1 byte', '*4 byte', '8 byte', 'Phụ thuộc giá trị lưu trữ'], explanation: 'Chuẩn C chỉ quy định `int` tối thiểu 16 bit; trên kiến trúc 32/64 bit phổ biến `int` là 4 byte.' },
  { id: 'q_c_02', courseId: 'crs_c', chapter: 1, chapterTitle: 'Chương 1. Tổng quan ngôn ngữ C', conceptId: 'cpt_c_syntax', topic: 'Toán tử', difficulty: 'easy',
    content: 'Kết quả của biểu thức `7 / 2` khi cả hai toán hạng đều là `int` là gì?',
    options: ['3.5', '*3', '4', 'Lỗi biên dịch'], explanation: 'Phép chia hai số nguyên trong C là chia nguyên nên phần thập phân bị cắt: `7 / 2 = 3`. Muốn có 3.5 cần ép kiểu thực: `7 / 2.0`.' },
  { id: 'q_c_03', courseId: 'crs_c', chapter: 1, chapterTitle: 'Chương 1. Tổng quan ngôn ngữ C', conceptId: 'cpt_c_syntax', topic: 'Nhập xuất', difficulty: 'easy',
    content: 'Hàm nào đọc một số nguyên từ bàn phím trong C?',
    options: ['`printf`', '*`scanf`', '`puts`', '`gets`'], explanation: '`scanf("%d", &n)` đọc số nguyên vào biến `n`; `printf` để in ra màn hình.' },
  { id: 'q_c_04', courseId: 'crs_c', chapter: 2, chapterTitle: 'Chương 2. Hàm và mảng', conceptId: 'cpt_c_function', topic: 'Hàm', difficulty: 'medium',
    content: 'Cho đoạn mã sau, giá trị in ra là bao nhiêu?',
    code: '#include <stdio.h>\n\nvoid tang(int x) {\n    x = x + 1;\n}\n\nint main() {\n    int a = 5;\n    tang(a);\n    printf("%d", a);\n    return 0;\n}',
    codeLanguage: 'c',
    options: ['6', '*5', '0', 'Lỗi biên dịch'], explanation: 'C truyền tham số theo **giá trị**: `tang(a)` chỉ sao chép giá trị của `a`, thay đổi bên trong hàm không ảnh hưởng biến gốc. Muốn thay đổi cần truyền con trỏ.' },
  { id: 'q_c_05', courseId: 'crs_c', chapter: 2, chapterTitle: 'Chương 2. Hàm và mảng', conceptId: 'cpt_c_array_string', topic: 'Mảng', difficulty: 'easy',
    content: 'Chỉ số (index) của phần tử đầu tiên trong mảng C là gì?',
    options: ['*0', '1', '-1', 'Không xác định'], explanation: 'Mảng trong C đánh chỉ số từ 0 nên phần tử đầu tiên là `a[0]`, phần tử cuối của mảng `n` phần tử là `a[n - 1]`.' },
  { id: 'q_c_06', courseId: 'crs_c', chapter: 2, chapterTitle: 'Chương 2. Hàm và mảng', conceptId: 'cpt_c_array_string', topic: 'Chuỗi', difficulty: 'medium',
    content: 'Chuỗi `"Alo"` trong C cần bao nhiêu byte để lưu (kể cả ký tự kết thúc chuỗi)?',
    options: ['3 byte', '*4 byte', '5 byte', 'Không xác định'], explanation: 'Chuỗi C kết thúc bằng ký tự `\'\\0\'` nên `"Alo"` cần 3 ký tự + 1 byte kết thúc = 4 byte.' },
  { id: 'q_c_07', courseId: 'crs_c', chapter: 3, chapterTitle: 'Chương 3. Con trỏ và bộ nhớ', conceptId: 'cpt_c_pointer', topic: 'Con trỏ', difficulty: 'medium',
    content: 'Toán tử `&` trong `int *p = &a;` có ý nghĩa gì?',
    options: ['Giải tham chiếu con trỏ', '*Lấy địa chỉ của biến `a`', 'Nhân bit', 'Cấp phát bộ nhớ'], explanation: '`&a` trả về địa chỉ của biến `a`; ngược lại `*p` dùng để truy xuất giá trị tại địa chỉ mà `p` trỏ tới.' },
  { id: 'q_c_08', courseId: 'crs_c', chapter: 3, chapterTitle: 'Chương 3. Con trỏ và bộ nhớ', conceptId: 'cpt_c_pointer', topic: 'Con trỏ', difficulty: 'medium',
    content: 'Cấp phát động `malloc` khác `calloc` ở điểm nào?',
    options: ['`malloc` nhanh hơn nhưng không cấp bộ nhớ', '`calloc` nhận nhiều tham số hơn và **khởi tạo vùng nhớ bằng 0**', '`malloc` tự giải phóng bộ nhớ', 'Hai hàm hoàn toàn giống nhau'], explanation: '`calloc(n, size)` nhận số phần tử và kích thước, đồng thời khởi tạo toàn bộ vùng nhớ bằng 0; `malloc(size)` để dữ liệu không xác định.' },
  { id: 'q_c_09', courseId: 'crs_c', chapter: 3, chapterTitle: 'Chương 3. Con trỏ và bộ nhớ', conceptId: 'cpt_c_malloc', topic: 'Quản lý bộ nhớ', difficulty: 'medium',
    content: 'Đoạn mã sau mắc lỗi gì?',
    code: 'int *p = malloc(sizeof(int) * 10);\n// ... dùng p ...\n// không có free(p)',
    codeLanguage: 'c',
    options: ['Tràn bộ nhớ đệm', '*Rò rỉ bộ nhớ (memory leak)', 'Lỗi cú pháp', 'Sai kiểu dữ liệu'], explanation: 'Cấp phát bằng `malloc` nhưng không giải phóng bằng `free` gây **rò rỉ bộ nhớ** khi tiến trình còn chạy lâu.' },
  { id: 'q_c_10', courseId: 'crs_c', chapter: 3, chapterTitle: 'Chương 3. Con trỏ và bộ nhớ', conceptId: 'cpt_c_malloc', topic: 'Quản lý bộ nhớ', difficulty: 'hard',
    content: 'Vì sao `sizeof(p)` với `int *p` cho 8 byte trên máy 64 bit mà `sizeof(*p)` cho 4 byte?',
    options: ['Vì `int` là 8 byte', '*Vì con trỏ lưu địa chỉ 8 byte còn `int` là 4 byte', 'Vì `sizeof` làm tròn lên 8', 'Do lỗi của trình biên dịch'], explanation: 'Kích thước con trỏ bằng kích thước địa chỉ (8 byte trên 64 bit), không phụ thuộc kiểu dữ liệu mà nó trỏ tới.' },
  { id: 'q_c_11', courseId: 'crs_c', chapter: 4, chapterTitle: 'Chương 4. Kiểu dữ liệu tự định nghĩa', conceptId: 'cpt_c_struct', topic: 'Struct', difficulty: 'medium',
    content: 'Cách truy xuất trường `tuoi` của con trỏ `struct SinhVien *sv` là gì?',
    options: ['`sv.tuoi`', '*`sv->tuoi`', '`*sv.tuoi`', '`sv::tuoi`'], explanation: 'Với con trỏ struct, dùng toán tử `->` (tương đương `(*sv).tuoi`). Dấu `.` chỉ dùng cho biến struct thường.' },
  { id: 'q_c_12', courseId: 'crs_c', chapter: 4, chapterTitle: 'Chương 4. Kiểu dữ liệu tự định nghĩa', conceptId: 'cpt_c_struct', topic: 'Struct', difficulty: 'hard',
    content: 'Cho `struct A { char c; int n; };`. Trên máy 32 bit, `sizeof(struct A)` thường là bao nhiêu?',
    options: ['5 byte', '*8 byte', '4 byte', '12 byte'], explanation: 'Do **căn chỉnh bộ nhớ** (padding), `int` phải nằm ở địa chỉ chia hết cho 4 nên có 3 byte đệm sau `char`, tổng 8 byte.' },
  { id: 'q_c_13', courseId: 'crs_c', chapter: 5, chapterTitle: 'Chương 5. Tệp và gỡ lỗi', conceptId: 'cpt_c_file', topic: 'Tệp', difficulty: 'medium',
    content: 'Hàm nào dùng để đọc một dòng từ tệp văn bản trong C?',
    options: ['`fprintf`', '*`fgets`', '`fwrite`', '`fseek`'], explanation: '`fgets(buf, size, fp)` đọc tối đa `size - 1` ký tự hoặc tới ký tự xuống dòng; `fprintf` dùng để ghi.' },
  { id: 'q_c_14', courseId: 'crs_c', chapter: 5, chapterTitle: 'Chương 5. Tệp và gỡ lỗi', conceptId: 'cpt_c_file', topic: 'Tệp', difficulty: 'easy',
    content: 'Chế độ mở tệp `"r"` trong `fopen` có nghĩa là gì?',
    options: ['*Mở để đọc, tệp phải tồn tại', 'Mở để ghi, tạo mới nếu chưa có', 'Mở để ghi thêm vào cuối tệp', 'Mở vừa đọc vừa ghi'], explanation: '`"r"` là read-only và trả về `NULL` nếu tệp không tồn tại; `"w"` ghi đè, `"a"` ghi thêm.' },
  { id: 'q_c_15', courseId: 'crs_c', chapter: 5, chapterTitle: 'Chương 5. Tệp và gỡ lỗi', conceptId: 'cpt_c_debug', topic: 'Gỡ lỗi', difficulty: 'medium',
    content: 'Trong `gdb`, lệnh nào đặt điểm dừng tại hàm `main`?',
    options: ['`run main`', '*`break main`', '`stop main`', '`watch main`'], explanation: '`break <tên hàm>` (viết tắt `b`) đặt breakpoint; `run` bắt đầu chạy, `next`/`step` chạy từng bước.' },
  { id: 'q_c_16', courseId: 'crs_c', chapter: 5, chapterTitle: 'Chương 5. Tệp và gỡ lỗi', conceptId: 'cpt_c_debug', topic: 'Gỡ lỗi', difficulty: 'hard',
    content: 'Đoạn mã sau in ra gì?',
    code: 'int a[3] = {1, 2, 3};\nint *p = a;\nprintf("%d", *(p + 2));',
    codeLanguage: 'c',
    options: ['1', '2', '*3', 'Địa chỉ ô nhớ'], explanation: '`p` trỏ tới `a[0]`; `p + 2` là địa chỉ `a[2]` nên `*(p + 2)` bằng 3.' },
  { id: 'q_c_17', courseId: 'crs_c', chapter: 2, chapterTitle: 'Chương 2. Hàm và mảng', conceptId: 'cpt_c_array_string', topic: 'Mảng', difficulty: 'medium',
    content: 'Đoạn mã sau in ra gì?',
    code: 'int a[5] = {0};\nfor (int i = 0; i < 5; i++) a[i] = i * i;\nprintf("%d", a[3] + a[4]);',
    codeLanguage: 'c',
    options: ['13', '18', '*25', '16'], explanation: '`a[3] = 9`, `a[4] = 16` nên tổng bằng 25.', type: 'single-choice' },
  { id: 'q_c_18', courseId: 'crs_c', chapter: 3, chapterTitle: 'Chương 3. Con trỏ và bộ nhớ', conceptId: 'cpt_c_pointer', topic: 'Con trỏ', difficulty: 'hard',
    content: 'Độ phức tạp của việc truy xuất phần tử `a[i]` trong mảng là gì?',
    options: ['$O(n)$', '$O(\\log n)$', '*$O(1)$', '$O(n^2)$'], explanation: 'Mảng lưu liên tiếp nên địa chỉ tính trực tiếp: `a + i * sizeof(T)` ⇒ $O(1)$.' },

  /* --------------------- CẤU TRÚC DỮ LIỆU VÀ GIẢI THUẬT --------------------- */
  { id: 'q_dsa_01', courseId: 'crs_dsa', chapter: 1, chapterTitle: 'Chương 1. Phân tích giải thuật', conceptId: 'cpt_dsa_complexity', topic: 'Độ phức tạp', difficulty: 'easy',
    content: 'Độ phức tạp thời gian của tìm kiếm tuần tự trên mảng $n$ phần tử là gì?',
    options: ['*$O(n)$', '$O(\\log n)$', '$O(1)$', '$O(n \\log n)$'], explanation: 'Trường hợp xấu nhất phải duyệt hết $n$ phần tử nên là $O(n)$.' },
  { id: 'q_dsa_02', courseId: 'crs_dsa', chapter: 1, chapterTitle: 'Chương 1. Phân tích giải thuật', conceptId: 'cpt_dsa_complexity', topic: 'Độ phức tạp', difficulty: 'medium',
    content: 'Sắp xếp theo thứ tự tăng dần độ phức tạp: $O(n)$, $O(1)$, $O(n \\log n)$, $O(2^n)$.',
    options: ['$O(1) < O(n) < O(n \\log n) < O(2^n)$*', '$O(1) < O(n \\log n) < O(n) < O(2^n)$', '$O(n) < O(1) < O(2^n) < O(n \\log n)$', '$O(2^n) < O(n \\log n) < O(n) < O(1)$'], explanation: 'Thứ tự chuẩn: hằng số → tuyến tính → $n\\log n$ → mũ. Giải thuật mũ chỉ dùng cho $n$ rất nhỏ.' },
  { id: 'q_dsa_03', courseId: 'crs_dsa', chapter: 1, chapterTitle: 'Chương 1. Phân tích giải thuật', conceptId: 'cpt_dsa_complexity', topic: 'Độ phức tạp', difficulty: 'hard',
    content: 'Đoạn mã sau có độ phức tạp là gì?',
    code: 'for (int i = 1; i < n; i *= 2)\n    for (int j = 0; j < n; j++)\n        dem++;',
    codeLanguage: 'c',
    options: ['$O(n)$', '*$O(n \\log n)$', '$O(n^2)$', '$O(\\log n)$'], explanation: 'Vòng ngoài chạy $\\log_2 n$ lần, vòng trong chạy $n$ lần ⇒ $O(n \\log n)$.' },
  { id: 'q_dsa_04', courseId: 'crs_dsa', chapter: 2, chapterTitle: 'Chương 2. Danh sách', conceptId: 'cpt_dsa_list', topic: 'Danh sách liên kết', difficulty: 'medium',
    content: 'Ưu điểm chính của danh sách liên kết đơn so với mảng là gì?',
    options: ['Truy xuất phần tử theo chỉ số nhanh hơn', '*Thêm/xoá phần tử ở đầu danh sách tốn $O(1)$', 'Dùng ít bộ nhớ hơn mảng', 'Sắp xếp nhanh hơn'], explanation: 'Danh sách liên kết thêm/xoá ở đầu chỉ cần đổi con trỏ; đổi lại truy xuất theo chỉ số tốn $O(n)$.' },
  { id: 'q_dsa_05', courseId: 'crs_dsa', chapter: 2, chapterTitle: 'Chương 2. Danh sách', conceptId: 'cpt_dsa_stack_queue', topic: 'Ngăn xếp', difficulty: 'easy',
    content: 'Cấu trúc dữ liệu ngăn xếp (stack) hoạt động theo nguyên tắc nào?',
    options: ['FIFO — vào trước ra trước', '*LIFO — vào sau ra trước', 'Ưu tiên theo khoá', 'Truy cập ngẫu nhiên'], explanation: 'Stack là LIFO: phần tử thêm sau cùng được lấy ra đầu tiên. Hàng đợi (queue) mới là FIFO.' },
  { id: 'q_dsa_06', courseId: 'crs_dsa', chapter: 2, chapterTitle: 'Chương 2. Danh sách', conceptId: 'cpt_dsa_stack_queue', topic: 'Hàng đợi', difficulty: 'medium',
    content: 'Hàng đợi vòng (circular queue) khắc phục nhược điểm nào của hàng đợi mảng?',
    options: ['Tốc độ truy xuất chậm', '*Lãng phí ô nhớ trống ở đầu mảng sau nhiều lần lấy phần tử', 'Không hỗ trợ nhiều phần tử', 'Tràn số nguyên'], explanation: 'Hàng đợi vòng tái sử dụng các ô đã lấy bằng cách quay vòng chỉ số `front`/`rear`, tránh dịch chuyển toàn mảng.' },
  { id: 'q_dsa_07', courseId: 'crs_dsa', chapter: 3, chapterTitle: 'Chương 3. Cây', conceptId: 'cpt_dsa_tree', topic: 'Cây', difficulty: 'easy',
    content: 'Cây nhị phân có tối đa bao nhiêu nút ở mức $k$ (gốc là mức 0)?',
    options: ['$k$', '$2k$', '*$2^k$', '$k^2$'], explanation: 'Mỗi nút tối đa 2 con nên mức $k$ có tối đa $2^k$ nút; cây nhị phân chiều cao $h$ có tối đa $2^{h+1} - 1$ nút.' },
  { id: 'q_dsa_08', courseId: 'crs_dsa', chapter: 3, chapterTitle: 'Chương 3. Cây', conceptId: 'cpt_dsa_bst', topic: 'Cây tìm kiếm nhị phân', difficulty: 'medium',
    content: 'Độ phức tạp tìm kiếm trên cây tìm kiếm nhị phân **cân bằng** là gì?',
    options: ['$O(n)$', '*$O(\\log n)$', '$O(n \\log n)$', '$O(1)$'], explanation: 'Với cây cân bằng, mỗi bước loại bỏ một nửa số nút nên tìm kiếm tốn $O(\\log n)$; cây suy biến thành danh sách sẽ là $O(n)$.' },
  { id: 'q_dsa_09', courseId: 'crs_dsa', chapter: 3, chapterTitle: 'Chương 3. Cây', conceptId: 'cpt_dsa_bst', topic: 'Cây tìm kiếm nhị phân', difficulty: 'hard',
    content: 'Phép duyệt nào của cây tìm kiếm nhị phân cho dãy khoá tăng dần?',
    options: ['Duyệt trước (preorder)', 'Duyệt sau (postorder)', '*Duyệt giữa (inorder)', 'Duyệt theo mức (level-order)'], explanation: 'Inorder đi theo thứ tự trái → gốc → phải, do tính chất BST nên khoá được liệt kê tăng dần.' },
  { id: 'q_dsa_10', courseId: 'crs_dsa', chapter: 4, chapterTitle: 'Chương 4. Bảng băm', conceptId: 'cpt_dsa_hash', topic: 'Bảng băm', difficulty: 'medium',
    content: 'Trong bảng băm, khi hai khoá khác nhau cùng ánh xạ về một chỉ số thì gọi là gì?',
    options: ['*Đụng độ (collision)', 'Vaquơ', 'Tràn bộ đệm', 'Băm kép'], explanation: 'Đụng độ xảy ra khi hàm băm cho cùng chỉ số; cách xử lý phổ biến là dò tuyến tính hoặc dùng danh sách liên kết (chaining).' },
  { id: 'q_dsa_11', courseId: 'crs_dsa', chapter: 4, chapterTitle: 'Chương 4. Bảng băm', conceptId: 'cpt_dsa_hash', topic: 'Bảng băm', difficulty: 'hard',
    content: 'Hệ số tải (load factor) của bảng băm ký hiệu là $\\alpha$ được tính bằng gì?',
    options: ['Số ô nhớ chia số phần tử', '*Số phần tử chia số ô nhớ', 'Số đụng độ chia số phần tử', 'Số phần tử nhân số ô nhớ'], explanation: '$\\alpha = n / m$ với $n$ phần tử và $m$ ô. Khi $\\alpha$ vượt ngưỡng, cần băm lại và tăng kích thước bảng.' },
  { id: 'q_dsa_12', courseId: 'crs_dsa', chapter: 5, chapterTitle: 'Chương 5. Sắp xếp và tìm kiếm', conceptId: 'cpt_dsa_sort_search', topic: 'Sắp xếp', difficulty: 'medium',
    content: 'Độ phức tạp trung bình của sắp xếp nhanh (quick sort) là gì?',
    options: ['$O(n)$', '$O(n^2)$', '*$O(n \\log n)$', '$O(\\log n)$'], explanation: 'Quick sort trung bình $O(n \\log n)$; trường hợp xấu nhất (chọn chốt kém) là $O(n^2)$.' },
  { id: 'q_dsa_13', courseId: 'crs_dsa', chapter: 5, chapterTitle: 'Chương 5. Sắp xếp và tìm kiếm', conceptId: 'cpt_dsa_sort_search', topic: 'Tìm kiếm', difficulty: 'easy',
    content: 'Điều kiện bắt buộc để dùng tìm kiếm nhị phân là gì?',
    options: ['*Dãy đã được sắp xếp', 'Dãy có độ dài chẵn', 'Các phần tử đều dương', 'Dãy không có phần tử trùng'], explanation: 'Tìm kiếm nhị phân dựa vào việc so sánh để loại bỏ nửa dãy, nên dãy phải sắp xếp trước.' },
  { id: 'q_dsa_14', courseId: 'crs_dsa', chapter: 5, chapterTitle: 'Chương 5. Sắp xếp và tìm kiếm', conceptId: 'cpt_dsa_sort_search', topic: 'Sắp xếp', difficulty: 'hard',
    content: 'Sắp xếp nào sau đây **ổn định** (giữ nguyên thứ tự tương đối của các phần tử bằng nhau)?',
    options: ['Sắp xếp nhanh (quick sort)', 'Sắp xếp vun đống (heap sort)', '*Sắp xếp trộn (merge sort)', 'Sắp xếp chọn (selection sort)'], explanation: 'Merge sort và sắp xếp nổi bọt/sắp xếp chèn là ổn định; quick sort và heap sort nói chung không ổn định.' },
  { id: 'q_dsa_15', courseId: 'crs_dsa', chapter: 6, chapterTitle: 'Chương 6. Đồ thị', conceptId: 'cpt_dsa_graph', topic: 'Đồ thị', difficulty: 'easy',
    content: 'Thuật toán duyệt đồ thị nào sử dụng hàng đợi (queue)?',
    options: ['Tìm kiếm theo chiều sâu (DFS)', '*Tìm kiếm theo chiều rộng (BFS)', 'Dijkstra', 'Sắp xếp tô-pô'], explanation: 'BFS dùng hàng đợi để duyệt theo từng lớp kề; DFS dùng ngăn xếp hoặc đệ quy.' },
  { id: 'q_dsa_16', courseId: 'crs_dsa', chapter: 6, chapterTitle: 'Chương 6. Đồ thị', conceptId: 'cpt_dsa_graph', topic: 'Đồ thị', difficulty: 'medium',
    content: 'Độ phức tạp của BFS trên đồ thị biểu diễn bằng danh sách kề là gì (với $V$ đỉnh, $E$ cạnh)?',
    options: ['$O(V)$', '$O(E)$', '*$O(V + E)$', '$O(V \\cdot E)$'], explanation: 'BFS thăm mỗi đỉnh một lần và xét mỗi cạnh một lần nên tốn $O(V + E)$.' },
  { id: 'q_dsa_17', courseId: 'crs_dsa', chapter: 6, chapterTitle: 'Chương 6. Đồ thị', conceptId: 'cpt_dsa_shortest_path', topic: 'Đường đi ngắn nhất', difficulty: 'hard',
    content: 'Thuật toán Dijkstra **không** dùng được khi đồ thị có đặc điểm nào?',
    options: ['Có chu trình', 'Có nhiều thành phần liên thông', '*Có cạnh trọng số âm', 'Có hơn 1000 đỉnh'], explanation: 'Dijkstra giả định trọng số không âm; nếu có cạnh âm phải dùng Bellman–Ford.' },
  { id: 'q_dsa_18', courseId: 'crs_dsa', chapter: 7, chapterTitle: 'Chương 7. Quy hoạch động', conceptId: 'cpt_dsa_dp', topic: 'Quy hoạch động', difficulty: 'medium',
    content: 'Hai điều kiện cốt lõi để áp dụng quy hoạch động là gì?',
    options: ['Đồ thị có hướng và không chu trình', '*Bài toán con gối nhau và cấu trúc con tối ưu', 'Dữ liệu đã sắp xếp và có khoá duy nhất', 'Số phần tử chẵn và bộ nhớ lớn'], explanation: 'Quy hoạch động cần **bài toán con gối nhau** (để lưu lại kết quả) và **cấu trúc con tối ưu** (lời giải tối ưu ghép từ lời giải tối ưu của bài toán con).' },
  { id: 'q_dsa_19', courseId: 'crs_dsa', chapter: 7, chapterTitle: 'Chương 7. Quy hoạch động', conceptId: 'cpt_dsa_dp', topic: 'Quy hoạch động', difficulty: 'hard',
    content: 'Số Fibonacci thứ $n$ tính bằng quy hoạch động có độ phức tạp thời gian là gì?',
    options: ['$O(2^n)$', '$O(\\log n)$', '*$O(n)$', '$O(n^2)$'], explanation: 'Mảng `f[i] = f[i-1] + f[i-2]` tính mỗi giá trị một lần ⇒ $O(n)$ thay vì $O(2^n)$ khi đệ quy thuần.' },
  { id: 'q_dsa_20', courseId: 'crs_dsa', chapter: 7, chapterTitle: 'Chương 7. Quy hoạch động', conceptId: 'cpt_dsa_dp', topic: 'Quy hoạch động', difficulty: 'medium',
    content: 'Trong bài toán ba lô 0/1, trạng thái `dp[i][w]` biểu diễn điều gì?',
    options: ['Số món đồ đã chọn', '*Giá trị lớn nhất đạt được khi xét $i$ món đầu với sức chứa $w$', 'Khối lượng còn lại', 'Thời gian chạy'], explanation: '`dp[i][w]` là giá trị tối ưu khi chỉ xét $i$ món đầu tiên và balô chứa tối đa $w$; công thức chuyển trạng thái chọn/không chọn món thứ $i$.' },

  /* -------------------------------- CƠ SỞ DỮ LIỆU -------------------------------- */
  { id: 'q_db_01', courseId: 'crs_db', chapter: 1, chapterTitle: 'Chương 1. Mô hình dữ liệu', conceptId: 'cpt_db_model', topic: 'Mô hình dữ liệu', difficulty: 'easy',
    content: 'Khoá chính (primary key) của một bảng phải thoả mãn điều kiện nào?',
    options: ['*Duy nhất và không được NULL', 'Có thể trùng nhưng không NULL', 'Duy nhất và được phép NULL', 'Bắt buộc là kiểu số'], explanation: 'Khoá chính xác định duy nhất mỗi bản ghi nên vừa **duy nhất** vừa **không NULL**.' },
  { id: 'q_db_02', courseId: 'crs_db', chapter: 1, chapterTitle: 'Chương 1. Mô hình dữ liệu', conceptId: 'cpt_db_model', topic: 'Mô hình thực thể', difficulty: 'medium',
    content: 'Quan hệ nhiều–nhiều giữa hai thực thể được cài đặt trong CSDL quan hệ bằng cách nào?',
    options: ['Thêm cột khoá ngoại vào một bảng', '*Tạo bảng trung gian chứa hai khoá ngoại', 'Gộp hai bảng thành một', 'Không cài đặt được'], explanation: 'Cần bảng trung gian (junction table) với khoá chính ghép từ hai khoá ngoại để biểu diễn quan hệ N–N.' },
  { id: 'q_db_03', courseId: 'crs_db', chapter: 2, chapterTitle: 'Chương 2. Đại số quan hệ', conceptId: 'cpt_db_algebra', topic: 'Đại số quan hệ', difficulty: 'medium',
    content: 'Phép toán nào trong đại số quan hệ tương ứng với mệnh đề `WHERE`?',
    options: ['Chiếu (projection)', '*Chọn (selection)', 'Tích Đề-các', 'Hợp (union)'], explanation: '`SELECT` chọn một số cột (chiếu), còn `WHERE` lọc bản ghi theo điều kiện (chọn).' },
  { id: 'q_db_04', courseId: 'crs_db', chapter: 2, chapterTitle: 'Chương 2. Đại số quan hệ', conceptId: 'cpt_db_algebra', topic: 'Đại số quan hệ', difficulty: 'hard',
    content: 'Kết quả phép giao $A \\cap B$ có thể biểu diễn qua phép hiệu như thế nào?',
    options: ['*$A - (A - B)$', '$A - B$', '$(A - B) - B$', '$A \\cup B - A$'], explanation: '$A \\cap B = A - (A - B)$: lấy $A$ rồi loại bỏ những phần tử thuộc $A$ mà không thuộc $B$.' },
  { id: 'q_db_05', courseId: 'crs_db', chapter: 3, chapterTitle: 'Chương 3. Ngôn ngữ SQL', conceptId: 'cpt_db_sql_basic', topic: 'SQL cơ bản', difficulty: 'easy',
    content: 'Câu lệnh nào dùng để truy vấn dữ liệu trong SQL?',
    options: ['`UPDATE`', '*`SELECT`', '`INSERT`', '`DELETE`'], explanation: '`SELECT ... FROM ... WHERE` là câu lệnh truy vấn; `INSERT`/`UPDATE`/`DELETE` dùng để thay đổi dữ liệu.' },
  { id: 'q_db_06', courseId: 'crs_db', chapter: 3, chapterTitle: 'Chương 3. Ngôn ngữ SQL', conceptId: 'cpt_db_sql_basic', topic: 'SQL cơ bản', difficulty: 'medium',
    content: 'Điều kiện `WHERE diem BETWEEN 5 AND 8` tương đương với biểu thức nào?',
    options: ['`diem > 5 AND diem < 8`', '*`diem >= 5 AND diem <= 8`', '`diem >= 5 OR diem <= 8`', '`diem IN (5, 8)`'], explanation: '`BETWEEN a AND b` bao gồm cả hai biên, tức `>= a AND <= b`.' },
  { id: 'q_db_07', courseId: 'crs_db', chapter: 3, chapterTitle: 'Chương 3. Ngôn ngữ SQL', conceptId: 'cpt_db_sql_basic', topic: 'SQL cơ bản', difficulty: 'medium',
    content: 'Hàm tổng hợp nào đếm số bản ghi **bỏ qua giá trị NULL** nếu không dùng `*`?',
    options: ['`SUM`', '*`COUNT(cot)`', '`COUNT(*)`', '`AVG`'], explanation: '`COUNT(cot)` chỉ đếm các bản ghi có `cot` khác NULL; `COUNT(*)` đếm tất cả bản ghi kể cả khi có NULL.' },
  { id: 'q_db_08', courseId: 'crs_db', chapter: 4, chapterTitle: 'Chương 4. Liên kết bảng', conceptId: 'cpt_db_join', topic: 'JOIN', difficulty: 'medium',
    content: '`LEFT JOIN` giữ lại những bản ghi nào của bảng bên trái?',
    options: ['Chỉ bản ghi khớp', '*Tất cả bản ghi, kể cả không khớp (cột phải nhận NULL)', 'Chỉ bản ghi không khớp', 'Không bản ghi nào'], explanation: '`LEFT JOIN` giữ toàn bộ bảng trái; nếu không có bản ghi tương ứng bên phải thì các cột bên phải là NULL.' },
  { id: 'q_db_09', courseId: 'crs_db', chapter: 4, chapterTitle: 'Chương 4. Liên kết bảng', conceptId: 'cpt_db_join', topic: 'JOIN', difficulty: 'hard',
    content: 'Với hai bảng lần lượt có $m$ và $n$ bản ghi, tích Đề-các có bao nhiêu bản ghi?',
    options: ['$m + n$', '$\\max(m, n)$', '*$m \\times n$', '$m - n$'], explanation: 'Tích Đề-các ghép mọi bản ghi của bảng này với mọi bản ghi của bảng kia nên có $m \\times n$ bản ghi.' },
  { id: 'q_db_10', courseId: 'crs_db', chapter: 4, chapterTitle: 'Chương 4. Liên kết bảng', conceptId: 'cpt_db_join', topic: 'JOIN', difficulty: 'medium',
    content: 'Sự khác nhau giữa `WHERE` và `HAVING` là gì?',
    options: ['Không có khác nhau', '*`WHERE` lọc trước khi gộp nhóm, `HAVING` lọc sau khi gộp nhóm', '`HAVING` chỉ dùng với `ORDER BY`', '`WHERE` chỉ dùng cho bảng lớn'], explanation: '`WHERE` lọc từng bản ghi trước `GROUP BY`; `HAVING` lọc theo kết quả hàm tổng hợp sau khi nhóm.' },
  { id: 'q_db_11', courseId: 'crs_db', chapter: 5, chapterTitle: 'Chương 5. SQL nâng cao', conceptId: 'cpt_db_sql_advanced', topic: 'Truy vấn con', difficulty: 'medium',
    content: 'Truy vấn con trả về nhiều dòng cần đi cùng toán tử nào?',
    options: ['`=`', '`<>`', '*`IN`', '`LIKE`'], explanation: 'So sánh với tập nhiều giá trị phải dùng `IN` (hoặc `ANY`/`ALL`); dùng `=` sẽ gây lỗi khi truy vấn con trả về nhiều dòng.' },
  { id: 'q_db_12', courseId: 'crs_db', chapter: 5, chapterTitle: 'Chương 5. SQL nâng cao', conceptId: 'cpt_db_sql_advanced', topic: 'Hàm cửa sổ', difficulty: 'hard',
    content: 'Hàm cửa sổ `ROW_NUMBER()` khác `RANK()` ở điểm nào khi có giá trị đồng hạng?',
    options: ['Hoàn toàn giống nhau', '*`ROW_NUMBER` luôn tăng liên tiếp, `RANK` để trống thứ hạng khi đồng hạng', '`RANK` không cần `OVER`', '`ROW_NUMBER` chỉ dùng cho số'], explanation: 'Với hai bản ghi đồng hạng nhất, `RANK()` cho `1, 1, 3` còn `ROW_NUMBER()` cho `1, 2, 3`.' },
  { id: 'q_db_13', courseId: 'crs_db', chapter: 6, chapterTitle: 'Chương 6. Chuẩn hoá', conceptId: 'cpt_db_normalization', topic: 'Chuẩn hoá', difficulty: 'medium',
    content: 'Dạng chuẩn 3NF loại bỏ loại phụ thuộc nào?',
    options: ['Phụ thuộc hàm đầy đủ vào khoá', '*Phụ thuộc bắc cầu vào khoá', 'Phụ thuộc đa trị', 'Mọi phụ thuộc hàm'], explanation: '3NF yêu cầu không có thuộc tính không khoá phụ thuộc bắc cầu vào khoá chính (đã đạt 2NF).' },
  { id: 'q_db_14', courseId: 'crs_db', chapter: 6, chapterTitle: 'Chương 6. Chuẩn hoá', conceptId: 'cpt_db_normalization', topic: 'Chuẩn hoá', difficulty: 'hard',
    content: 'Bảng `Diem(maSV, maMH, tenMH, diem)` có `tenMH` phụ thuộc `maMH` — bảng này vi phạm dạng chuẩn nào?',
    options: ['1NF', '*2NF', '3NF', 'BCNF'], explanation: '`tenMH` phụ thuộc vào một phần của khoá ghép `(maSV, maMH)` ⇒ vi phạm 2NF (phụ thuộc bộ phận).' },
  { id: 'q_db_15', courseId: 'crs_db', chapter: 7, chapterTitle: 'Chương 7. Giao dịch', conceptId: 'cpt_db_transaction', topic: 'Giao dịch', difficulty: 'medium',
    content: 'Tính chất `Atomicity` của giao dịch nghĩa là gì?',
    options: ['*Hoặc thực hiện tất cả, hoặc không thực hiện gì', 'Dữ liệu luôn hợp lệ', 'Giao dịch không bị chặn', 'Dữ liệu không bị mất khi mất điện'], explanation: 'ACID: Atomicity (nguyên tử), Consistency (nhất quán), Isolation (cô lập), Durability (bền vững).' },
  { id: 'q_db_16', courseId: 'crs_db', chapter: 7, chapterTitle: 'Chương 7. Giao dịch', conceptId: 'cpt_db_transaction', topic: 'Giao dịch', difficulty: 'hard',
    content: 'Hiện tượng "đọc bẩn" (dirty read) là gì?',
    options: ['Đọc dữ liệu bị mã hoá', '*Đọc dữ liệu do giao dịch khác ghi nhưng chưa cam kết', 'Đọc hai lần cho kết quả khác nhau', 'Đọc dữ liệu đã bị xoá'], explanation: 'Đọc bẩn xảy ra khi giao dịch khác ghi dữ liệu rồi **rollback**; mức cô lập `READ COMMITTED` trở lên ngăn hiện tượng này.' },
  { id: 'q_db_17', courseId: 'crs_db', chapter: 8, chapterTitle: 'Chương 8. Chỉ mục', conceptId: 'cpt_db_index', topic: 'Chỉ mục', difficulty: 'medium',
    content: 'Chỉ mục (index) giúp ích chủ yếu cho thao tác nào?',
    options: ['`INSERT`', '*`SELECT` theo điều kiện trên cột được đánh chỉ mục', '`DROP TABLE`', '`CREATE VIEW`'], explanation: 'Index tăng tốc tìm kiếm/lọc nhưng làm chậm ghi vì phải cập nhật cấu trúc chỉ mục.' },
  { id: 'q_db_18', courseId: 'crs_db', chapter: 8, chapterTitle: 'Chương 8. Chỉ mục', conceptId: 'cpt_db_index', topic: 'Chỉ mục', difficulty: 'hard',
    content: 'Vì sao chỉ mục B-cây hỗ trợ tốt truy vấn khoảng (range query)?',
    options: ['Vì lưu dữ liệu theo bảng băm', '*Vì các khoá được lưu theo thứ tự nên có thể duyệt liên tiếp', 'Vì chỉ mục nằm trong bộ nhớ đệm', 'Vì B-cây có độ cao lớn'], explanation: 'B-cây giữ khoá có thứ tự, các nút lá liên kết nhau nên duyệt khoảng `BETWEEN` rất hiệu quả (khác bảng băm chỉ tra cứu bằng khoá đúng).' },
  {
    id: 'q_db_19', courseId: 'crs_db', chapter: 4, chapterTitle: 'Chương 4. Liên kết bảng', conceptId: 'cpt_db_join', topic: 'JOIN', difficulty: 'medium', type: 'fill-blank',
    content: 'Điền loại JOIN giữ lại **tất cả** bản ghi của cả hai bảng (không khớp thì NULL): `FULL ______ JOIN`.',
    options: [], answerText: 'OUTER', explanation: '`FULL OUTER JOIN` (gọi tắt `FULL JOIN`) giữ toàn bộ bản ghi của cả hai phía; phía thiếu dữ liệu nhận NULL.' },
  {
    id: 'q_db_20', courseId: 'crs_db', chapter: 3, chapterTitle: 'Chương 3. Ngôn ngữ SQL', conceptId: 'cpt_db_sql_basic', topic: 'SQL cơ bản', difficulty: 'medium', type: 'multiple-choice',
    content: 'Chọn **tất cả** mệnh đề có thể xuất hiện trong câu `SELECT` của SQL chuẩn.',
    options: ['*`WHERE`', '*`GROUP BY`', '*`ORDER BY`', '`LOOP`'], explanation: '`LOOP` là cú pháp của ngôn ngữ lập trình, không phải mệnh đề SQL. `WHERE`, `GROUP BY`, `ORDER BY`, `HAVING`, `LIMIT` đều hợp lệ.' },

  /* -------------------------------- MẠNG MÁY TÍNH -------------------------------- */
  { id: 'q_net_01', courseId: 'crs_net', chapter: 1, chapterTitle: 'Chương 1. Tổng quan', conceptId: 'cpt_net_osi', topic: 'Mô hình OSI', difficulty: 'easy',
    content: 'Mô hình OSI có bao nhiêu tầng?',
    options: ['4', '5', '*7', '8'], explanation: 'OSI gồm 7 tầng: Vật lý, Liên kết dữ liệu, Mạng, Giao vận, Phiên, Trình diễn, Ứng dụng.' },
  { id: 'q_net_02', courseId: 'crs_net', chapter: 1, chapterTitle: 'Chương 1. Tổng quan', conceptId: 'cpt_net_osi', topic: 'Mô hình OSI', difficulty: 'medium',
    content: 'Đơn vị dữ liệu (PDU) ở tầng giao vận được gọi là gì?',
    options: ['Frame', 'Packet', '*Segment (TCP) / Datagram (UDP)', 'Bit'], explanation: 'Tầng giao vận tạo **segment** (TCP) hoặc **datagram** (UDP); tầng mạng tạo packet, tầng liên kết dữ liệu tạo frame.' },
  { id: 'q_net_03', courseId: 'crs_net', chapter: 1, chapterTitle: 'Chương 1. Tổng quan', conceptId: 'cpt_net_osi', topic: 'Mô hình OSI', difficulty: 'medium',
    content: 'Thiết bị nào hoạt động chủ yếu ở tầng 2 của mô hình OSI?',
    options: ['Router', '*Switch', 'Hub', 'Modem quang'], explanation: 'Switch chuyển mạch theo địa chỉ MAC (tầng 2); router định tuyến theo địa chỉ IP (tầng 3); hub chỉ lặp tín hiệu ở tầng 1.' },
  { id: 'q_net_04', courseId: 'crs_net', chapter: 2, chapterTitle: 'Chương 2. Tầng ứng dụng', conceptId: 'cpt_net_application', topic: 'HTTP', difficulty: 'easy',
    content: 'Cổng mặc định của HTTP và HTTPS lần lượt là gì?',
    options: ['21 và 22', '*80 và 443', '25 và 110', '53 và 67'], explanation: 'HTTP mặc định cổng 80, HTTPS cổng 443. FTP là 21, SSH là 22, DNS là 53.' },
  { id: 'q_net_05', courseId: 'crs_net', chapter: 2, chapterTitle: 'Chương 2. Tầng ứng dụng', conceptId: 'cpt_net_application', topic: 'DNS', difficulty: 'medium',
    content: 'Bản ghi DNS loại `A` dùng để làm gì?',
    options: ['*Ánh xạ tên miền sang địa chỉ IPv4', 'Ánh xạ tên miền sang IPv6', 'Chỉ ra máy chủ thư', 'Chỉ ra máy chủ tên miền'], explanation: '`A` → IPv4, `AAAA` → IPv6, `MX` → máy chủ thư, `NS` → máy chủ tên miền.' },
  { id: 'q_net_06', courseId: 'crs_net', chapter: 2, chapterTitle: 'Chương 2. Tầng ứng dụng', conceptId: 'cpt_net_application', topic: 'HTTP', difficulty: 'medium',
    content: 'Mã trạng thái HTTP `404` có ý nghĩa gì?',
    options: ['Lỗi máy chủ nội bộ', '*Không tìm thấy tài nguyên', 'Chuyển hướng vĩnh viễn', 'Yêu cầu quá nhiều lần'], explanation: '4xx là lỗi phía client: `404` không tìm thấy, `403` bị cấm, `400` yêu cầu sai. `500` là lỗi phía máy chủ.' },
  { id: 'q_net_07', courseId: 'crs_net', chapter: 3, chapterTitle: 'Chương 3. Tầng giao vận', conceptId: 'cpt_net_transport', topic: 'TCP/UDP', difficulty: 'medium',
    content: 'Vì sao DNS thường dùng UDP thay vì TCP?',
    options: ['UDP an toàn hơn', '*UDP ít độ trễ hơn cho truy vấn ngắn và không cần bắt tay', 'TCP không hỗ trợ cổng 53', 'UDP mã hoá dữ liệu'], explanation: 'Truy vấn DNS thường nhỏ, một gói là đủ; UDP tránh chi phí bắt tay 3 bước. Mất gói thì client tự thử lại.' },
  { id: 'q_net_08', courseId: 'crs_net', chapter: 3, chapterTitle: 'Chương 3. Tầng giao vận', conceptId: 'cpt_net_transport', topic: 'TCP/UDP', difficulty: 'hard',
    content: 'TCP đảm bảo truyền tin cậy nhờ cơ chế nào?',
    options: ['Chỉ dùng mã kiểm tra', '*Bắt tay 3 bước, số thứ tự, xác nhận ACK và truyền lại', 'Chia gói thành nhiều mảnh', 'Nén dữ liệu'], explanation: 'TCP dùng số thứ tự + ACK + timeout để truyền lại gói mất, kèm điều khiển luồng và tắc nghẽn.' },
  { id: 'q_net_09', courseId: 'crs_net', chapter: 3, chapterTitle: 'Chương 3. Tầng giao vận', conceptId: 'cpt_net_transport', topic: 'TCP/UDP', difficulty: 'medium',
    content: 'Đặc điểm nào **đúng** với UDP?',
    options: ['Đảm bảo thứ tự gói tin', 'Có điều khiển tắc nghẽn', '*Không đảm bảo giao hàng, độ trễ thấp', 'Bắt buộc bắt tay 3 bước'], explanation: 'UDP là giao thức "best effort": không bắt tay, không xác nhận, không truyền lại — phù hợp cho video, game, DNS.' },
  { id: 'q_net_10', courseId: 'crs_net', chapter: 4, chapterTitle: 'Chương 4. Tầng mạng', conceptId: 'cpt_net_ip', topic: 'Địa chỉ IP', difficulty: 'medium',
    content: 'Với tiền tố mạng `/26`, một mạng con có bao nhiêu địa chỉ **dùng được** cho host?',
    options: ['64', '*62', '30', '126'], explanation: '`/26` cho $2^{6} = 64$ địa chỉ, trừ địa chỉ mạng và địa chỉ broadcast còn 62 host.' },
  { id: 'q_net_11', courseId: 'crs_net', chapter: 4, chapterTitle: 'Chương 4. Tầng mạng', conceptId: 'cpt_net_ip', topic: 'Địa chỉ IP', difficulty: 'hard',
    content: 'Địa chỉ `192.168.1.10` thuộc loại địa chỉ nào?',
    options: ['Địa chỉ công khai', '*Địa chỉ riêng (private)', 'Địa chỉ loopback', 'Địa chỉ multicast'], explanation: 'Dải `192.168.0.0/16` là địa chỉ riêng (RFC 1918), cần NAT khi ra Internet. Loopback là `127.0.0.0/8`.' },
  { id: 'q_net_12', courseId: 'crs_net', chapter: 4, chapterTitle: 'Chương 4. Tầng mạng', conceptId: 'cpt_net_ip', topic: 'Giao thức IP', difficulty: 'medium',
    content: 'Trường TTL trong gói IP có tác dụng gì?',
    options: ['Đo băng thông', '*Giới hạn số lần chuyển tiếp, tránh gói lặp vô hạn', 'Mã hoá dữ liệu', 'Sắp xếp lại gói'], explanation: 'Mỗi router giảm TTL đi 1; TTL về 0 thì gói bị loại và gửi ICMP "time exceeded".' },
  { id: 'q_net_13', courseId: 'crs_net', chapter: 5, chapterTitle: 'Chương 5. Định tuyến', conceptId: 'cpt_net_routing', topic: 'Định tuyến', difficulty: 'medium',
    content: 'Giao thức định tuyến nào là giao thức **trạng thái liên kết**?',
    options: ['RIP', '*OSPF', 'BGP', 'DHCP'], explanation: 'OSPF dùng thuật toán Dijkstra trên bản đồ trạng thái liên kết; RIP là vector khoảng cách, BGP định tuyến giữa các miền.' },
  { id: 'q_net_14', courseId: 'crs_net', chapter: 5, chapterTitle: 'Chương 5. Định tuyến', conceptId: 'cpt_net_routing', topic: 'Định tuyến', difficulty: 'hard',
    content: 'RIP giới hạn số bước nhảy (hop) tối đa là bao nhiêu?',
    options: ['8', '*15', '31', '255'], explanation: 'RIP coi 16 bước nhảy là "không tới được" nên chỉ dùng cho mạng nhỏ (tối đa 15 hop).' },
  { id: 'q_net_15', courseId: 'crs_net', chapter: 6, chapterTitle: 'Chương 6. Tầng liên kết', conceptId: 'cpt_net_link', topic: 'Tầng liên kết', difficulty: 'medium',
    content: 'Địa chỉ MAC có bao nhiêu bit?',
    options: ['32 bit', '*48 bit', '64 bit', '128 bit'], explanation: 'MAC dài 48 bit, thường ghi dạng 6 cặp hệ 16 như `00:1A:2B:3C:4D:5E`.' },
  { id: 'q_net_16', courseId: 'crs_net', chapter: 6, chapterTitle: 'Chương 6. Tầng liên kết', conceptId: 'cpt_net_link', topic: 'Ethernet', difficulty: 'hard',
    content: 'Giao thức CSMA/CD được dùng chủ yếu trong mạng nào?',
    options: ['Wi-Fi', '*Ethernet dùng chung phương tiện (half-duplex)', 'Mạng quang chuyển mạch', 'Mạng di động 4G'], explanation: 'CSMA/CD phát hiện xung đột trên Ethernet half-duplex; Wi-Fi dùng CSMA/CA (tránh xung đột).' },
  { id: 'q_net_17', courseId: 'crs_net', chapter: 7, chapterTitle: 'Chương 7. Mạng không dây', conceptId: 'cpt_net_wireless', topic: 'Wi-Fi', difficulty: 'medium',
    content: 'Chuẩn Wi-Fi nào hoạt động ở băng tần 5 GHz với tốc độ cao?',
    options: ['802.11b', '802.11g', '*802.11ac', '802.11 (bản gốc)'], explanation: '802.11 ac/ax dùng băng tần 5 GHz trở lên cho thông lượng cao; 802.11b/g dùng 2.4 GHz.' },
  { id: 'q_net_18', courseId: 'crs_net', chapter: 8, chapterTitle: 'Chương 8. An ninh mạng', conceptId: 'cpt_net_security', topic: 'An ninh mạng', difficulty: 'hard',
    content: 'Tấn công MITM (man-in-the-middle) trên HTTP được giảm thiểu bằng cách nào?',
    options: ['Nén dữ liệu', '*Dùng HTTPS/TLS để mã hoá và xác thực máy chủ', 'Đổi cổng mặc định', 'Ẩn địa chỉ IP'], explanation: 'TLS cung cấp mã hoá và xác thực chứng chỉ, ngăn kẻ đứng giữa đọc hoặc sửa dữ liệu.' },

  /* -------------------------------- HỆ ĐIỀU HÀNH -------------------------------- */
  { id: 'q_os_01', courseId: 'crs_os', chapter: 1, chapterTitle: 'Chương 1. Tổng quan', conceptId: 'cpt_os_process', topic: 'Tiến trình', difficulty: 'easy',
    content: 'Tiến trình (process) khác luồng (thread) ở điểm cơ bản nào?',
    options: ['*Tiến trình có không gian địa chỉ riêng, các luồng trong cùng tiến trình chia sẻ bộ nhớ', 'Luồng luôn chạy nhanh hơn tiến trình', 'Tiến trình không thể tạo luồng', 'Luồng có bảng trang riêng'], explanation: 'Tiến trình là đơn vị cấp phát tài nguyên với không gian địa chỉ riêng; luồng là đơn vị lập lịch, chia sẻ bộ nhớ và tệp với luồng cùng tiến trình.' },
  { id: 'q_os_02', courseId: 'crs_os', chapter: 1, chapterTitle: 'Chương 1. Tổng quan', conceptId: 'cpt_os_process', topic: 'Tiến trình', difficulty: 'medium',
    content: 'Trạng thái nào **không** thuộc vòng đời cơ bản của một tiến trình?',
    options: ['Sẵn sàng (ready)', 'Đang chạy (running)', 'Chờ (blocked)', '*Tạm dừng vĩnh viễn (suspended forever)'], explanation: 'Năm trạng thái cơ bản: mới (new), sẵn sàng, đang chạy, chờ, kết thúc (terminated). Không có "tạm dừng vĩnh viễn".' },
  { id: 'q_os_03', courseId: 'crs_os', chapter: 1, chapterTitle: 'Chương 1. Tổng quan', conceptId: 'cpt_os_process', topic: 'Tiến trình', difficulty: 'medium',
    content: 'Lệnh `fork()` trong hệ điều hành họ Unix tạo ra gì?',
    options: ['Một luồng mới trong tiến trình hiện tại', '*Một tiến trình con là bản sao của tiến trình gọi (sau đó thay thế bằng `exec`)', 'Một vùng nhớ chia sẻ', 'Một tệp mới'], explanation: '`fork()` tạo tiến trình con sao chép không gian địa chỉ (cơ chế copy-on-write); thường kèm `exec()` để nạp chương trình mới.' },
  { id: 'q_os_04', courseId: 'crs_os', chapter: 2, chapterTitle: 'Chương 2. Luồng và lập lịch', conceptId: 'cpt_os_thread', topic: 'Luồng', difficulty: 'medium',
    content: 'Nhược điểm chính khi dùng nhiều luồng trong cùng tiến trình là gì?',
    options: ['Tốn quá nhiều bộ nhớ cho mỗi luồng', '*Một luồng bị lỗi nghiêm trọng có thể làm chết cả tiến trình', 'Không thể giao tiếp giữa các luồng', 'Không tận dụng được CPU đa nhân'], explanation: 'Vì chia sẻ không gian địa chỉ, lỗi bộ nhớ của một luồng ảnh hưởng toàn bộ tiến trình; đồng thời cần đồng bộ để tránh tranh chấp.' },
  { id: 'q_os_05', courseId: 'crs_os', chapter: 2, chapterTitle: 'Chương 2. Luồng và lập lịch', conceptId: 'cpt_os_scheduling', topic: 'Lập lịch', difficulty: 'medium',
    content: 'Thuật toán lập lịch nào có thể gây **đói** (starvation) vì ưu tiên công việc ngắn?',
    options: ['Round Robin', 'FCFS', '*SJF (Shortest Job First)', 'Bảng lập lịch nhiều mức'], explanation: 'SJF luôn chọn công việc ngắn nhất nên công việc dài có thể chờ rất lâu (đói). RR ngăn điều này bằng lượng tử thời gian.' },
  { id: 'q_os_06', courseId: 'crs_os', chapter: 2, chapterTitle: 'Chương 2. Luồng và lập lịch', conceptId: 'cpt_os_scheduling', topic: 'Lập lịch', difficulty: 'hard',
    content: 'Với ba tiến trình có thời gian CPU lần lượt 5, 3, 8 ms đến cùng lúc, thời gian chờ trung bình của SJF là bao nhiêu?',
    options: ['8 ms', '*3.67 ms', '5.33 ms', '16 ms'], explanation: 'SJF sắp theo chiều tăng: 3, 5, 8. Chờ lần lượt 0, 3, 8 ⇒ trung bình $(0+3+8)/3 = 3.67$ ms.' },
  { id: 'q_os_07', courseId: 'crs_os', chapter: 3, chapterTitle: 'Chương 3. Đồng bộ', conceptId: 'cpt_os_sync', topic: 'Đồng bộ', difficulty: 'medium',
    content: 'Điều kiện nào **không** thuộc ba điều kiện cần của bài toán miền găng (critical section)?',
    options: ['Loại trừ tương hỗ (mutual exclusion)', 'Tiến triển (progress)', '*Ưu tiên tiến trình có PID nhỏ hơn', 'Chờ đợi có giới hạn (bounded waiting)'], explanation: 'Ba điều kiện là: loại trừ tương hỗ, tiến triển và chờ đợi có giới hạn. Không có yêu cầu về PID.' },
  { id: 'q_os_08', courseId: 'crs_os', chapter: 3, chapterTitle: 'Chương 3. Đồng bộ', conceptId: 'cpt_os_sync', topic: 'Đồng bộ', difficulty: 'hard',
    content: 'Đoạn mã sau minh hoạ vấn đề gì nếu chạy hai luồng?',
    code: 'dem = dem + 1;   // không dùng khoá',
    codeLanguage: 'c',
    options: ['Tràn số nguyên', '*Tranh chấp dữ liệu (race condition) do ba thao tác đọc–sửa–ghi không nguyên tử', 'Rò rỉ bộ nhớ', 'Deadlock'], explanation: '`dem = dem + 1` gồm đọc, cộng, ghi; hai luồng xen kẽ có thể làm mất một lần tăng. Cần khoá (mutex) hoặc thao tác nguyên tử.' },
  { id: 'q_os_09', courseId: 'crs_os', chapter: 3, chapterTitle: 'Chương 3. Đồng bộ', conceptId: 'cpt_os_sync', topic: 'Đồng bộ', difficulty: 'medium', type: 'fill-blank',
    content: 'Điền tên cơ chế đồng bộ dùng hai thao tác `P()` (chờ) và `V()` (giải phóng): ______.',
    options: [], answerText: 'Semaphore', explanation: 'Semaphore là biến nguyên có hai thao tác P (wait – giảm và chờ nếu bằng 0) và V (signal – tăng và đánh thức).' },
  { id: 'q_os_10', courseId: 'crs_os', chapter: 4, chapterTitle: 'Chương 4. Bế tắc', conceptId: 'cpt_os_deadlock', topic: 'Bế tắc', difficulty: 'medium',
    content: 'Điều kiện nào **không** phải là bốn điều kiện Coffman của bế tắc?',
    options: ['Loại trừ tương hỗ', 'Giữ và chờ', 'Không thể tước đoạt tài nguyên', '*Tài nguyên được cấp phát theo thứ tự tăng dần'], explanation: 'Bốn điều kiện Coffman: loại trừ tương hỗ, giữ và chờ, không tước đoạt, và chờ vòng. Cấp phát theo thứ tự là cách **phòng tránh**, không phải điều kiện gây bế tắc.' },
  { id: 'q_os_11', courseId: 'crs_os', chapter: 4, chapterTitle: 'Chương 4. Bế tắc', conceptId: 'cpt_os_deadlock', topic: 'Bế tắc', difficulty: 'hard',
    content: 'Với tài nguyên chỉ có **một** thực thể mỗi loại, công cụ nào phát hiện bế tắc hiệu quả?',
    options: ['Ma trận cấp phát', '*Đồ thị cấp phát tài nguyên (đồ thị chờ)', 'Bảng trang', 'Hàng đợi lập lịch'], explanation: 'Với một thực thể mỗi loại, chu trình trong đồ thị cấp phát là điều kiện **cần và đủ** để có bế tắc. Nhiều thực thể thì dùng thuật toán Banker.' },
  { id: 'q_os_12', courseId: 'crs_os', chapter: 5, chapterTitle: 'Chương 5. Bộ nhớ', conceptId: 'cpt_os_memory', topic: 'Cấp phát bộ nhớ', difficulty: 'medium',
    content: 'Thuật toán cấp phát `First Fit` hoạt động như thế nào?',
    options: ['Chọn vùng nhớ lớn nhất đủ chứa', '*Chọn vùng nhớ đầu tiên đủ lớn theo thứ tự địa chỉ', 'Chọn vùng nhớ nhỏ nhất đủ chứa', 'Chọn vùng nhớ cuối cùng'], explanation: 'First Fit duyệt từ đầu và chọn lỗ trống đầu tiên đủ lớn; Best Fit chọn nhỏ nhất đủ, Worst Fit chọn lớn nhất.' },
  { id: 'q_os_13', courseId: 'crs_os', chapter: 5, chapterTitle: 'Chương 5. Bộ nhớ', conceptId: 'cpt_os_memory', topic: 'Phân trang', difficulty: 'hard',
    content: 'Cơ chế phân trang (paging) giải quyết vấn đề gì?',
    options: ['Tăng tốc CPU', '*Giảm phân mảnh ngoài bằng cách chia bộ nhớ thành khối cố định', 'Loại bỏ hoàn toàn ngắt', 'Tăng dung lượng RAM vật lý'], explanation: 'Phân trang chia bộ nhớ thành khung/trang kích thước cố định nên chỉ còn phân mảnh nội bộ nhỏ, loại bỏ phân mảnh ngoài.' },
  { id: 'q_os_14', courseId: 'crs_os', chapter: 6, chapterTitle: 'Chương 6. Bộ nhớ ảo', conceptId: 'cpt_os_virtual_memory', topic: 'Bộ nhớ ảo', difficulty: 'medium',
    content: 'Hiện tượng "rung lắc" (thrashing) xảy ra khi nào?',
    options: ['Khi bộ nhớ ảo gấp đôi RAM', '*Khi hệ thống dành phần lớn thời gian để nạp trang thay vì thực thi tiến trình', 'Khi CPU chạy quá nóng', 'Khi dùng quá nhiều luồng'], explanation: 'Thrashing xảy ra khi số khung trang cấp cho tiến trình quá ít so với tập làm việc, gây nạp/hoán đổi trang liên tục.' },
  { id: 'q_os_15', courseId: 'crs_os', chapter: 6, chapterTitle: 'Chương 6. Bộ nhớ ảo', conceptId: 'cpt_os_virtual_memory', topic: 'Bộ nhớ ảo', difficulty: 'hard',
    content: 'Trong bộ nhớ ảo phân trang, địa chỉ ảo được tách thành hai phần nào?',
    options: ['Byte cao và byte thấp', '*Số trang (page number) và độ lệch (offset)', 'Toạ độ bộ nhớ và khối', 'Segment và offset đoạn'], explanation: 'Số trang làm chỉ mục vào bảng trang để lấy số khung; độ lệch giữ nguyên để tính địa chỉ vật lý trong khung.' },
  { id: 'q_os_16', courseId: 'crs_os', chapter: 7, chapterTitle: 'Chương 7. Hệ thống tập tin', conceptId: 'cpt_os_filesystem', topic: 'Hệ thống tập tin', difficulty: 'medium',
    content: 'Cấu trúc nào lưu thông tin mô tả tập tin và vị trí các khối dữ liệu?',
    options: ['Bảng tiến trình', '*inode (bảng chỉ mục tập tin)', 'Bộ đệm trang', 'Bảng phân trang'], explanation: 'inode lưu thuộc tính (quyền, kích thước, thời gian) và danh sách con trỏ tới các khối dữ liệu, không lưu tên tập tin.' },
  { id: 'q_os_17', courseId: 'crs_os', chapter: 7, chapterTitle: 'Chương 7. Hệ thống tập tin', conceptId: 'cpt_os_filesystem', topic: 'Hệ thống tập tin', difficulty: 'hard',
    content: 'Cấp phát tập tin theo **chỉ mục (indexed allocation)** có ưu điểm gì so với cấp phát liên tục?',
    options: ['Truy xuất tuần tự nhanh hơn', '*Không cần vùng liên tục nên tránh phân mảnh ngoài và vẫn truy cập trực tiếp được', 'Không cần bảng chỉ mục', 'Tiết kiệm bộ nhớ hơn liên kết'], explanation: 'Khối chỉ mục (index block) lưu địa chỉ các khối dữ liệu nên tập tin có thể nằm rải rác mà vẫn truy cập trực tiếp được.' },
  { id: 'q_os_18', courseId: 'crs_os', chapter: 2, chapterTitle: 'Chương 2. Luồng và lập lịch', conceptId: 'cpt_os_scheduling', topic: 'Lập lịch', difficulty: 'medium',
    content: 'Round Robin dùng lượng tử thời gian (time quantum) quá **lớn** sẽ dẫn tới hành vi giống thuật toán nào?',
    options: ['SJF', '*FCFS', 'Đa mức phản hồi', 'EDF'], explanation: 'Nếu lượng tử lớn hơn thời gian CPU cần thiết, mỗi tiến trình chạy trọn một lượt giống FCFS nên thời gian phản hồi kém.' },

  /* ---------------------- LẬP TRÌNH HƯỚNG ĐỐI TƯỢNG (JAVA) ---------------------- */
  { id: 'q_java_01', courseId: 'crs_java', chapter: 1, chapterTitle: 'Chương 1. Lớp và đối tượng', conceptId: 'cpt_java_class', topic: 'Lớp và đối tượng', difficulty: 'easy',
    content: 'Hàm khởi tạo (constructor) trong Java có đặc điểm gì?',
    options: ['*Cùng tên với lớp và không có kiểu trả về', 'Có kiểu trả về `void`', 'Phải là `static`', 'Chỉ được gọi một lần trong toàn chương trình'], explanation: 'Constructor cùng tên lớp, không khai báo kiểu trả về, được gọi khi dùng `new` để khởi tạo đối tượng.' },
  { id: 'q_java_02', courseId: 'crs_java', chapter: 1, chapterTitle: 'Chương 1. Lớp và đối tượng', conceptId: 'cpt_java_class', topic: 'Đóng gói', difficulty: 'medium',
    content: 'Từ khoá `private` cho thuộc tính lớp nhằm mục đích gì?',
    options: ['Cho phép truy cập từ mọi nơi', '*Đóng gói, buộc truy cập qua phương thức getter/setter', 'Tăng tốc chương trình', 'Cho phép kế thừa thuộc tính'], explanation: 'Đóng gói che giấu trạng thái nội bộ, chỉ lộ ra qua phương thức công khai nên dễ kiểm soát tính hợp lệ của dữ liệu.' },
  { id: 'q_java_03', courseId: 'crs_java', chapter: 2, chapterTitle: 'Chương 2. Kế thừa', conceptId: 'cpt_java_inheritance', topic: 'Kế thừa', difficulty: 'medium',
    content: 'Từ khoá nào dùng để gọi hàm khởi tạo của lớp cha?',
    options: ['`this()`', '*`super()`', '`parent()`', '`base()`'], explanation: '`super(...)` gọi constructor của lớp cha; `this(...)` gọi constructor khác trong cùng lớp.' },
  { id: 'q_java_04', courseId: 'crs_java', chapter: 2, chapterTitle: 'Chương 2. Kế thừa', conceptId: 'cpt_java_inheritance', topic: 'Kế thừa', difficulty: 'hard',
    content: 'Trong Java, một lớp có thể kế thừa bao nhiêu lớp?',
    options: ['Nhiều lớp tuỳ ý', '*Đúng một lớp (đơn kế thừa), nhưng có thể hiện thực nhiều interface', 'Không kế thừa được', 'Hai lớp'], explanation: 'Java chỉ cho đơn kế thừa lớp để tránh xung đột kim cương; đa kế thừa hành vi đạt được qua interface.' },
  { id: 'q_java_05', courseId: 'crs_java', chapter: 3, chapterTitle: 'Chương 3. Đa hình', conceptId: 'cpt_java_polymorphism', topic: 'Đa hình', difficulty: 'medium',
    content: 'Annotaion `@Override` có tác dụng gì?',
    options: ['Bắt buộc phương thức chạy nhanh hơn', '*Báo cho trình biên dịch kiểm tra phương thức thật sự ghi đè phương thức lớp cha', 'Chuyển phương thức thành `static`', 'Cho phép nạp chồng (overload)'], explanation: '`@Override` giúp phát hiện lỗi chính tả/chữ ký sai khi ghi đè; nếu không khớp, trình biên dịch báo lỗi.' },
  { id: 'q_java_06', courseId: 'crs_java', chapter: 3, chapterTitle: 'Chương 3. Đa hình', conceptId: 'cpt_java_polymorphism', topic: 'Đa hình', difficulty: 'hard',
    content: 'Cho đoạn mã, kết quả in ra là gì?',
    code: 'class A { String ten() { return "A"; } }\nclass B extends A { String ten() { return "B"; } }\n\nA x = new B();\nSystem.out.print(x.ten());',
    codeLanguage: 'java',
    options: ['A', '*B', 'AB', 'Lỗi biên dịch'], explanation: 'Java dùng **liên kết động**: phương thức được gọi theo kiểu thực tế của đối tượng (`new B()`), nên in ra `B`.' },
  { id: 'q_java_07', courseId: 'crs_java', chapter: 4, chapterTitle: 'Chương 4. Interface', conceptId: 'cpt_java_interface', topic: 'Interface', difficulty: 'medium',
    content: 'Phương thức trong interface (trước Java 8) có đặc điểm gì?',
    options: ['Có thân hàm đầy đủ', '*Mặc định là `public abstract` (không có thân hàm)', 'Luôn là `static`', 'Không được khai báo'], explanation: 'Trước Java 8, interface chỉ chứa hằng số và phương thức trừu tượng; từ Java 8 có thêm `default` và `static` method.' },
  { id: 'q_java_08', courseId: 'crs_java', chapter: 4, chapterTitle: 'Chương 4. Interface', conceptId: 'cpt_java_interface', topic: 'Interface', difficulty: 'medium',
    content: 'Lớp trừu tượng (abstract class) khác interface ở điểm nào?',
    options: ['Không có phương thức trừu tượng', '*Có thể có trạng thái (thuộc tính) và constructor, interface thì không', 'Không thể kế thừa', 'Chỉ dùng cho giao diện đồ hoạ'], explanation: 'Abstract class có thể chứa thuộc tính, constructor và phương thức cụ thể; interface mô tả hợp đồng hành vi, không giữ trạng thái.' },
  { id: 'q_java_09', courseId: 'crs_java', chapter: 5, chapterTitle: 'Chương 5. Collections', conceptId: 'cpt_java_collection', topic: 'Collections', difficulty: 'medium',
    content: 'Cấu trúc nào tra cứu theo khoá với độ phức tạp trung bình $O(1)$?',
    options: ['`ArrayList`', '*`HashMap`', '`LinkedList`', '`TreeMap`'], explanation: '`HashMap` dùng bảng băm cho tra cứu trung bình $O(1)$; `TreeMap` dùng cây đỏ-đen $O(\\log n)$ và sắp theo khoá.' },
  { id: 'q_java_10', courseId: 'crs_java', chapter: 5, chapterTitle: 'Chương 5. Collections', conceptId: 'cpt_java_collection', topic: 'Collections', difficulty: 'hard',
    content: 'Vì sao `ArrayList` truy cập theo chỉ số nhanh hơn `LinkedList`?',
    options: ['Vì lưu trong bộ nhớ đệm', '*Vì dùng mảng liên tục nên tính địa chỉ trực tiếp $O(1)$', 'Vì `LinkedList` không cho truy cập theo chỉ số', 'Vì `ArrayList` ít phần tử hơn'], explanation: '`ArrayList` dựa trên mảng nên truy cập $O(1)$; `LinkedList` phải duyệt từ đầu nên $O(n)$.' },
  { id: 'q_java_11', courseId: 'crs_java', chapter: 5, chapterTitle: 'Chương 5. Collections', conceptId: 'cpt_java_collection', topic: 'Generics', difficulty: 'medium',
    content: 'Khai báo `List<String> ds = new ArrayList<>();` giúp gì?',
    options: ['Tăng tốc chạy', '*Kiểm tra kiểu khi biên dịch, tránh ép kiểu thủ công khi lấy phần tử', 'Cho phép lưu mọi kiểu dữ liệu', 'Tự động sắp xếp'], explanation: 'Generics đảm bảo an toàn kiểu tại thời điểm biên dịch: chỉ thêm được `String` và lấy ra đã đúng kiểu.' },
  { id: 'q_java_12', courseId: 'crs_java', chapter: 6, chapterTitle: 'Chương 6. Ngoại lệ', conceptId: 'cpt_java_exception', topic: 'Ngoại lệ', difficulty: 'medium',
    content: 'Nhóm ngoại lệ nào bắt buộc phải xử lý hoặc khai báo `throws`?',
    options: ['`RuntimeException`', '`Error`', '*Ngoại lệ kiểm tra được (checked exception)', '`NullPointerException`'], explanation: 'Checked exception (ví dụ `IOException`, `SQLException`) buộc xử lý hoặc khai báo `throws`; `RuntimeException` không bắt buộc.' },
  { id: 'q_java_13', courseId: 'crs_java', chapter: 6, chapterTitle: 'Chương 6. Ngoại lệ', conceptId: 'cpt_java_exception', topic: 'Ngoại lệ', difficulty: 'hard',
    content: 'Thứ tự các khối `catch` quan trọng vì lý do gì?',
    options: ['Để chương trình chạy nhanh hơn', '*`catch` của lớp con phải đứng trước lớp cha, nếu không sẽ không bao giờ được chạy', 'Để tránh lỗi biên dịch về biến', 'Để dùng được `finally`'], explanation: 'Ngoại lệ khớp theo thứ tự từ trên xuống; nếu bắt lớp cha trước thì khối con không bao giờ chạy (và thường bị cảnh báo/lỗi biên dịch).' },
  { id: 'q_java_14', courseId: 'crs_java', chapter: 7, chapterTitle: 'Chương 7. Vào ra', conceptId: 'cpt_java_io', topic: 'Vào ra', difficulty: 'medium',
    content: 'Lớp nào phù hợp để đọc tệp văn bản theo từng dòng?',
    options: ['`FileInputStream`', '*`BufferedReader` kết hợp `FileReader`', '`DataOutputStream`', '`RandomAccessFile`'], explanation: '`BufferedReader.readLine()` đọc theo dòng rất tiện và có đệm; `FileInputStream` chỉ đọc byte.' },
  { id: 'q_java_15', courseId: 'crs_java', chapter: 7, chapterTitle: 'Chương 7. Vào ra', conceptId: 'cpt_java_io', topic: 'Vào ra', difficulty: 'medium',
    content: 'Cấu trúc `try-with-resources` giải quyết vấn đề gì?',
    options: ['Tăng tốc độ ghi tệp', '*Tự động đóng tài nguyên dù có ngoại lệ hay không', 'Cho phép bắt nhiều ngoại lệ', 'Nén dữ liệu'], explanation: '`try-with-resources` gọi `close()` trên mọi tài nguyên khai báo trong `try`, thay cho khối `finally` thủ công.' },
  { id: 'q_java_16', courseId: 'crs_java', chapter: 8, chapterTitle: 'Chương 8. Đa luồng', conceptId: 'cpt_java_thread', topic: 'Đa luồng', difficulty: 'medium',
    content: 'Từ khoá `synchronized` dùng để làm gì?',
    options: ['Tăng tốc độ thực thi', '*Đảm bảo chỉ một luồng vào vùng găng tại một thời điểm', 'Dừng luồng vô hạn', 'Tạo luồng mới'], explanation: '`synchronized` dùng khoá monitor của đối tượng/lớp để loại trừ tương hỗ, tránh tranh chấp dữ liệu.' },
  { id: 'q_java_17', courseId: 'crs_java', chapter: 8, chapterTitle: 'Chương 8. Đa luồng', conceptId: 'cpt_java_thread', topic: 'Đa luồng', difficulty: 'hard',
    content: 'Khác nhau giữa `wait()` và `sleep()` trong Java là gì?',
    options: ['Hoàn toàn giống nhau', '*`wait()` giải phóng khoá monitor và chờ được đánh thức, `sleep()` giữ khoá trong thời gian ngủ', '`sleep()` chỉ dùng trong `synchronized`', '`wait()` không nhận tham số thời gian'], explanation: '`wait()` (thuộc `Object`) nhả khoá và cần `notify/notifyAll`; `sleep()` (thuộc `Thread`) không nhả khoá và tự thức dậy sau thời gian.' },
  { id: 'q_java_18', courseId: 'crs_java', chapter: 9, chapterTitle: 'Chương 9. JDBC', conceptId: 'cpt_java_jdbc', topic: 'JDBC', difficulty: 'hard',
    content: 'Dùng `PreparedStatement` thay `Statement` có lợi ích chính nào?',
    options: ['Chạy chậm hơn nhưng dễ viết', '*Ngăn chặn SQL injection và tận dụng được kế hoạch thực thi', 'Cho phép nhiều kết quả đồng thời', 'Tự động tạo bảng'], explanation: '`PreparedStatement` dùng tham số `?` nên dữ liệu người dùng không bị ghép trực tiếp vào SQL, ngăn SQL injection.' },

  /* -------------------------------- LẬP TRÌNH WEB -------------------------------- */
  { id: 'q_web_01', courseId: 'crs_web', chapter: 1, chapterTitle: 'Chương 1. HTML', conceptId: 'cpt_web_html', topic: 'HTML', difficulty: 'easy',
    content: 'Thẻ nào tạo liên kết trong HTML?',
    options: ['`<link>`', '*`<a>`', '`<href>`', '`<url>`'], explanation: '`<a href="...">` tạo siêu liên kết; `<link>` dùng để nạp tài nguyên như CSS vào `<head>`.' },
  { id: 'q_web_02', courseId: 'crs_web', chapter: 1, chapterTitle: 'Chương 1. HTML', conceptId: 'cpt_web_html', topic: 'HTML', difficulty: 'medium',
    content: 'Thẻ ngữ nghĩa nào phù hợp nhất cho thanh điều hướng chính?',
    options: ['`<div class="nav">`', '*`<nav>`', '`<menu-bar>`', '`<aside>`'], explanation: 'HTML5 cung cấp thẻ ngữ nghĩa: `<nav>` cho điều hướng, `<header>`, `<main>`, `<footer>`, `<article>`, `<aside>`.' },
  { id: 'q_web_03', courseId: 'crs_web', chapter: 1, chapterTitle: 'Chương 1. HTML', conceptId: 'cpt_web_html', topic: 'Biểu mẫu', difficulty: 'medium',
    content: 'Thuộc tính nào của `<input>` kiểm tra dữ liệu ngay trên trình duyệt mà không cần JavaScript?',
    options: ['`placeholder`', '*`required` + `type="email"`', '`autofocus`', '`name`'], explanation: 'HTML5 hỗ trợ kiểm tra sẵn: `required`, `type="email"`, `min`, `max`, `pattern`… Trình duyệt chặn gửi khi dữ liệu sai.' },
  { id: 'q_web_04', courseId: 'crs_web', chapter: 2, chapterTitle: 'Chương 2. CSS', conceptId: 'cpt_web_css', topic: 'CSS', difficulty: 'medium',
    content: 'Độ ưu tiên (specificity) nào cao nhất trong các bộ chọn sau?',
    options: ['.lop', '#id', '*style inline', 'thẻ `div`'], explanation: 'Thứ tự ưu tiên: inline style > id > class/attribute/pseudo-class > thẻ > `*`. `!important` đứng trên tất cả.' },
  { id: 'q_web_05', courseId: 'crs_web', chapter: 2, chapterTitle: 'Chương 2. CSS', conceptId: 'cpt_web_css', topic: 'CSS', difficulty: 'medium',
    content: '`display: flex` trên phần tử cha cho phép làm gì?',
    options: ['Chỉ căn giữa theo chiều dọc', '*Bố cục một chiều linh hoạt với `justify-content`, `align-items`, `gap`', 'Tạo bảng nhiều cột', 'Chỉ dùng cho ảnh'], explanation: 'Flexbox bố cục theo một trục (row/column) và căn chỉnh phần tử con dễ dàng; Grid phù hợp bố cục hai chiều.' },
  { id: 'q_web_06', courseId: 'crs_web', chapter: 2, chapterTitle: 'Chương 2. CSS', conceptId: 'cpt_web_css', topic: 'Responsive', difficulty: 'hard',
    content: 'Bộ chọn nào áp dụng kiểu khi chiều rộng màn hình nhỏ hơn hoặc bằng 768px?',
    options: ['`@media (min-width: 768px)`', '*`@media (max-width: 768px)`', '`@media (width: 768px)`', '`@screen max 768`'], explanation: '`max-width` áp dụng cho màn hình **tối đa** bằng giá trị (mobile-first thường dùng `min-width` để mở rộng dần).' },
  { id: 'q_web_07', courseId: 'crs_web', chapter: 3, chapterTitle: 'Chương 3. JavaScript', conceptId: 'cpt_web_js', topic: 'JavaScript', difficulty: 'medium',
    content: 'Toán tử `===` khác `==` ở điểm nào?',
    options: ['Không khác nhau', '*`===` so sánh cả giá trị lẫn kiểu dữ liệu, `==` tự ép kiểu', '`==` chỉ dùng cho số', '`===` luôn trả về `true`'], explanation: '`"1" == 1` là `true` (ép kiểu) còn `"1" === 1` là `false`. Nên luôn dùng `===` để tránh lỗi ngầm.' },
  { id: 'q_web_08', courseId: 'crs_web', chapter: 3, chapterTitle: 'Chương 3. JavaScript', conceptId: 'cpt_web_js', topic: 'JavaScript', difficulty: 'hard',
    content: 'Đoạn mã sau in ra gì?',
    code: 'for (var i = 0; i < 3; i++) {\n  setTimeout(() => console.log(i), 0);\n}',
    codeLanguage: 'javascript',
    options: ['0 1 2', '*3 3 3', '0 0 0', 'Lỗi'], explanation: '`var` có phạm vi hàm nên cả ba callback dùng cùng biến `i` (đã bằng 3). Dùng `let` sẽ in `0 1 2` như mong đợi.' },
  { id: 'q_web_09', courseId: 'crs_web', chapter: 3, chapterTitle: 'Chương 3. JavaScript', conceptId: 'cpt_web_js', topic: 'Bất đồng bộ', difficulty: 'medium',
    content: '`Promise.all([...])` có đặc điểm gì?',
    options: ['Chạy tuần tự từng promise', '*Chờ tất cả promise hoàn thành và trả về mảng kết quả, lỗi đầu tiên làm hỏng cả chuỗi', 'Chỉ chờ promise đầu tiên', 'Không bắt được lỗi'], explanation: '`Promise.all` chạy song song và chờ tất cả; nếu một promise reject thì kết quả chung bị reject ngay.' },
  { id: 'q_web_10', courseId: 'crs_web', chapter: 4, chapterTitle: 'Chương 4. DOM', conceptId: 'cpt_web_dom', topic: 'DOM', difficulty: 'medium',
    content: 'Sự kiện nào nổi bọt (bubbling) cho phép uỷ quyền sự kiện trên phần tử cha?',
    options: ['Chỉ `focus`', '*Các sự kiện như `click`, `change` nổi bọt từ con lên cha', 'Chỉ `load`', 'Không có sự kiện nào nổi bọt'], explanation: 'Uỷ quyền sự kiện gắn listener lên phần tử cha và dùng `event.target` để xác định phần tử con phát sinh sự kiện.' },
  { id: 'q_web_11', courseId: 'crs_web', chapter: 4, chapterTitle: 'Chương 4. DOM', conceptId: 'cpt_web_dom', topic: 'DOM', difficulty: 'hard',
    content: '`element.addEventListener("click", fn)` khác `element.onclick = fn` ở điểm nào?',
    options: ['Không khác nhau', '*`addEventListener` cho phép nhiều hàm xử lý cùng sự kiện', '`onclick` không hoạt động trên nút', '`addEventListener` chỉ dùng cho `document`'], explanation: 'Gán `onclick` sẽ ghi đè hàm trước đó; `addEventListener` cho phép gắn nhiều listener và có tuỳ chọn `capture`/`once`.' },
  { id: 'q_web_12', courseId: 'crs_web', chapter: 5, chapterTitle: 'Chương 5. React', conceptId: 'cpt_web_react', topic: 'React', difficulty: 'medium',
    content: '`useState` trong React dùng để làm gì?',
    options: ['Gọi API', '*Khai báo trạng thái cục bộ, set lại giá trị sẽ khiến component render lại', 'Tạo route', 'Định nghĩa style'], explanation: '`useState` trả về cặp `[giá trị, hàm set]`; khi hàm set được gọi, React render lại component với trạng thái mới.' },
  { id: 'q_web_13', courseId: 'crs_web', chapter: 5, chapterTitle: 'Chương 5. React', conceptId: 'cpt_web_react', topic: 'React', difficulty: 'medium',
    content: 'Thuộc tính `key` khi render danh sách có tác dụng gì?',
    options: ['Đặt màu cho phần tử', '*Giúp React nhận diện phần tử thay đổi để cập nhật hiệu quả', 'Bắt buộc cho mọi thẻ HTML', 'Tạo sự kiện click'], explanation: '`key` ổn định giúp thuật toán diff của React biết phần tử nào được thêm/xoá/di chuyển, tránh render lại sai lệch.' },
  { id: 'q_web_14', courseId: 'crs_web', chapter: 5, chapterTitle: 'Chương 5. React', conceptId: 'cpt_web_hooks', topic: 'Hooks', difficulty: 'hard',
    content: 'Mảng phụ thuộc `[]` (rỗng) trong `useEffect` nghĩa là gì?',
    options: ['*Chạy đúng một lần sau lần render đầu tiên', 'Chạy lại ở mọi lần render', 'Không bao giờ chạy', 'Chạy trước khi render'], explanation: 'Mảng rỗng nghĩa là effect không phụ thuộc giá trị nào nên chỉ chạy sau mount (và cleanup khi unmount).' },
  { id: 'q_web_15', courseId: 'crs_web', chapter: 5, chapterTitle: 'Chương 5. React', conceptId: 'cpt_web_hooks', topic: 'Hooks', difficulty: 'medium',
    content: 'Vì sao không được gọi hook bên trong câu lệnh điều kiện hoặc vòng lặp?',
    options: ['Vì React cấm cú pháp đó', '*Vì React dựa vào **thứ tự** gọi hook giữa các lần render để khớp trạng thái', 'Vì hook tốn bộ nhớ', 'Vì hook là bất đồng bộ'], explanation: 'Hook được lưu theo thứ tự gọi; nếu số lượng/thứ tự thay đổi giữa các lần render, trạng thái sẽ khớp sai.' },
  { id: 'q_web_16', courseId: 'crs_web', chapter: 5, chapterTitle: 'Chương 5. React', conceptId: 'cpt_web_hooks', topic: 'Hooks', difficulty: 'medium',
    content: '`useMemo` nên dùng khi nào?',
    options: ['Cho mọi phép tính', '*Cho phép tính tốn kém và dependency ít thay đổi', 'Để gọi API', 'Để tạo ref'], explanation: '`useMemo` ghi nhớ kết quả tính toán; lạm dụng cho phép tính rẻ sẽ làm code phức tạp mà không có lợi.' },
  { id: 'q_web_17', courseId: 'crs_web', chapter: 6, chapterTitle: 'Chương 6. REST API', conceptId: 'cpt_web_rest_api', topic: 'REST', difficulty: 'medium',
    content: 'Phương thức HTTP nào dùng để **cập nhật toàn bộ** tài nguyên?',
    options: ['`POST`', '*`PUT`', '`PATCH`', '`HEAD`'], explanation: '`PUT` thay thế toàn bộ tài nguyên (idempotent), `PATCH` cập nhật một phần, `POST` tạo mới.' },
  { id: 'q_web_18', courseId: 'crs_web', chapter: 6, chapterTitle: 'Chương 6. REST API', conceptId: 'cpt_web_rest_api', topic: 'REST', difficulty: 'hard',
    content: 'Vì sao `GET` không nên dùng để xoá dữ liệu?',
    options: ['Vì `GET` chậm hơn', '*Vì `GET` được coi là an toàn và có thể bị cache/tải trước, gây xoá ngoài ý muốn', 'Vì `GET` không gửi được tham số', 'Vì `GET` không hỗ trợ HTTPS'], explanation: 'Theo chuẩn HTTP, `GET` phải **safe** (không thay đổi trạng thái) và **idempotent**; bot/crawler có thể gọi `GET` bất cứ lúc nào.' },
  { id: 'q_web_19', courseId: 'crs_web', chapter: 7, chapterTitle: 'Chương 7. Xác thực', conceptId: 'cpt_web_auth', topic: 'Xác thực', difficulty: 'medium',
    content: 'JWT gồm ba phần nào?',
    options: ['User, Password, Token', '*Header, Payload, Signature', 'Key, Value, Hash', 'Cookie, Session, Cache'], explanation: 'JWT gồm header (thuật toán), payload (claims) và signature để xác minh tính toàn vẹn.' },
  { id: 'q_web_20', courseId: 'crs_web', chapter: 7, chapterTitle: 'Chương 7. Xác thực', conceptId: 'cpt_web_auth', topic: 'Xác thực', difficulty: 'hard',
    content: 'Vì sao nên lưu token phiên trong cookie `HttpOnly` thay vì `localStorage`?',
    options: ['Vì cookie nhanh hơn', '*Vì JavaScript đọc được `localStorage` nên dễ bị đánh cắp qua XSS; `HttpOnly` ngăn truy cập từ JS', 'Vì cookie không hết hạn', 'Vì `localStorage` giới hạn dung lượng 1KB'], explanation: '`HttpOnly` + `Secure` + `SameSite` giảm thiệt hại từ XSS và CSRF; token trong `localStorage` chỉ cần một lỗ XSS là mất.' },
  { id: 'q_web_21', courseId: 'crs_web', chapter: 8, chapterTitle: 'Chương 8. Triển khai', conceptId: 'cpt_web_deploy', topic: 'Triển khai', difficulty: 'medium',
    content: 'Biến môi trường `NEXT_PUBLIC_*` có đặc điểm gì trong Next.js?',
    options: ['Chỉ đọc được ở server', '*Được nhúng vào bundle phía client nên KHÔNG dùng để chứa bí mật', 'Không hoạt động khi build', 'Chỉ dùng trong `package.json`'], explanation: 'Tiền tố `NEXT_PUBLIC_` đưa biến ra phía trình duyệt; khoá bí mật phải để ở biến không có tiền tố và chỉ đọc trên server.' },
  { id: 'q_web_22', courseId: 'crs_web', chapter: 8, chapterTitle: 'Chương 8. Triển khai', conceptId: 'cpt_web_deploy', topic: 'Triển khai', difficulty: 'hard',
    content: 'Lợi ích chính của bộ nhớ đệm CDN cho tài nguyên tĩnh là gì?',
    options: ['Giảm dung lượng tệp', '*Giảm độ trễ nhờ phục vụ từ máy chủ gần người dùng và giảm tải máy chủ gốc', 'Tăng bảo mật mã hoá', 'Nén ảnh tự động'], explanation: 'CDN lưu bản sao tài nguyên tĩnh ở nhiều điểm gần người dùng, giảm thời gian tải và áp lực lên máy chủ gốc.' },

  /* -------------------------------- LẬP TRÌNH PYTHON -------------------------------- */
  { id: 'q_py_01', courseId: 'crs_py', chapter: 1, chapterTitle: 'Chương 1. Cú pháp', conceptId: 'cpt_py_syntax', topic: 'Cú pháp', difficulty: 'easy',
    content: 'Python xác định khối lệnh (block) bằng cách nào?',
    options: ['Dấu ngoặc nhọn `{}`', '*Thụt lề (indentation)', 'Từ khoá `begin/end`', 'Dấu chấm phẩy'], explanation: 'Python dùng thụt lề (thường 4 dấu cách) để xác định khối lệnh, không dùng ngoặc nhọn.' },
  { id: 'q_py_02', courseId: 'crs_py', chapter: 1, chapterTitle: 'Chương 1. Cú pháp', conceptId: 'cpt_py_syntax', topic: 'Cú pháp', difficulty: 'medium',
    content: 'Đoạn mã sau in ra gì?',
    code: 'print(type(3 / 2), type(3 // 2))',
    codeLanguage: 'python',
    options: ['`<class \'int\'> <class \'int\'>`', '*`<class \'float\'> <class \'int\'>`', '`<class \'float\'> <class \'float\'>`', 'Lỗi cú pháp'], explanation: '`/` luôn trả về số thực trong Python 3; `//` là chia lấy nguyên.' },
  { id: 'q_py_03', courseId: 'crs_py', chapter: 1, chapterTitle: 'Chương 1. Cú pháp', conceptId: 'cpt_py_syntax', topic: 'Cú pháp', difficulty: 'medium', type: 'fill-blank',
    content: 'Điền từ khoá tạo hàm trong Python: `______ tinh_tong(a, b):`',
    options: [], answerText: 'def', explanation: '`def` khai báo hàm; trả về giá trị bằng `return`.' },
  { id: 'q_py_04', courseId: 'crs_py', chapter: 2, chapterTitle: 'Chương 2. Cấu trúc dữ liệu', conceptId: 'cpt_py_collections', topic: 'Kiểu dữ liệu', difficulty: 'medium',
    content: 'Cấu trúc nào trong Python **không cho phép** phần tử trùng lặp?',
    options: ['`list`', '`tuple`', '*`set`', '`str`'], explanation: '`set` (tập hợp) loại bỏ trùng lặp và không giữ thứ tự; `list`/`tuple` cho phép trùng.' },
  { id: 'q_py_05', courseId: 'crs_py', chapter: 2, chapterTitle: 'Chương 2. Cấu trúc dữ liệu', conceptId: 'cpt_py_collections', topic: 'Kiểu dữ liệu', difficulty: 'hard',
    content: 'Vì sao tra cứu theo khoá trong `dict` có độ phức tạp trung bình $O(1)$?',
    options: ['Vì `dict` lưu theo thứ tự', '*Vì `dict` dùng bảng băm để tính chỉ số từ khoá', 'Vì `dict` có tối đa 100 phần tử', 'Vì `dict` dùng tìm kiếm nhị phân'], explanation: 'Python `dict` là bảng băm: băm khoá để tới ô lưu giá trị nên tra cứu trung bình $O(1)$.' },
  { id: 'q_py_06', courseId: 'crs_py', chapter: 2, chapterTitle: 'Chương 2. Cấu trúc dữ liệu', conceptId: 'cpt_py_collections', topic: 'Comprehension', difficulty: 'medium',
    content: 'Biểu thức nào tạo danh sách bình phương các số chẵn từ 0 đến 8?',
    options: ['`[x*x for x in range(9)]`', '*`[x*x for x in range(9) if x % 2 == 0]`', '`[x for x in range(9) if x*x]`', '`[x*x if x % 2]`'], explanation: 'List comprehension cho phép lọc bằng `if` ở cuối: chỉ lấy `x` chẵn rồi bình phương.' },
  { id: 'q_py_07', courseId: 'crs_py', chapter: 3, chapterTitle: 'Chương 3. Module và tệp', conceptId: 'cpt_py_module', topic: 'Module', difficulty: 'medium',
    content: 'Khối `if __name__ == "__main__":` có tác dụng gì?',
    options: ['Bắt buộc trong mọi tệp Python', '*Chỉ chạy khi tệp được thực thi trực tiếp, không chạy khi bị import', 'Khai báo hàm `main`', 'Kiểm tra cú pháp'], explanation: 'Khi import, `__name__` là tên module; khi chạy trực tiếp, `__name__` bằng `"__main__"` nên khối này chỉ chạy ở chế độ script.' },
  { id: 'q_py_08', courseId: 'crs_py', chapter: 3, chapterTitle: 'Chương 3. Module và tệp', conceptId: 'cpt_py_module', topic: 'Môi trường ảo', difficulty: 'medium',
    content: 'Môi trường ảo (virtual environment) giải quyết vấn đề gì?',
    options: ['Tăng tốc Python', '*Cô lập thư viện giữa các dự án, tránh xung đột phiên bản', 'Biên dịch Python sang C', 'Tự động viết test'], explanation: '`venv` tạo môi trường riêng với bộ thư viện độc lập cho từng dự án, ghi lại trong `requirements.txt`.' },
  { id: 'q_py_09', courseId: 'crs_py', chapter: 3, chapterTitle: 'Chương 3. Module và tệp', conceptId: 'cpt_py_module', topic: 'Tệp', difficulty: 'medium',
    content: 'Cách nào đọc tệp văn bản an toàn (tự đóng tệp) trong Python?',
    options: ['`f = open("a.txt"); print(f.read())`', '*`with open("a.txt") as f: print(f.read())`', '`print(open("a.txt"))`', '`read("a.txt")`'], explanation: 'Cú pháp `with` là trình quản lý ngữ cảnh, tự gọi `close()` kể cả khi có ngoại lệ.' },
  { id: 'q_py_10', courseId: 'crs_py', chapter: 4, chapterTitle: 'Chương 4. Hướng đối tượng', conceptId: 'cpt_py_oop', topic: 'OOP', difficulty: 'medium',
    content: 'Tham số `self` trong phương thức của lớp Python có ý nghĩa gì?',
    options: ['Từ khoá bắt buộc toàn cục', '*Tham chiếu tới đối tượng đang gọi phương thức', 'Tên lớp', 'Module hiện tại'], explanation: '`self` là tham số đầu tiên (tường minh) trỏ tới thực thể đang gọi phương thức; tên có thể đổi nhưng quy ước là `self`.' },
  { id: 'q_py_11', courseId: 'crs_py', chapter: 4, chapterTitle: 'Chương 4. Hướng đối tượng', conceptId: 'cpt_py_oop', topic: 'OOP', difficulty: 'hard',
    content: 'Decorator `@property` cho phép làm gì?',
    options: ['Tạo thuộc tính tĩnh', '*Truy cập phương thức như thuộc tính, cho phép thêm kiểm tra khi đọc/ghi', 'Đổi tên lớp', 'Tăng tốc truy cập'], explanation: '`@property` biến phương thức getter thành thuộc tính; kèm `@x.setter` để kiểm soát giá trị gán vào.' },
  { id: 'q_py_12', courseId: 'crs_py', chapter: 5, chapterTitle: 'Chương 5. NumPy', conceptId: 'cpt_py_numpy', topic: 'NumPy', difficulty: 'medium',
    content: 'Vì sao tính toán trên `numpy.ndarray` nhanh hơn `list` thuần Python?',
    options: ['Vì NumPy dùng ít bộ nhớ hơn 100 lần', '*Vì dữ liệu lưu liên tục cùng kiểu và phép toán được vector hoá bằng C', 'Vì NumPy chạy trên GPU mặc định', 'Vì NumPy dùng đa luồng tự động'], explanation: 'ndarray lưu vùng nhớ liên tục cùng kiểu dữ liệu; các phép toán được thực thi bằng vòng lặp C tối ưu (vector hoá).' },
  { id: 'q_py_13', courseId: 'crs_py', chapter: 5, chapterTitle: 'Chương 5. NumPy', conceptId: 'cpt_py_numpy', topic: 'NumPy', difficulty: 'hard',
    content: 'Ma trận `A` kích thước $(3, 4)$ nhân với ma trận `B` kích thước $(4, 5)$ cho kết quả kích thước nào?',
    options: ['$(4, 4)$', '*$(3, 5)$', '$(5, 3)$', 'Không nhân được'], explanation: 'Với $A_{m \\times n}$ và $B_{n \\times p}$, tích có kích thước $m \\times p$: $(3,4) \\times (4,5) = (3,5)$.' },
  { id: 'q_py_14', courseId: 'crs_py', chapter: 6, chapterTitle: 'Chương 6. Pandas', conceptId: 'cpt_py_pandas', topic: 'Pandas', difficulty: 'medium',
    content: '`DataFrame` trong pandas khác `Series` ở điểm nào?',
    options: ['Không khác nhau', '*`DataFrame` là bảng hai chiều nhiều cột, `Series` là một chiều một cột', '`Series` chỉ chứa số', '`DataFrame` không có chỉ mục'], explanation: '`Series` là mảng một chiều có nhãn; `DataFrame` là bảng hai chiều gồm nhiều `Series` chia sẻ chỉ mục.' },
  { id: 'q_py_15', courseId: 'crs_py', chapter: 6, chapterTitle: 'Chương 6. Pandas', conceptId: 'cpt_py_pandas', topic: 'Pandas', difficulty: 'medium',
    content: 'Hàm nào dùng để gộp nhóm và tính trung bình theo từng nhóm?',
    options: ['`df.sort_values()`', '*`df.groupby("lop")["diem"].mean()`', '`df.merge()`', '`df.head()`'], explanation: '`groupby` chia dữ liệu theo khoá rồi áp dụng hàm tổng hợp như `mean`, `sum`, `count`.' },
  { id: 'q_py_16', courseId: 'crs_py', chapter: 7, chapterTitle: 'Chương 7. Trực quan hoá', conceptId: 'cpt_py_visualization', topic: 'Biểu đồ', difficulty: 'medium',
    content: 'Loại biểu đồ nào phù hợp nhất để xem phân bố giá trị của một biến liên tục?',
    options: ['Biểu đồ tròn', '*Biểu đồ histogram', 'Biểu đồ cột nhóm', 'Biểu đồ mạng'], explanation: 'Histogram chia dữ liệu liên tục thành các khoảng (bin) để thấy hình dạng phân bố; biểu đồ tròn dùng cho tỉ lệ phần trăm.' },
  { id: 'q_py_17', courseId: 'crs_py', chapter: 8, chapterTitle: 'Chương 8. Kịch bản tự động', conceptId: 'cpt_py_scripting', topic: 'Script', difficulty: 'medium',
    content: 'Module `argparse` dùng để làm gì khi viết script dòng lệnh?',
    options: ['Đọc tệp CSV', '*Phân tích tham số dòng lệnh kèm kiểm tra kiểu và trợ giúp `-h`', 'Vẽ biểu đồ', 'Gọi API'], explanation: '`argparse` định nghĩa các tham số, tự sinh trợ giúp, kiểm tra kiểu và báo lỗi khi người dùng nhập sai.' },

  /* -------------------------------- TRÍ TUỆ NHÂN TẠO -------------------------------- */
  { id: 'q_ai_01', courseId: 'crs_ai', chapter: 1, chapterTitle: 'Chương 1. Tác tử thông minh', conceptId: 'cpt_ai_agents', topic: 'Tác tử', difficulty: 'easy',
    content: 'Tác tử (agent) thông minh được mô tả bởi cặp thành phần nào?',
    options: ['Bộ nhớ và CPU', '*Kiến trúc (architecture) và chương trình (program)', 'Dữ liệu và mô hình', 'Cảm biến và động cơ'], explanation: 'Kiến trúc là phần cứng/nền tảng tính toán, chương trình quyết định hành động dựa trên tri giác — ghép lại thành tác tử.' },
  { id: 'q_ai_02', courseId: 'crs_ai', chapter: 1, chapterTitle: 'Chương 1. Tác tử thông minh', conceptId: 'cpt_ai_agents', topic: 'Tác tử', difficulty: 'medium',
    content: 'Tác tử nào hành động dựa trên mô hình thế giới và mục tiêu, tối đa hoá giá trị kỳ vọng?',
    options: ['Tác tử phản xạ đơn giản', 'Tác tử phản xạ dựa trên mô hình', 'Tác tử dựa trên mục tiêu', '*Tác tử dựa trên tiện ích'], explanation: 'Tác tử dựa trên tiện ích (utility-based) dùng hàm tiện ích để chọn hành động tốt nhất khi có nhiều cách đạt mục tiêu.' },
  { id: 'q_ai_03', courseId: 'crs_ai', chapter: 2, chapterTitle: 'Chương 2. Tìm kiếm', conceptId: 'cpt_ai_search', topic: 'Tìm kiếm', difficulty: 'medium',
    content: 'Thuật toán tìm kiếm nào **đầy đủ và tối ưu** khi chi phí mỗi bước bằng nhau?',
    options: ['Tìm kiếm theo chiều sâu (DFS)', '*Tìm kiếm theo chiều rộng (BFS)', 'Tìm kiếm tham lam', 'Leo đồi'], explanation: 'BFS duyệt theo từng lớp nên tìm được đường đi ngắn nhất khi mọi bước có chi phí như nhau; DFS có thể đi sâu vô hạn.' },
  { id: 'q_ai_04', courseId: 'crs_ai', chapter: 2, chapterTitle: 'Chương 2. Tìm kiếm', conceptId: 'cpt_ai_search', topic: 'Tìm kiếm', difficulty: 'hard',
    content: 'Hàm heuristic $h(n)$ được gọi là **chấp nhận được** (admissible) khi nào?',
    options: ['Khi $h(n)$ luôn bằng 0', '*Khi $h(n)$ không bao giờ lớn hơn chi phí thực để tới đích', 'Khi $h(n)$ luôn lớn hơn chi phí thực', 'Khi $h(n)$ độc lập với bài toán'], explanation: 'Nếu $0 \\le h(n) \\le h^*(n)$ với mọi $n$ thì A\\* bảo đảm tìm được lời giải tối ưu.' },
  { id: 'q_ai_05', courseId: 'crs_ai', chapter: 2, chapterTitle: 'Chương 2. Tìm kiếm', conceptId: 'cpt_ai_search', topic: 'Tìm kiếm', difficulty: 'hard',
    content: 'Trong A\\*, thứ tự mở rộng nút dựa trên giá trị nào?',
    options: ['$h(n)$ nhỏ nhất', '$g(n)$ nhỏ nhất', '*$f(n) = g(n) + h(n)$ nhỏ nhất', 'Số nút con nhiều nhất'], explanation: '$g(n)$ là chi phí đã đi, $h(n)$ là ước lượng còn lại; A\\* mở rộng nút có tổng ước lượng nhỏ nhất.' },
  { id: 'q_ai_06', courseId: 'crs_ai', chapter: 3, chapterTitle: 'Chương 3. Logic', conceptId: 'cpt_ai_logic', topic: 'Logic', difficulty: 'medium',
    content: 'Trong logic mệnh đề, `P → Q` tương đương với biểu thức nào?',
    options: ['$P \\wedge Q$', '*$\\neg P \\vee Q$', '$P \\vee \\neg Q$', '$\\neg P \\wedge Q$'], explanation: 'Kéo theo $P \\rightarrow Q \\equiv \\neg P \\vee Q$; chỉ sai khi $P$ đúng mà $Q$ sai.' },
  { id: 'q_ai_07', courseId: 'crs_ai', chapter: 3, chapterTitle: 'Chương 3. Logic', conceptId: 'cpt_ai_logic', topic: 'Logic', difficulty: 'medium',
    content: 'Thuật toán hợp giải (resolution) trong logic mệnh đề dùng để làm gì?',
    options: ['Sinh mô hình', '*Kiểm tra tính không thoả mãn của tập mệnh đề (chứng minh bằng phản chứng)', 'Tối ưu hàm mục tiêu', 'Học trọng số'], explanation: 'Hợp giải thêm mệnh đề phủ định kết luận rồi tìm mệnh đề rỗng; nếu dẫn ra được mâu thuẫn thì kết luận đúng.' },
  { id: 'q_ai_08', courseId: 'crs_ai', chapter: 4, chapterTitle: 'Chương 4. Học máy', conceptId: 'cpt_ai_ml', topic: 'Học máy', difficulty: 'medium',
    content: 'Học có giám sát (supervised learning) khác học không giám sát ở điểm nào?',
    options: ['Không khác nhau', '*Học có giám sát dùng dữ liệu có nhãn, học không giám sát không có nhãn', 'Học không giám sát luôn chính xác hơn', 'Học có giám sát chỉ dùng cho ảnh'], explanation: 'Có giám sát: học ánh xạ từ đặc trưng tới nhãn (phân loại/hồi quy). Không giám sát: tìm cấu trúc ẩn như gom cụm, giảm chiều.' },
  { id: 'q_ai_09', courseId: 'crs_ai', chapter: 4, chapterTitle: 'Chương 4. Học máy', conceptId: 'cpt_ai_ml', topic: 'Học máy', difficulty: 'hard',
    content: 'Hiện tượng quá khớp (overfitting) biểu hiện như thế nào?',
    options: ['Sai số trên tập huấn luyện cao', '*Sai số trên tập huấn luyện thấp nhưng sai số trên tập kiểm thử cao', 'Mô hình huấn luyện quá nhanh', 'Mô hình có quá ít tham số'], explanation: 'Mô hình học cả nhiễu của tập huấn luyện nên tổng quát hoá kém; khắc phục bằng thêm dữ liệu, điều chuẩn (regularization) hoặc giảm độ phức tạp.' },
  { id: 'q_ai_10', courseId: 'crs_ai', chapter: 4, chapterTitle: 'Chương 4. Học máy', conceptId: 'cpt_ai_ml', topic: 'Học máy', difficulty: 'hard',
    content: 'Kỹ thuật **kiểm thử chéo k lần** (k-fold cross validation) nhằm mục đích gì?',
    options: ['Tăng tốc huấn luyện', '*Đánh giá mô hình khách quan hơn bằng cách chia dữ liệu thành k phần luân phiên làm tập kiểm thử', 'Tăng kích thước dữ liệu', 'Giảm số tham số'], explanation: 'Chia dữ liệu thành $k$ phần, huấn luyện $k$ lần với mỗi phần làm kiểm thử rồi lấy trung bình ⇒ đánh giá ổn định, giảm phụ thuộc cách chia.' },
  { id: 'q_ai_11', courseId: 'crs_ai', chapter: 5, chapterTitle: 'Chương 5. Mạng nơ-ron', conceptId: 'cpt_ai_neural', topic: 'Mạng nơ-ron', difficulty: 'medium',
    content: 'Hàm kích hoạt nào được dùng phổ biến ở tầng ẩn nhờ tránh triệt tiêu đạo hàm?',
    options: ['Sigmoid', '*ReLU', 'Bước nhảy (step)', 'Nhận dạng (identity)'], explanation: 'ReLU ($\\max(0, x)$) có đạo hàm bằng 1 khi $x > 0$ nên gradient lan truyền tốt; sigmoid dễ bão hoà gây vanishing gradient.' },
  { id: 'q_ai_12', courseId: 'crs_ai', chapter: 5, chapterTitle: 'Chương 5. Mạng nơ-ron', conceptId: 'cpt_ai_neural', topic: 'Mạng nơ-ron', difficulty: 'hard',
    content: 'Lan truyền ngược (backpropagation) dùng quy tắc toán học nào để tính gradient?',
    options: ['Quy tắc Cramer', '*Quy tắc chuỗi (chain rule)', 'Quy tắc hình thang', 'Biến đổi Laplace'], explanation: 'Backprop áp dụng quy tắc chuỗi để tính đạo hàm của hàm mất mát theo từng trọng số, rồi cập nhật bằng gradient descent.' },
  { id: 'q_ai_13', courseId: 'crs_ai', chapter: 5, chapterTitle: 'Chương 5. Mạng nơ-ron', conceptId: 'cpt_ai_neural', topic: 'Mạng nơ-ron', difficulty: 'medium',
    content: 'Tầng nào trong mạng nơ-ron tích chập (CNN) giúp giảm kích thước đặc trưng?',
    options: ['Tầng tích chập (convolution)', '*Tầng gộp (pooling)', 'Tầng chuẩn hoá', 'Tầng nhúng (embedding)'], explanation: 'Pooling (max/average) lấy giá trị đại diện trên vùng nhỏ, giảm kích thước và giúp mô hình bất biến với dịch chuyển nhỏ.' },
  { id: 'q_ai_14', courseId: 'crs_ai', chapter: 6, chapterTitle: 'Chương 6. Đánh giá mô hình', conceptId: 'cpt_ai_eval', topic: 'Đánh giá', difficulty: 'medium',
    content: 'Với bài toán mất cân bằng lớp, chỉ số nào thường hữu ích hơn độ chính xác (accuracy)?',
    options: ['Accuracy', 'MSE', '*F1-score (hoặc precision/recall)', 'R-squared'], explanation: 'Accuracy dễ gây ảo giác khi lớp thiểu số ít; F1 cân bằng precision và recall nên phản ánh đúng hơn.' },
  { id: 'q_ai_15', courseId: 'crs_ai', chapter: 6, chapterTitle: 'Chương 6. Đánh giá mô hình', conceptId: 'cpt_ai_eval', topic: 'Đánh giá', difficulty: 'hard',
    content: 'Precision và Recall được tính như thế nào?',
    options: ['$TP/(TP+FN)$ và $TP/(TP+FP)$', '*$TP/(TP+FP)$ và $TP/(TP+FN)$', '$TN/(TN+FP)$ và $TP/(TP+FN)$', '$TP/(TP+TN)$ và $FP/(FP+FN)$'], explanation: 'Precision = trong số dự đoán dương có bao nhiêu dương thật; Recall = trong số dương thật bắt được bao nhiêu.' },
  { id: 'q_ai_16', courseId: 'crs_ai', chapter: 7, chapterTitle: 'Chương 7. Xử lý ngôn ngữ tự nhiên', conceptId: 'cpt_ai_nlp', topic: 'NLP', difficulty: 'medium',
    content: 'Khái niệm embedding trong NLP dùng để làm gì?',
    options: ['Nén văn bản thành số nguyên', '*Biểu diễn từ/câu thành vector nhiều chiều sao cho từ gần nghĩa ở gần nhau', 'Dịch tự động trực tiếp', 'Đếm số từ'], explanation: 'Embedding ánh xạ từ vào không gian vector; khoảng cách/góc giữa vector phản ánh quan hệ ngữ nghĩa (ví dụ "mèo" gần "mèo con").' },
  { id: 'q_ai_17', courseId: 'crs_ai', chapter: 7, chapterTitle: 'Chương 7. Xử lý ngôn ngữ tự nhiên', conceptId: 'cpt_ai_nlp', topic: 'NLP', difficulty: 'hard',
    content: 'Cơ chế tự chú ý (self-attention) trong Transformer có ưu điểm gì so với RNN?',
    options: ['Dùng ít tham số hơn', '*Xử lý song song toàn bộ chuỗi và bắt được phụ thuộc xa mà không suy giảm dần', 'Không cần dữ liệu huấn luyện', 'Chỉ dùng cho chuỗi ngắn'], explanation: 'Self-attention tính quan hệ giữa mọi cặp vị trí trong một bước nên song song hoá tốt và giữ được phụ thuộc xa — hạn chế của RNN khi chuỗi dài.' },
];

/* ================================ BỘ SINH DỮ LIỆU ================================ */

function chapterIdOf(courseId: ID, chapter: number): ID {
  return `ch_${courseId.replace('crs_', '')}_${chapter}`;
}

function parseOption(raw: string, questionId: ID, position: number): QuizOption {
  // Hậu tố `*` ở đầu hoặc cuối nhãn đánh dấu đáp án đúng
  const isCorrect = raw.startsWith('*') || raw.endsWith('*');
  return {
    id: `${questionId}_o${position + 1}`,
    label: raw.replace(/^\*+/, '').replace(/\*+$/, '').trim(),
    isCorrect,
  };
}

function suggestedSecondsFor(difficulty: DifficultyLevel): number {
  if (difficulty === 'hard') return 90;
  if (difficulty === 'medium') return 60;
  return 45;
}

function toQuestion(seed: QuestionSeed, index: number): QuizQuestion {
  const options = seed.options.map((raw, position) => parseOption(raw, seed.id, position));
  const correctCount = options.filter((option) => option.isCorrect).length;
  const type: QuizQuestion['type'] = seed.answerText
    ? 'fill-blank'
    : seed.type ?? (correctCount > 1 ? 'multiple-choice' : 'single-choice');

  return {
    id: seed.id,
    quizId: `bank_${seed.courseId}`,
    index: index + 1,
    type,
    content: seed.content,
    codeSnippet: seed.code,
    codeLanguage: seed.codeLanguage,
    options: seed.answerText ? [] : options,
    correctAnswerText: seed.answerText,
    explanation: seed.explanation,
    difficulty: seed.difficulty,
    topic: seed.topic,
    chapterId: chapterIdOf(seed.courseId, seed.chapter),
    chapterTitle: seed.chapterTitle,
    conceptId: seed.conceptId,
    points: seed.points ?? 1,
    suggestedSeconds: suggestedSecondsFor(seed.difficulty),
    createdBy: 'teacher',
    approved: true,
  };
}

export const mockQuestions: QuizQuestion[] = questionSeeds.map(toQuestion);

/** Câu hỏi theo từng môn (dùng khi sinh đề thi thử) */
export const mockQuestionsByCourse: Record<ID, QuizQuestion[]> = (Object.keys(COURSE_LABEL) as ID[]).reduce(
  (accumulator, courseId) => {
    accumulator[courseId] = mockQuestions.filter((question) => question.quizId === `bank_${courseId}`);
    return accumulator;
  },
  {} as Record<ID, QuizQuestion[]>,
);

function difficultyBreakdownOf(questions: QuizQuestion[]): Record<DifficultyLevel, number> {
  return {
    easy: questions.filter((question) => question.difficulty === 'easy').length,
    medium: questions.filter((question) => question.difficulty === 'medium').length,
    hard: questions.filter((question) => question.difficulty === 'hard').length,
  };
}

function dominantDifficulty(breakdown: Record<DifficultyLevel, number>): DifficultyLevel {
  return (Object.entries(breakdown) as Array<[DifficultyLevel, number]>).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'medium';
}

const BANK_TAGS: Record<ID, string[]> = {
  crs_c: ['C', 'Con trỏ', 'Mảng'],
  crs_dsa: ['Giải thuật', 'Cấu trúc dữ liệu', 'Độ phức tạp'],
  crs_db: ['SQL', 'Chuẩn hoá', 'Giao dịch'],
  crs_net: ['TCP/IP', 'Định tuyến', 'An ninh'],
  crs_os: ['Tiến trình', 'Đồng bộ', 'Bộ nhớ ảo'],
  crs_java: ['OOP', 'Collections', 'Đa luồng'],
  crs_web: ['JavaScript', 'React', 'REST'],
  crs_py: ['Python', 'NumPy', 'Pandas'],
  crs_ai: ['Học máy', 'Mạng nơ-ron', 'NLP'],
};

/** Ngân hàng câu hỏi của mốc 4 — mỗi môn một ngân hàng chính */
export const mockQuestionBanks: QuestionBank[] = (Object.keys(COURSE_LABEL) as ID[]).map((courseId) => {
  const questions = mockQuestionsByCourse[courseId] ?? [];
  const breakdown = difficultyBreakdownOf(questions);
  const conceptIds = [...new Set(questions.map((question) => question.conceptId).filter((id): id is ID => Boolean(id)))];
  return {
    id: `bank_${courseId}`,
    courseId,
    courseName: COURSE_LABEL[courseId] ?? 'Môn học',
    courseShortName: COURSE_SHORT[courseId] ?? 'Môn',
    chapterId: undefined,
    chapterTitle: undefined,
    title: `Ngân hàng câu hỏi ${COURSE_SHORT[courseId] ?? ''}`.trim(),
    description: `${questions.length} câu hỏi đã có giải thích sẵn, phủ ${conceptIds.length} khái niệm.`,
    conceptIds,
    difficulty: dominantDifficulty(breakdown),
    questionCount: questions.length,
    difficultyBreakdown: breakdown,
    tags: BANK_TAGS[courseId] ?? [],
    isOfficial: true,
    approved: true,
    createdBy: 'system',
    attemptsByUser: 0,
    accuracyPercent: 0,
  } satisfies QuestionBank;
});

export function findMockQuestionBank(id: ID): QuestionBank | undefined {
  return mockQuestionBanks.find((bank) => bank.id === id);
}

export function questionsOfBank(bankId: ID): QuizQuestion[] {
  const bank = findMockQuestionBank(bankId);
  if (!bank) return [];
  return (mockQuestionsByCourse[bank.courseId] ?? []).filter((question) => question.quizId === bankId);
}

export function findMockQuestion(id: ID): QuizQuestion | undefined {
  return mockQuestions.find((question) => question.id === id);
}

/** Đề thi thử của mỗi môn — thứ tự câu hỏi sinh tất định theo hạt giống cố định */
export interface MockExam extends QuizDetail {
  /** Cấu hình đã dùng để sinh đề, giữ nguyên để tái lập lượt làm */
  config: ExamConfig;
}

export const mockCourseExams: MockExam[] = (Object.keys(COURSE_LABEL) as ID[]).map((courseId) => {
  const questions = mockQuestionsByCourse[courseId] ?? [];
  const seed = createSeed(`exam_${courseId}`);
  const config: ExamConfig = {
    mode: 'exam',
    courseId,
    questionCount: Math.min(QUIZ.defaultQuestionCount, questions.length),
    difficulty: 'mixed',
    durationMinutes: 15,
    shuffleQuestions: true,
    shuffleOptions: true,
    showAnswerImmediately: false,
    passPercent: QUIZ.passPercent,
    seed,
  };
  const selected = buildQuestionSet(questions, config);
  return {
    id: `exam_${courseId}`,
    title: `Đề thi thử ${COURSE_SHORT[courseId] ?? ''}`.trim(),
    description: `Đề thi thử ${selected.length} câu, ${config.durationMinutes} phút, có đồng hồ và cờ đánh dấu câu cần xem lại.`,
    courseId,
    courseName: COURSE_LABEL[courseId] ?? 'Môn học',
    courseShortName: COURSE_SHORT[courseId] ?? 'Môn',
    difficulty: 'medium',
    questionCount: selected.length,
    durationMinutes: config.durationMinutes,
    mode: 'exam',
    isOfficial: true,
    isPublic: true,
    createdBy: 'teacher',
    approved: true,
    tags: BANK_TAGS[courseId] ?? [],
    attempts: 0,
    averageScore: 0,
    createdAt: vnDayStartIso('2026-01-05'),
    questions: selected,
    config,
  };
});

export function findMockExam(id: ID): MockExam | undefined {
  return mockCourseExams.find((exam) => exam.id === id);
}

/** Bài kiểm tra đầu vào: mỗi môn một bài, phủ toàn bộ chủ đề của ngân hàng */
export const mockPlacementTests: PlacementTest[] = (Object.keys(COURSE_LABEL) as ID[]).map((courseId) => {
  const questions = mockQuestionsByCourse[courseId] ?? [];
  const topics = [...new Set(questions.map((question) => question.topic))];
  return {
    id: `plt_${courseId}`,
    courseId,
    courseName: COURSE_LABEL[courseId] ?? 'Môn học',
    title: `Kiểm tra đầu vào ${COURSE_SHORT[courseId] ?? ''}`.trim(),
    description: `Bài kiểm tra thích ứng ${topics.length} chủ đề, câu hỏi khó dần khi bạn trả lời đúng.`,
    questionCount: Math.min(PLACEMENT.maxQuestions, questions.length),
    durationMinutes: 20,
    topics,
    status: 'not-started',
    suggestedStartLevel: 'intermediate',
  } satisfies PlacementTest;
});

export function findMockPlacementTest(id: ID): PlacementTest | undefined {
  return mockPlacementTests.find((test) => test.id === id);
}

export function placementTestForCourse(courseId: ID): PlacementTest | undefined {
  return mockPlacementTests.find((test) => test.courseId === courseId);
}

export function placementQuestionsOf(testId: ID): QuizQuestion[] {
  const test = findMockPlacementTest(testId);
  if (!test) return [];
  return mockQuestionsByCourse[test.courseId] ?? [];
}
