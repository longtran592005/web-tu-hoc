import type { CodeProblemSeed } from './code';

/**
 * Bài luyện code nhóm **OOP Java** (mô phỏng) và **JavaScript** (chạy THẬT trong
 * Web Worker) — mốc 5, mục 2.
 */

const JAVA_NOTE = '// Viết code của bạn ở đây';
const JS_NOTE = '  // Viết code của bạn ở đây';

export const oopWebSeeds: CodeProblemSeed[] = [
  /* ============================ LẬP TRÌNH HƯỚNG ĐỐI TƯỢNG ============================ */
  {
    id: 'cp_java_01',
    slug: 'java-lop-sinh-vien',
    title: 'Xây dựng lớp SinhVien',
    courseId: 'crs_java',
    chapter: 1,
    chapterTitle: 'Chương 1. Lớp và đối tượng',
    conceptId: 'cpt_java_class',
    topic: 'Lớp và đối tượng',
    difficulty: 'easy',
    judgeKind: 'simulated',
    languages: ['java'],
    statement: `Xây dựng lớp \`SinhVien\` gồm các thuộc tính **maSV**, **hoTen**, **diemTrungBinh**; có hàm dựng, các phương thức getter và phương thức \`xepLoai()\` trả về "Giỏi" nếu điểm từ 8.0 trở lên, ngược lại "Khá".

Phương thức \`main\` đã cho sẵn để in kết quả.`,
    inputFormat: 'Dòng 1: mã sinh viên. Dòng 2: họ tên. Dòng 3: điểm trung bình.',
    outputFormat: 'Dòng 1: họ tên. Dòng 2: xếp loại.',
    constraints: '0 ≤ điểm ≤ 10.',
    examples: [
      { input: '2300273\\nTran Van Long\\n8.5', output: 'Tran Van Long\\nGiỏi' },
      { input: '2300001\\nNguyen Van A\\n7.2', output: 'Nguyen Van A\\nKhá' },
    ],
    hints: [
      'Khai báo ba thuộc tính với từ khoá `private`, sau đó viết hàm dựng nhận đủ ba tham số.',
      'Getter là phương thức `public` trả về giá trị thuộc tính tương ứng.',
      'Trong `xepLoai`, dùng `if (diemTrungBinh >= 8.0) return "Giỏi"; return "Khá";`.',
    ],
    solutionApproach: 'Đóng gói ba thuộc tính, hàm dựng gán giá trị, getter truy cập, xepLoai so sánh ngưỡng 8.0.',
    starter: {
      java: `import java.util.Scanner;\n\npublic class Main {\n${JAVA_NOTE}\n    static class SinhVien {\n        private String maSV;\n        private String hoTen;\n        private double diemTrungBinh;\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String ma = sc.nextLine();\n        String ten = sc.nextLine();\n        double diem = Double.parseDouble(sc.nextLine());\n        SinhVien sv = new SinhVien(ma, ten, diem);\n        System.out.println(sv.getHoTen());\n        System.out.println(sv.xepLoai());\n    }\n}`,
    },
    solution: {
      java: `static class SinhVien {\n    private String maSV;\n    private String hoTen;\n    private double diemTrungBinh;\n\n    SinhVien(String maSV, String hoTen, double diemTrungBinh) {\n        this.maSV = maSV;\n        this.hoTen = hoTen;\n        this.diemTrungBinh = diemTrungBinh;\n    }\n\n    public String getHoTen() { return hoTen; }\n\n    public String xepLoai() {\n        if (diemTrungBinh >= 8.0) return "Giỏi";\n        return "Khá";\n    }\n}`,
    },
    simulationRules: {
      requiredKeywords: ['SinhVien', 'getHoTen', 'xepLoai', 'return'],
    },
    tests: [
      { input: '2300273\\nTran Van Long\\n8.5', output: 'Tran Van Long\\nGiỏi' },
      { input: '2300001\\nNguyen Van A\\n7.2', output: 'Nguyen Van A\\nKhá' },
      { input: '2300002\\nLe Thi B\\n8.0', output: 'Le Thi B\\nGiỏi', hidden: true },
    ],
    tags: ['OOP', 'lớp', 'đóng gói'],
    estimatedMinutes: 20,
  },
  {
    id: 'cp_java_02',
    slug: 'java-ke-thua-hinh-hoc',
    title: 'Kế thừa lớp HinhHoc',
    courseId: 'crs_java',
    chapter: 2,
    chapterTitle: 'Chương 2. Kế thừa',
    conceptId: 'cpt_java_inheritance',
    topic: 'Kế thừa',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: ['java'],
    statement: `Cho lớp cha \`HinhHoc\` có phương thức \`tinhDienTich()\`. Hãy viết lớp \`HinhTron\` **kế thừa** \`HinhHoc\`, có bán kính và ghi đè \`tinhDienTich()\` theo công thức π × r².

Dùng \`Math.PI\` và làm tròn 2 chữ số thập phân bằng \`Math.round(x * 100) / 100.0\`.`,
    inputFormat: 'Một số thực là bán kính.',
    outputFormat: 'Diện tích hình tròn, làm tròn 2 chữ số thập phân.',
    constraints: '0 < r ≤ 1000.',
    examples: [
      { input: '2', output: '12.57' },
      { input: '1', output: '3.14' },
    ],
    hints: [
      'Dùng từ khoá `extends HinhHoc` khi khai báo lớp HinhTron.',
      'Ghi đè phương thức bằng `@Override` với cùng chữ ký.',
      'Trả về `Math.round(Math.PI * r * r * 100) / 100.0`.',
    ],
    solutionApproach: 'HinhTron extends HinhHoc, ghi đè tinhDienTich với công thức π r² và làm tròn.',
    starter: {
      java: `import java.util.Scanner;\n\npublic class Main {\n${JAVA_NOTE}\n    static class HinhHoc {\n        public double tinhDienTich() { return 0; }\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double r = Double.parseDouble(sc.nextLine());\n        HinhHoc hinh = new HinhTron(r);\n        System.out.printf("%.2f", hinh.tinhDienTich());\n    }\n}`,
    },
    solution: {
      java: `static class HinhTron extends HinhHoc {\n    private double r;\n\n    HinhTron(double r) { this.r = r; }\n\n    @Override\n    public double tinhDienTich() {\n        return Math.round(Math.PI * r * r * 100) / 100.0;\n    }\n}`,
    },
    simulationRules: { requiredKeywords: ['extends HinhHoc', 'HinhTron', 'tinhDienTich'] },
    tests: [
      { input: '2', output: '12.57' },
      { input: '1', output: '3.14' },
      { input: '10', output: '314.16', hidden: true },
    ],
    tags: ['OOP', 'kế thừa', 'ghi đè'],
    estimatedMinutes: 20,
  },
  {
    id: 'cp_java_03',
    slug: 'java-da-hinh-interface',
    title: 'Đa hình qua interface',
    courseId: 'crs_java',
    chapter: 2,
    chapterTitle: 'Chương 2. Kế thừa và đa hình',
    conceptId: 'cpt_java_polymorphism',
    topic: 'Đa hình',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: ['java'],
    statement: `Cho interface \`HinhHoc\` có phương thức \`tinhDienTich()\`. Hãy viết hai lớp \`HinhChuNhat\` và \`HinhVuong\` **cài đặt** interface này.

Hình vuông là trường hợp đặc biệt của hình chữ nhật (cạnh bằng nhau). Chương trình chính gọi \`tinhDienTich()\` qua kiểu interface để thể hiện tính đa hình.`,
    inputFormat: 'Dòng 1: "cn" hoặc "vuong". Dòng 2: các kích thước tương ứng.',
    outputFormat: 'Diện tích (làm tròn 2 chữ số thập phân).',
    constraints: '0 < kích thước ≤ 1000.',
    examples: [
      { input: 'cn\\n3 4', output: '12.00' },
      { input: 'vuong\\n5', output: '25.00' },
    ],
    hints: [
      'Interface chỉ khai báo phương thức, lớp cài đặt phải dùng từ khoá `implements`.',
      'Lớp HinhChuNhat lưu hai cạnh; HinhVuong có thể lưu một cạnh.',
      'Cho biến kiểu `HinhHoc hinh = new HinhChuNhat(a, b);` để gọi `tinhDienTich()` thể hiện đa hình.',
    ],
    solutionApproach: 'interface HinhHoc + hai lớp implements, main chọn lớp theo tham số nhập vào.',
    starter: {
      java: `import java.util.Scanner;\n\npublic class Main {\n${JAVA_NOTE}\n    interface HinhHoc {\n        double tinhDienTich();\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String loai = sc.nextLine().trim();\n        HinhHoc hinh;\n        if (loai.equals("vuong")) {\n            hinh = new HinhVuong(Double.parseDouble(sc.nextLine()));\n        } else {\n            String[] parts = sc.nextLine().split(" ");\n            hinh = new HinhChuNhat(Double.parseDouble(parts[0]), Double.parseDouble(parts[1]));\n        }\n        System.out.printf("%.2f", hinh.tinhDienTich());\n    }\n}`,
    },
    solution: {
      java: `static class HinhChuNhat implements HinhHoc {\n    private double dai, rong;\n\n    HinhChuNhat(double dai, double rong) { this.dai = dai; this.rong = rong; }\n\n    public double tinhDienTich() { return dai * rong; }\n}\n\nstatic class HinhVuong implements HinhHoc {\n    private double canh;\n\n    HinhVuong(double canh) { this.canh = canh; }\n\n    public double tinhDienTich() { return canh * canh; }\n}`,
    },
    simulationRules: { requiredKeywords: ['implements HinhHoc', 'HinhChuNhat', 'HinhVuong', 'tinhDienTich'] },
    tests: [
      { input: 'cn\\n3 4', output: '12.00' },
      { input: 'vuong\\n5', output: '25.00' },
      { input: 'cn\\n2.5 4', output: '10.00', hidden: true },
    ],
    tags: ['OOP', 'interface', 'đa hình'],
    estimatedMinutes: 25,
  },
  {
    id: 'cp_java_04',
    slug: 'java-lop-truu-tuong-nhan-vien',
    title: 'Lớp trừu tượng NhanVien',
    courseId: 'crs_java',
    chapter: 2,
    chapterTitle: 'Chương 2. Kế thừa và đa hình',
    conceptId: 'cpt_java_polymorphism',
    topic: 'Lớp trừu tượng',
    difficulty: 'hard',
    judgeKind: 'simulated',
    languages: ['java'],
    statement: `Cho lớp trừu tượng \`NhanVien\` có thuộc tính **hoTen** và phương thức trừu tượng \`tinhLuong()\`. Hãy viết hai lớp con \`NhanVienChinhThuc\` (lương = hệ số × 1.800.000) và \`NhanVienThoiVu\` (lương = số giờ × 25.000).`,
    inputFormat: 'Dòng 1: "ct" hoặc "tv". Dòng 2: họ tên. Dòng 3: hệ số hoặc số giờ.',
    outputFormat: 'Họ tên và lương (số nguyên, không đơn vị), cách nhau bởi dấu cách.',
    constraints: '0 < hệ số ≤ 10; 0 ≤ số giờ ≤ 300.',
    examples: [
      { input: 'ct\\nTran Van Long\\n3.5', output: 'Tran Van Long 6300000' },
      { input: 'tv\\nLe Thi B\\n20', output: 'Le Thi B 500000' },
    ],
    hints: [
      'Lớp trừu tượng khai báo bằng `abstract class` và phương thức trừu tượng không có thân hàm.',
      'Lớp con phải `extends NhanVien` và cài đặt `tinhLuong()`.',
      'NhanVienChinhThuc trả về `Math.round(heSo * 1800000)`, NhanVienThoiVu trả về `soGio * 25000L`.',
    ],
    solutionApproach: 'abstract class + hai lớp con ghi đè tinhLuong theo công thức riêng.',
    starter: {
      java: `import java.util.Scanner;\n\npublic class Main {\n${JAVA_NOTE}\n    abstract static class NhanVien {\n        protected String hoTen;\n        NhanVien(String hoTen) { this.hoTen = hoTen; }\n        public abstract long tinhLuong();\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String loai = sc.nextLine().trim();\n        String ten = sc.nextLine();\n        NhanVien nv;\n        if (loai.equals("ct")) {\n            nv = new NhanVienChinhThuc(ten, Double.parseDouble(sc.nextLine()));\n        } else {\n            nv = new NhanVienThoiVu(ten, Integer.parseInt(sc.nextLine()));\n        }\n        System.out.println(nv.hoTen + " " + nv.tinhLuong());\n    }\n}`,
    },
    solution: {
      java: `static class NhanVienChinhThuc extends NhanVien {\n    private double heSo;\n\n    NhanVienChinhThuc(String hoTen, double heSo) { super(hoTen); this.heSo = heSo; }\n\n    public long tinhLuong() { return Math.round(heSo * 1800000); }\n}\n\nstatic class NhanVienThoiVu extends NhanVien {\n    private int soGio;\n\n    NhanVienThoiVu(String hoTen, int soGio) { super(hoTen); this.soGio = soGio; }\n\n    public long tinhLuong() { return soGio * 25000L; }\n}`,
    },
    simulationRules: { requiredKeywords: ['abstract', 'extends NhanVien', 'NhanVienChinhThuc', 'NhanVienThoiVu', 'tinhLuong'] },
    tests: [
      { input: 'ct\\nTran Van Long\\n3.5', output: 'Tran Van Long 6300000' },
      { input: 'tv\\nLe Thi B\\n20', output: 'Le Thi B 500000' },
      { input: 'tv\\nPham Van C\\n0', output: 'Pham Van C 0', hidden: true },
    ],
    tags: ['OOP', 'lớp trừu tượng', 'ghi đè'],
    estimatedMinutes: 25,
  },

  /* ================================= JAVASCRIPT ================================= */
  {
    id: 'cp_js_01',
    slug: 'js-tong-mang',
    title: 'Tính tổng các số trong mảng (JavaScript)',
    courseId: 'crs_web',
    chapter: 3,
    chapterTitle: 'Chương 3. JavaScript',
    conceptId: 'cpt_web_js',
    topic: 'JavaScript',
    difficulty: 'easy',
    judgeKind: 'worker',
    languages: ['javascript'],
    statement: `Viết hàm \`solve(input)\` nhận chuỗi gồm các số cách nhau bởi khoảng trắng và trả về **tổng** của chúng.

Bài này chạy **thật** trong Web Worker giới hạn (không DOM, không mạng, có thời gian chờ).`,
    inputFormat: 'Chuỗi các số cách nhau bởi khoảng trắng.',
    outputFormat: 'Một số là tổng.',
    constraints: 'Số lượng phần tử từ 1 đến 1000.',
    examples: [
      { input: '1 2 3 4 5', output: '15' },
      { input: '-1 1', output: '0' },
    ],
    hints: [
      'Tách chuỗi thành mảng bằng `input.trim().split(/\\s+/)`.',
      'Chuyển mỗi phần tử về số bằng `Number(...)`.',
      'Dùng `reduce` để cộng dồn: `return nums.reduce((a, b) => a + b, 0);`.',
    ],
    solutionApproach: 'Tách chuỗi theo khoảng trắng, chuyển về số và cộng dồn bằng reduce.',
    starter: {
      javascript: `function solve(input) {\n${JS_NOTE}\n  return 0;\n}`,
    },
    solution: {
      javascript: `function solve(input) {\n  const nums = input.trim().split(/\\s+/).map(Number);\n  return nums.reduce((a, b) => a + b, 0);\n}`,
    },
    tests: [
      { input: '1 2 3 4 5', output: '15' },
      { input: '-1 1', output: '0' },
      { input: '10 20 30', output: '60', hidden: true },
    ],
    tags: ['JavaScript', 'mảng', 'reduce'],
    estimatedMinutes: 10,
  },
  {
    id: 'cp_js_02',
    slug: 'js-dao-nguoc-chuoi',
    title: 'Đảo ngược chuỗi (JavaScript)',
    courseId: 'crs_web',
    chapter: 3,
    chapterTitle: 'Chương 3. JavaScript',
    conceptId: 'cpt_web_js',
    topic: 'JavaScript',
    difficulty: 'easy',
    judgeKind: 'worker',
    languages: ['javascript'],
    statement: `Viết hàm \`solve(input)\` trả về chuỗi đã đảo ngược.`,
    inputFormat: 'Một chuỗi không chứa khoảng trắng.',
    outputFormat: 'Chuỗi đảo ngược.',
    constraints: 'Độ dài chuỗi từ 1 đến 1000.',
    examples: [
      { input: 'hello', output: 'olleh' },
      { input: 'abc123', output: '321cba' },
    ],
    hints: [
      'Chuỗi trong JavaScript có thể tách thành mảng ký tự.',
      'Mảng có phương thức `reverse()` và `join("")` để ghép lại.',
      'Dùng `input.split("").reverse().join("")`.',
    ],
    solutionApproach: 'split → reverse → join.',
    starter: {
      javascript: `function solve(input) {\n${JS_NOTE}\n  return input;\n}`,
    },
    solution: { javascript: `function solve(input) {\n  return input.split('').reverse().join('');\n}` },
    tests: [
      { input: 'hello', output: 'olleh' },
      { input: 'abc123', output: '321cba' },
      { input: 'a', output: 'a', hidden: true },
    ],
    tags: ['JavaScript', 'chuỗi'],
    estimatedMinutes: 8,
  },
  {
    id: 'cp_js_03',
    slug: 'js-dem-tu',
    title: 'Đếm từ trong câu (JavaScript)',
    courseId: 'crs_web',
    chapter: 3,
    chapterTitle: 'Chương 3. JavaScript',
    conceptId: 'cpt_web_js',
    topic: 'JavaScript',
    difficulty: 'medium',
    judgeKind: 'worker',
    languages: ['javascript'],
    statement: `Viết hàm \`solve(input)\` đếm số từ trong câu, bỏ qua các khoảng trắng thừa.`,
    inputFormat: 'Một câu bất kỳ.',
    outputFormat: 'Số từ trong câu.',
    constraints: 'Độ dài câu tối đa 1000 ký tự.',
    examples: [
      { input: 'hoc lap trinh javascript', output: '4' },
      { input: '   nhieu   khoang   trang  ', output: '3' },
    ],
    hints: [
      'Dùng biểu thức chính quy `\\s+` để tách theo một hoặc nhiều khoảng trắng.',
      'Bỏ khoảng trắng ở hai đầu trước khi tách để tránh phần tử rỗng.',
      'Dùng `input.trim().split(/\\s+/).length`, nhưng nhớ trả về 0 nếu chuỗi rỗng.',
    ],
    solutionApproach: 'trim rồi split theo /\\s+/ và lấy độ dài; chuỗi rỗng trả về 0.',
    starter: {
      javascript: `function solve(input) {\n${JS_NOTE}\n  return 0;\n}`,
    },
    solution: {
      javascript: `function solve(input) {\n  const trimmed = input.trim();\n  if (trimmed === '') return 0;\n  return trimmed.split(/\\s+/).length;\n}`,
    },
    tests: [
      { input: 'hoc lap trinh javascript', output: '4' },
      { input: '   nhieu   khoang   trang  ', output: '3' },
      { input: 'mot', output: '1', hidden: true },
    ],
    tags: ['JavaScript', 'chuỗi', 'regex'],
    estimatedMinutes: 10,
  },
];
