import type { CodeProblemSeed } from './code';

/**
 * Bài luyện **SQL** (mốc 5, mục 2) — chạy THẬT bằng sql.js (WASM, không cần mạng).
 *
 * Mỗi bài có một bộ dữ liệu mẫu (`sqlSetup`); các test ẩn dùng **bộ dữ liệu thứ hai**
 * để kiểm tra truy vấn không bị "hard-code" theo kết quả nhìn thấy.
 *
 * Toàn bộ `expectedOutput` dưới đây được sinh & kiểm chứng bằng chính sql.js.
 */

/** Bộ dữ liệu mẫu A */
const SETUP_A = `CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, class_code TEXT);
CREATE TABLE scores (student_id INTEGER, subject TEXT, score REAL);
INSERT INTO students (id, name, class_code) VALUES
  (1, 'An', 'DH12-CNTT'),
  (2, 'Binh', 'DH12-CNTT'),
  (3, 'Cuong', 'DH13-CNTT'),
  (4, 'Dung', 'DH13-CNTT'),
  (5, 'Em', 'DH12-CNTT');
INSERT INTO scores (student_id, subject, score) VALUES
  (1, 'Toan', 8.5), (1, 'Ly', 7.0),
  (2, 'Toan', 6.0), (2, 'Ly', 9.0),
  (3, 'Toan', 9.5),
  (4, 'Toan', 5.5), (4, 'Ly', 6.5),
  (5, 'Toan', 8.0), (5, 'Ly', 8.0);`;

/** Bộ dữ liệu mẫu B — dùng cho test ẩn */
const SETUP_B = `CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, class_code TEXT);
CREATE TABLE scores (student_id INTEGER, subject TEXT, score REAL);
INSERT INTO students (id, name, class_code) VALUES
  (1, 'Phuc', 'DH14-CNTT'),
  (2, 'Quyen', 'DH14-CNTT'),
  (3, 'Son', 'DH15-CNTT');
INSERT INTO scores (student_id, subject, score) VALUES
  (1, 'Toan', 9.0), (1, 'Ly', 8.0),
  (2, 'Toan', 4.0),
  (3, 'Toan', 7.0), (3, 'Ly', 7.0);`;

export const sqlSeeds: CodeProblemSeed[] = [
  {
    id: 'cp_sql_01',
    slug: 'sql-loc-sinh-vien-theo-lop',
    title: 'Lọc sinh viên theo lớp',
    courseId: 'crs_db',
    chapter: 3,
    chapterTitle: 'Chương 3. Ngôn ngữ SQL',
    conceptId: 'cpt_db_sql_basic',
    topic: 'SQL cơ bản',
    difficulty: 'easy',
    judgeKind: 'sql',
    languages: ['sql'],
    sqlSetup: SETUP_A,
    statement: `Cho bảng \`students(id, name, class_code)\`. Hãy viết truy vấn liệt kê **id, name, class_code** của các sinh viên thuộc lớp \`DH13-CNTT\`, sắp xếp theo \`id\` tăng dần.

Kết quả in ra mỗi hàng một dòng, các cột ngăn bởi dấu \`|\`.`,
    inputFormat: 'Không có input (dữ liệu đã có trong cơ sở dữ liệu).',
    outputFormat: 'Các hàng kết quả, mỗi cột ngăn bởi dấu |.',
    constraints: 'Chỉ dùng câu lệnh SELECT.',
    examples: [
      {
        input: '(dữ liệu mẫu A)',
        output: '3 | Cuong | DH13-CNTT\\n4 | Dung | DH13-CNTT',
        explanation: 'Hai sinh viên thuộc lớp DH13-CNTT là Cuong và Dung.',
      },
    ],
    hints: [
      'Dùng `WHERE` để lọc theo cột `class_code`.',
      'Chuỗi so sánh trong SQL đặt trong dấu nháy đơn: `class_code = \'DH13-CNTT\'`.',
      'Cần thêm `ORDER BY id` để sắp xếp kết quả theo id tăng dần.',
    ],
    solutionApproach: 'SELECT các cột cần thiết, WHERE theo class_code và ORDER BY id.',
    starter: {
      sql: `-- Viết truy vấn của bạn ở đây\nSELECT * FROM students;`,
    },
    solution: {
      sql: "SELECT id, name, class_code FROM students WHERE class_code = 'DH13-CNTT' ORDER BY id;",
    },
    tests: [
      { input: '', output: '3 | Cuong | DH13-CNTT\n4 | Dung | DH13-CNTT' },
      { input: '', output: '', hidden: true, sqlSetup: SETUP_B, explanation: 'Bộ dữ liệu B không có lớp DH13-CNTT nên kết quả rỗng.' },
    ],
    tags: ['SQL', 'SELECT', 'WHERE'],
    estimatedMinutes: 10,
    minSubmissionsForSolution: 2,
  },
  {
    id: 'cp_sql_02',
    slug: 'sql-top-diem-mon-toan',
    title: 'Ba điểm Toán cao nhất',
    courseId: 'crs_db',
    chapter: 3,
    chapterTitle: 'Chương 3. Ngôn ngữ SQL',
    conceptId: 'cpt_db_join',
    topic: 'JOIN',
    difficulty: 'medium',
    judgeKind: 'sql',
    languages: ['sql'],
    sqlSetup: SETUP_A,
    statement: `Cho hai bảng \`students(id, name, class_code)\` và \`scores(student_id, subject, score)\`. Hãy liệt kê **tên sinh viên và điểm môn "Toan"**, sắp xếp giảm dần theo điểm và **chỉ lấy 3 hàng đầu**.

Cần **nối hai bảng** để lấy được tên sinh viên từ bảng điểm.`,
    inputFormat: 'Không có input.',
    outputFormat: 'Mỗi hàng gồm tên và điểm, ngăn bởi dấu |.',
    constraints: 'Chỉ dùng câu lệnh SELECT.',
    examples: [
      {
        input: '(dữ liệu mẫu A)',
        output: 'Cuong | 9.5\\nAn | 8.5\\nEm | 8',
        explanation: 'Điểm Toán: Cuong 9.5, An 8.5, Em 8.0 — đúng thứ tự giảm dần.',
      },
    ],
    hints: [
      'Nối bảng `scores` với `students` qua điều kiện `s.id = sc.student_id`.',
      'Lọc môn học bằng `WHERE sc.subject = \'Toan\'`.',
      'Sắp xếp `ORDER BY sc.score DESC` rồi giới hạn `LIMIT 3`.',
    ],
    solutionApproach: 'JOIN hai bảng, lọc môn Toan, ORDER BY score DESC và LIMIT 3.',
    starter: {
      sql: `-- Viết truy vấn của bạn ở đây\nSELECT name, score FROM scores;`,
    },
    solution: {
      sql: "SELECT s.name, sc.score FROM scores sc JOIN students s ON s.id = sc.student_id WHERE sc.subject = 'Toan' ORDER BY sc.score DESC LIMIT 3;",
    },
    tests: [
      { input: '', output: 'Cuong | 9.5\nAn | 8.5\nEm | 8' },
      { input: '', output: 'Phuc | 9\nSon | 7\nQuyen | 4', hidden: true, sqlSetup: SETUP_B },
    ],
    tags: ['SQL', 'JOIN', 'ORDER BY', 'LIMIT'],
    estimatedMinutes: 15,
  },
  {
    id: 'cp_sql_03',
    slug: 'sql-dem-sinh-vien-theo-lop',
    title: 'Đếm số sinh viên theo lớp',
    courseId: 'crs_db',
    chapter: 3,
    chapterTitle: 'Chương 3. Ngôn ngữ SQL',
    conceptId: 'cpt_db_sql_basic',
    topic: 'GROUP BY',
    difficulty: 'medium',
    judgeKind: 'sql',
    languages: ['sql'],
    sqlSetup: SETUP_A,
    statement: `Hãy đếm số sinh viên của **mỗi lớp**, kết quả gồm mã lớp và số lượng, sắp xếp theo mã lớp tăng dần.`,
    inputFormat: 'Không có input.',
    outputFormat: 'Mỗi hàng gồm mã lớp và số lượng, ngăn bởi dấu |.',
    constraints: 'Chỉ dùng câu lệnh SELECT.',
    examples: [
      { input: '(dữ liệu mẫu A)', output: 'DH12-CNTT | 3\\nDH13-CNTT | 2' },
    ],
    hints: [
      'Gom nhóm theo cột lớp bằng `GROUP BY class_code`.',
      'Đếm số hàng trong mỗi nhóm bằng hàm `COUNT(*)`.',
      'Sắp xếp kết quả bằng `ORDER BY class_code`.',
    ],
    solutionApproach: 'SELECT class_code, COUNT(*) ... GROUP BY class_code ORDER BY class_code.',
    starter: {
      sql: `-- Viết truy vấn của bạn ở đây\nSELECT COUNT(*) FROM students;`,
    },
    solution: { sql: 'SELECT class_code, COUNT(*) FROM students GROUP BY class_code ORDER BY class_code;' },
    tests: [
      { input: '', output: 'DH12-CNTT | 3\nDH13-CNTT | 2', ignoreOrder: true },
      { input: '', output: 'DH14-CNTT | 2\nDH15-CNTT | 1', hidden: true, sqlSetup: SETUP_B, ignoreOrder: true },
    ],
    tags: ['SQL', 'GROUP BY', 'COUNT'],
    estimatedMinutes: 12,
  },
  {
    id: 'cp_sql_04',
    slug: 'sql-tong-diem-theo-mon',
    title: 'Tổng điểm theo từng môn',
    courseId: 'crs_db',
    chapter: 3,
    chapterTitle: 'Chương 3. Ngôn ngữ SQL',
    conceptId: 'cpt_db_sql_basic',
    topic: 'Hàm gộp',
    difficulty: 'medium',
    judgeKind: 'sql',
    languages: ['sql'],
    sqlSetup: SETUP_A,
    statement: `Tính **tổng điểm** của từng môn học, kết quả gồm tên môn và tổng điểm, sắp xếp theo tên môn tăng dần.`,
    inputFormat: 'Không có input.',
    outputFormat: 'Mỗi hàng gồm tên môn và tổng điểm, ngăn bởi dấu |.',
    constraints: 'Chỉ dùng câu lệnh SELECT.',
    examples: [
      {
        input: '(dữ liệu mẫu A)',
        output: 'Ly | 30.5\\nToan | 37.5',
        explanation: 'Tổng điểm Ly = 30.5, Toán = 37.5.',
      },
    ],
    hints: [
      'Gom nhóm theo môn bằng `GROUP BY subject`.',
      'Dùng hàm gộp `SUM(score)` để tính tổng điểm.',
      'Đừng quên `ORDER BY subject`, nếu không thứ tự hàng có thể khác nhau.',
    ],
    solutionApproach: 'GROUP BY subject với SUM(score), ORDER BY subject.',
    starter: {
      sql: `-- Viết truy vấn của bạn ở đây\nSELECT subject, score FROM scores;`,
    },
    solution: { sql: 'SELECT subject, SUM(score) FROM scores GROUP BY subject ORDER BY subject;' },
    tests: [
      { input: '', output: 'Ly | 30.5\nToan | 37.5' },
      { input: '', output: 'Ly | 15\nToan | 20', hidden: true, sqlSetup: SETUP_B },
    ],
    tags: ['SQL', 'GROUP BY', 'SUM'],
    estimatedMinutes: 12,
  },
  {
    id: 'cp_sql_05',
    slug: 'sql-truy-van-con-diem-cao',
    title: 'Sinh viên có điểm Toán trên trung bình',
    courseId: 'crs_db',
    chapter: 3,
    chapterTitle: 'Chương 3. Ngôn ngữ SQL',
    conceptId: 'cpt_db_sql_advanced',
    topic: 'Truy vấn con',
    difficulty: 'hard',
    judgeKind: 'sql',
    languages: ['sql'],
    sqlSetup: SETUP_A,
    statement: `Liệt kê **id** các sinh viên có điểm môn "Toan" **lớn hơn điểm trung bình** của môn "Toan", sắp xếp theo id tăng dần.

Gợi ý: điểm trung bình phải tính bằng một **truy vấn con**.`,
    inputFormat: 'Không có input.',
    outputFormat: 'Mỗi hàng là id của một sinh viên.',
    constraints: 'Chỉ dùng câu lệnh SELECT.',
    examples: [
      {
        input: '(dữ liệu mẫu A)',
        output: '1\\n3\\n5',
        explanation: 'Điểm trung bình Toán là 7.5 nên chỉ các điểm 8.5, 9.5 và 8.0 thoả mãn.',
      },
    ],
    hints: [
      'Điểm trung bình môn Toán tính bằng `SELECT AVG(score) FROM scores WHERE subject = \'Toan\'`.',
      'Đặt truy vấn đó vào mệnh đề `WHERE ... > ( ... )`.',
      'Vẫn cần JOIN để nối `students` với `scores` và lọc đúng môn.',
    ],
    solutionApproach: 'JOIN + WHERE với truy vấn con AVG(score) của môn Toan.',
    starter: {
      sql: `-- Viết truy vấn của bạn ở đây\nSELECT id FROM students;`,
    },
    solution: {
      sql: "SELECT s.id FROM students s JOIN scores sc ON sc.student_id = s.id WHERE sc.subject = 'Toan' AND sc.score > (SELECT AVG(score) FROM scores WHERE subject = 'Toan') ORDER BY s.id;",
    },
    tests: [
      { input: '', output: '1\n3\n5' },
      { input: '', output: '1\n3', hidden: true, sqlSetup: SETUP_B },
    ],
    tags: ['SQL', 'truy vấn con', 'AVG'],
    estimatedMinutes: 20,
  },
  {
    id: 'cp_sql_06',
    slug: 'sql-hoc-luc-cao',
    title: 'Sinh viên có điểm trung bình từ 8 trở lên',
    courseId: 'crs_db',
    chapter: 3,
    chapterTitle: 'Chương 3. Ngôn ngữ SQL',
    conceptId: 'cpt_db_join',
    topic: 'HAVING',
    difficulty: 'hard',
    judgeKind: 'sql',
    languages: ['sql'],
    sqlSetup: SETUP_A,
    statement: `Liệt kê **tên** và **điểm trung bình** của những sinh viên có điểm trung bình **từ 8 trở lên**, sắp xếp theo tên tăng dần.

Lưu ý: điều kiện trên kết quả gộp phải dùng \`HAVING\`, không dùng \`WHERE\`.`,
    inputFormat: 'Không có input.',
    outputFormat: 'Mỗi hàng gồm tên và điểm trung bình, ngăn bởi dấu |.',
    constraints: 'Chỉ dùng câu lệnh SELECT.',
    examples: [
      {
        input: '(dữ liệu mẫu A)',
        output: 'Cuong | 9.5\\nEm | 8',
        explanation: 'Cuong 9.5 và Em 8.0 là hai sinh viên đạt từ 8 điểm trở lên.',
      },
    ],
    hints: [
      'Gom nhóm theo từng sinh viên bằng `GROUP BY s.id`.',
      'Điểm trung bình tính bằng `AVG(sc.score)`.',
      'Điều kiện `AVG(sc.score) >= 8` phải đặt trong `HAVING` vì liên quan tới kết quả gộp.',
    ],
    solutionApproach: 'JOIN, GROUP BY sinh viên, HAVING AVG(score) >= 8, ORDER BY name.',
    starter: {
      sql: `-- Viết truy vấn của bạn ở đây\nSELECT name, score FROM students JOIN scores ON 1 = 1;`,
    },
    solution: {
      sql: 'SELECT s.name, AVG(sc.score) FROM students s JOIN scores sc ON sc.student_id = s.id GROUP BY s.id HAVING AVG(sc.score) >= 8 ORDER BY s.name;',
    },
    tests: [
      { input: '', output: 'Cuong | 9.5\nEm | 8' },
      { input: '', output: 'Phuc | 8.5', hidden: true, sqlSetup: SETUP_B },
    ],
    tags: ['SQL', 'HAVING', 'AVG'],
    estimatedMinutes: 20,
  },
];
