import type { CodeProblemSeed } from './code';

/**
 * Bài luyện code nhóm **Lập trình C** và **Lập trình Python** (mốc 5, mục 2).
 *
 * Hai nhóm này chấm **mô phỏng xác định** trong bản demo (`judgeKind: 'simulated'`):
 * kiểm tra cú pháp cơ bản + giữ nguyên hàm bắt buộc. Bản thật thay bằng sandbox.
 */

const C_STARTER_NOTE = '// Viết code của bạn ở đây';
const PY_STARTER_NOTE = '    # Viết code của bạn ở đây';

export const algorithmSeeds: CodeProblemSeed[] = [
  /* ================================ LẬP TRÌNH C ================================ */
  {
    id: 'cp_c_01',
    slug: 'c-tong-mang',
    title: 'Tính tổng các phần tử của mảng',
    courseId: 'crs_c',
    chapter: 3,
    chapterTitle: 'Chương 3. Mảng và chuỗi',
    conceptId: 'cpt_c_array_string',
    topic: 'Mảng',
    difficulty: 'easy',
    judgeKind: 'simulated',
    languages: ['c', 'cpp'],
    statement: `Cho một mảng số nguyên gồm **n** phần tử. Hãy viết hàm \`tinhTong\` nhận mảng và số phần tử, trả về tổng các phần tử.

Ví dụ mảng gồm 5 phần tử 1, 2, 3, 4, 5 có tổng bằng 15.`,
    inputFormat: 'Dòng 1: số nguyên n. Dòng 2: n số nguyên cách nhau bởi khoảng trắng.',
    outputFormat: 'Một số nguyên là tổng của mảng.',
    constraints: '1 ≤ n ≤ 1000; |a[i]| ≤ 10^4.',
    examples: [
      { input: '5\\n1 2 3 4 5', output: '15' },
      { input: '3\\n-1 0 1', output: '0', explanation: 'Tổng của -1, 0 và 1 bằng 0.' },
    ],
    hints: [
      'Duyệt từng phần tử từ chỉ số 0 đến n - 1 và cộng dồn vào một biến tổng.',
      'Khởi tạo biến tổng bằng 0 (không phải giá trị của phần tử đầu tiên), nếu không sẽ sai với mảng có số âm.',
      'Dùng vòng lặp `for (int i = 0; i < n; i++) tong += a[i];` rồi `return tong;`.',
    ],
    solutionApproach: 'Duyệt mảng một lần, cộng dồn vào biến tổng khởi tạo bằng 0.',
    starter: {
      c: `#include <stdio.h>\n\n${C_STARTER_NOTE}\nint tinhTong(int a[], int n) {\n    return 0;\n}\n\nint main(void) {\n    int n, a[1000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    printf("%d", tinhTong(a, n));\n    return 0;\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\n${C_STARTER_NOTE}\nint tinhTong(int a[], int n) {\n    return 0;\n}\n\nint main() {\n    int n; cin >> n;\n    int a[1000];\n    for (int i = 0; i < n; i++) cin >> a[i];\n    cout << tinhTong(a, n);\n    return 0;\n}`,
    },
    solution: {
      c: `int tinhTong(int a[], int n) {\n    int tong = 0;\n    for (int i = 0; i < n; i++) tong += a[i];\n    return tong;\n}`,
    },
    simulationRules: { requiredFunctions: ['tinhTong'] },
    tests: [
      { input: '5\\n1 2 3 4 5', output: '15' },
      { input: '3\\n-1 0 1', output: '0' },
      { input: '4\\n10 20 30 40', output: '100', hidden: true },
    ],
    tags: ['mảng', 'vòng lặp', 'hàm'],
    estimatedMinutes: 10,
  },
  {
    id: 'cp_c_02',
    slug: 'c-tim-max',
    title: 'Tìm giá trị lớn nhất trong mảng',
    courseId: 'crs_c',
    chapter: 3,
    chapterTitle: 'Chương 3. Mảng và chuỗi',
    conceptId: 'cpt_c_array_string',
    topic: 'Mảng',
    difficulty: 'easy',
    judgeKind: 'simulated',
    languages: ['c', 'cpp'],
    statement: `Cho mảng số nguyên gồm **n** phần tử. Viết hàm \`timMax\` trả về giá trị lớn nhất trong mảng.

Lưu ý mảng có thể chứa toàn số âm, nên không được khởi tạo giá trị lớn nhất bằng 0.`,
    inputFormat: 'Dòng 1: n. Dòng 2: n số nguyên.',
    outputFormat: 'Giá trị lớn nhất của mảng.',
    constraints: '1 ≤ n ≤ 1000; |a[i]| ≤ 10^9.',
    examples: [
      { input: '5\\n-3 -7 -1 -9 -2', output: '-1' },
      { input: '4\\n5 5 5 5', output: '5' },
    ],
    hints: [
      'Duyệt mảng và so sánh từng phần tử với giá trị lớn nhất đang lưu.',
      'Khởi tạo giá trị lớn nhất bằng phần tử đầu tiên a[0] thay vì bằng 0.',
      'Dùng `if (a[i] > max) max = a[i];` trong vòng lặp rồi trả về max.',
    ],
    solutionApproach: 'Khởi tạo max = a[0], duyệt i từ 1 và cập nhật khi gặp phần tử lớn hơn.',
    starter: {
      c: `#include <stdio.h>\n\n${C_STARTER_NOTE}\nint timMax(int a[], int n) {\n    return 0;\n}\n\nint main(void) {\n    int n, a[1000];\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    printf("%d", timMax(a, n));\n    return 0;\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\n${C_STARTER_NOTE}\nint timMax(int a[], int n) {\n    return 0;\n}\n\nint main() {\n    int n; cin >> n;\n    int a[1000];\n    for (int i = 0; i < n; i++) cin >> a[i];\n    cout << timMax(a, n);\n    return 0;\n}`,
    },
    solution: {
      c: `int timMax(int a[], int n) {\n    int max = a[0];\n    for (int i = 1; i < n; i++)\n        if (a[i] > max) max = a[i];\n    return max;\n}`,
    },
    simulationRules: { requiredFunctions: ['timMax'] },
    tests: [
      { input: '5\\n-3 -7 -1 -9 -2', output: '-1' },
      { input: '4\\n5 5 5 5', output: '5' },
      { input: '1\\n0', output: '0', hidden: true },
    ],
    tags: ['mảng', 'so sánh', 'hàm'],
    estimatedMinutes: 10,
  },
  {
    id: 'cp_c_03',
    slug: 'c-dao-nguoc-chuoi',
    title: 'Đảo ngược chuỗi ký tự',
    courseId: 'crs_c',
    chapter: 3,
    chapterTitle: 'Chương 3. Mảng và chuỗi',
    conceptId: 'cpt_c_array_string',
    topic: 'Chuỗi',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: ['c', 'cpp'],
    statement: `Cho một chuỗi ký tự không chứa dấu cách. Hãy viết hàm \`daoNguoc\` đảo ngược chuỗi **tại chỗ** (không dùng mảng phụ).

Ví dụ "hello" sau khi đảo ngược là "olleh".`,
    inputFormat: 'Một chuỗi ký tự (độ dài tối đa 1000).',
    outputFormat: 'Chuỗi đã đảo ngược.',
    constraints: '1 ≤ độ dài chuỗi ≤ 1000; chuỗi chỉ gồm chữ cái và chữ số.',
    examples: [
      { input: 'hello', output: 'olleh' },
      { input: 'abc123', output: '321cba' },
    ],
    hints: [
      'Dùng hai chỉ số: một chạy từ đầu, một chạy từ cuối chuỗi.',
      'Đổi chỗ hai ký tự ở hai đầu rồi cho hai chỉ số tiến vào giữa, dừng khi chúng gặp nhau.',
      'Dùng hàm `strlen` để biết độ dài, sau đó `for (i = 0, j = len - 1; i < j; i++, j--)` để hoán đổi.',
    ],
    solutionApproach: 'Hai con trỏ chạy từ hai đầu vào giữa, hoán đổi từng cặp ký tự.',
    starter: {
      c: `#include <stdio.h>\n#include <string.h>\n\n${C_STARTER_NOTE}\nvoid daoNguoc(char s[]) {\n}\n\nint main(void) {\n    char s[1001];\n    scanf("%1000s", s);\n    daoNguoc(s);\n    printf("%s", s);\n    return 0;\n}`,
      cpp: `#include <iostream>\n#include <string>\nusing namespace std;\n\n${C_STARTER_NOTE}\nvoid daoNguoc(string &s) {\n}\n\nint main() {\n    string s; cin >> s;\n    daoNguoc(s);\n    cout << s;\n    return 0;\n}`,
    },
    solution: {
      c: `void daoNguoc(char s[]) {\n    int len = strlen(s);\n    for (int i = 0, j = len - 1; i < j; i++, j--) {\n        char t = s[i];\n        s[i] = s[j];\n        s[j] = t;\n    }\n}`,
    },
    simulationRules: { requiredFunctions: ['daoNguoc'] },
    tests: [
      { input: 'hello', output: 'olleh' },
      { input: 'abc123', output: '321cba' },
      { input: 'a', output: 'a', hidden: true },
    ],
    tags: ['chuỗi', 'con trỏ', 'hai con trỏ'],
    estimatedMinutes: 15,
  },
  {
    id: 'cp_c_04',
    slug: 'c-dem-ky-tu',
    title: 'Đếm số lần xuất hiện của một ký tự',
    courseId: 'crs_c',
    chapter: 3,
    chapterTitle: 'Chương 3. Mảng và chuỗi',
    conceptId: 'cpt_c_array_string',
    topic: 'Chuỗi',
    difficulty: 'easy',
    judgeKind: 'simulated',
    languages: ['c', 'cpp'],
    statement: `Cho một chuỗi và một ký tự **c**. Viết hàm \`demKyTu\` trả về số lần ký tự c xuất hiện trong chuỗi (phân biệt chữ hoa chữ thường).

Ví dụ chuỗi "lap trinh" và ký tự 'i' xuất hiện 2 lần.`,
    inputFormat: 'Dòng 1: chuỗi (có thể chứa dấu cách). Dòng 2: ký tự c.',
    outputFormat: 'Số lần xuất hiện của c trong chuỗi.',
    constraints: '1 ≤ độ dài chuỗi ≤ 1000.',
    examples: [
      { input: 'lap trinh\\ni', output: '2' },
      { input: 'aaaa\\na', output: '4' },
    ],
    hints: [
      'Duyệt từng ký tự của chuỗi và so sánh với ký tự cần đếm.',
      'Cần dùng `fgets` để đọc được chuỗi có dấu cách, rồi bỏ ký tự xuống dòng ở cuối.',
      'Vòng lặp `for (i = 0; s[i] != \'\\0\'; i++) if (s[i] == c) dem++;`.',
    ],
    solutionApproach: 'Duyệt đến khi gặp ký tự kết thúc chuỗi, đếm số lần trùng.',
    starter: {
      c: `#include <stdio.h>\n\n${C_STARTER_NOTE}\nint demKyTu(char s[], char c) {\n    return 0;\n}\n\nint main(void) {\n    char s[1001], c[10];\n    fgets(s, 1001, stdin);\n    scanf("%s", c);\n    printf("%d", demKyTu(s, c[0]));\n    return 0;\n}`,
      cpp: `#include <iostream>\n#include <string>\nusing namespace std;\n\n${C_STARTER_NOTE}\nint demKyTu(const string &s, char c) {\n    return 0;\n}\n\nint main() {\n    string s; getline(cin, s);\n    char c; cin >> c;\n    cout << demKyTu(s, c);\n    return 0;\n}`,
    },
    solution: {
      c: `int demKyTu(char s[], char c) {\n    int dem = 0;\n    for (int i = 0; s[i] != '\\0'; i++)\n        if (s[i] == c) dem++;\n    return dem;\n}`,
    },
    simulationRules: { requiredFunctions: ['demKyTu'] },
    tests: [
      { input: 'lap trinh\\ni', output: '2' },
      { input: 'aaaa\\na', output: '4' },
      { input: 'abc\\nz', output: '0', hidden: true },
    ],
    tags: ['chuỗi', 'đếm'],
    estimatedMinutes: 10,
  },
  {
    id: 'cp_c_05',
    slug: 'c-hoan-doi-con-tro',
    title: 'Hoán đổi hai số bằng con trỏ',
    courseId: 'crs_c',
    chapter: 3,
    chapterTitle: 'Chương 3. Con trỏ và bộ nhớ',
    conceptId: 'cpt_c_pointer',
    topic: 'Con trỏ',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: ['c', 'cpp'],
    statement: `Viết hàm \`hoanDoi\` nhận **hai con trỏ** tới hai số nguyên và hoán đổi giá trị của chúng.

Đây là bài kinh điển để hiểu vì sao truyền tham trị không hoán đổi được mà phải truyền địa chỉ.`,
    inputFormat: 'Hai số nguyên a và b trên cùng một dòng.',
    outputFormat: 'Hai số đã hoán đổi, cách nhau bởi khoảng trắng.',
    constraints: '|a|, |b| ≤ 10^9.',
    examples: [
      { input: '3 7', output: '7 3' },
      { input: '-1 5', output: '5 -1' },
    ],
    hints: [
      'Hàm nhận hai tham số kiểu con trỏ `int *`.',
      'Muốn đổi giá trị tại địa chỉ thì phải ghi vào `*a` và `*b`, không phải ghi vào `a`, `b`.',
      'Lưu tạm `int t = *a; *a = *b; *b = t;` và gọi `hoanDoi(&x, &y);` trong main.',
    ],
    solutionApproach: 'Dùng biến tạm để đổi giá trị trỏ tới bởi hai con trỏ.',
    starter: {
      c: `#include <stdio.h>\n\n${C_STARTER_NOTE}\nvoid hoanDoi(int *a, int *b) {\n}\n\nint main(void) {\n    int x, y;\n    scanf("%d %d", &x, &y);\n    hoanDoi(&x, &y);\n    printf("%d %d", x, y);\n    return 0;\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\n${C_STARTER_NOTE}\nvoid hoanDoi(int *a, int *b) {\n}\n\nint main() {\n    int x, y; cin >> x >> y;\n    hoanDoi(&x, &y);\n    cout << x << " " << y;\n    return 0;\n}`,
    },
    solution: {
      c: `void hoanDoi(int *a, int *b) {\n    int t = *a;\n    *a = *b;\n    *b = t;\n}`,
    },
    simulationRules: { requiredFunctions: ['hoanDoi'] },
    tests: [
      { input: '3 7', output: '7 3' },
      { input: '-1 5', output: '5 -1' },
      { input: '0 0', output: '0 0', hidden: true },
    ],
    tags: ['con trỏ', 'tham chiếu'],
    estimatedMinutes: 15,
  },
  {
    id: 'cp_c_06',
    slug: 'c-malloc-mang-dong',
    title: 'Cấp phát mảng động bằng malloc',
    courseId: 'crs_c',
    chapter: 4,
    chapterTitle: 'Chương 4. Kiểu dữ liệu và bộ nhớ động',
    conceptId: 'cpt_c_malloc',
    topic: 'Quản lý bộ nhớ',
    difficulty: 'hard',
    judgeKind: 'simulated',
    languages: ['c', 'cpp'],
    statement: `Viết hàm \`taoMang\` nhận số phần tử **n**, cấp phát động một mảng n số nguyên bằng \`malloc\`, nhập từng phần tử từ bàn phím và trả về con trỏ tới mảng.

Chương trình chính sẽ in các phần tử rồi **giải phóng** mảng.`,
    inputFormat: 'Dòng 1: n. Dòng 2: n số nguyên.',
    outputFormat: 'n số nguyên đã nhập, cách nhau bởi khoảng trắng.',
    constraints: '1 ≤ n ≤ 10000.',
    examples: [
      { input: '3\\n1 2 3', output: '1 2 3' },
      { input: '1\\n42', output: '42' },
    ],
    hints: [
      'Kích thước cần cấp phát là `n * sizeof(int)`.',
      'Luôn kiểm tra `malloc` có trả về `NULL` hay không trước khi dùng.',
      'Dùng `int *a = (int*)malloc(n * sizeof(int));` rồi nhập từng phần tử bằng `scanf`, cuối cùng `return a;`.',
    ],
    solutionApproach: 'Cấp phát bằng malloc, kiểm tra NULL, nhập dữ liệu và trả về con trỏ.',
    starter: {
      c: `#include <stdio.h>\n#include <stdlib.h>\n\n${C_STARTER_NOTE}\nint *taoMang(int n) {\n    return NULL;\n}\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    int *a = taoMang(n);\n    if (!a) return 1;\n    for (int i = 0; i < n; i++) printf("%d ", a[i]);\n    free(a);\n    return 0;\n}`,
      cpp: `#include <iostream>\n#include <cstdlib>\nusing namespace std;\n\n${C_STARTER_NOTE}\nint *taoMang(int n) {\n    return nullptr;\n}\n\nint main() {\n    int n; cin >> n;\n    int *a = taoMang(n);\n    if (!a) return 1;\n    for (int i = 0; i < n; i++) cout << a[i] << " ";\n    free(a);\n    return 0;\n}`,
    },
    solution: {
      c: `int *taoMang(int n) {\n    int *a = (int*)malloc(n * sizeof(int));\n    if (a == NULL) return NULL;\n    for (int i = 0; i < n; i++) scanf("%d", &a[i]);\n    return a;\n}`,
    },
    simulationRules: {
      requiredFunctions: ['taoMang'],
      requiredKeywords: ['malloc'],
      forbiddenKeywords: ['int a[1000000]'],
    },
    tests: [
      { input: '3\\n1 2 3', output: '1 2 3' },
      { input: '1\\n42', output: '42' },
      { input: '5\\n9 8 7 6 5', output: '9 8 7 6 5', hidden: true },
    ],
    tags: ['con trỏ', 'malloc', 'bộ nhớ động'],
    estimatedMinutes: 20,
  },
  {
    id: 'cp_c_07',
    slug: 'c-giai-thua-de-quy',
    title: 'Tính giai thừa bằng đệ quy',
    courseId: 'crs_c',
    chapter: 2,
    chapterTitle: 'Chương 2. Hàm và đệ quy',
    conceptId: 'cpt_c_function',
    topic: 'Đệ quy',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: ['c', 'cpp'],
    statement: `Viết hàm đệ quy \`giaiThua\` tính n giai thừa (n! = 1 × 2 × ... × n), quy ước 0! = 1.

Hãy xác định rõ **điều kiện dừng** trước khi viết phần đệ quy.`,
    inputFormat: 'Một số nguyên n.',
    outputFormat: 'Giá trị n!.',
    constraints: '0 ≤ n ≤ 12 (để kết quả vừa kiểu long long).',
    examples: [
      { input: '5', output: '120' },
      { input: '0', output: '1', explanation: 'Quy ước 0! = 1.' },
    ],
    hints: [
      'Điều kiện dừng: khi n bằng 0 thì trả về 1.',
      'Phần đệ quy: n! = n × (n - 1)!',
      'Dùng `if (n == 0) return 1; return n * giaiThua(n - 1);`.',
    ],
    solutionApproach: 'Điều kiện dừng n == 0 trả về 1; ngược lại n * giaiThua(n - 1).',
    starter: {
      c: `#include <stdio.h>\n\n${C_STARTER_NOTE}\nlong long giaiThua(int n) {\n    return 1;\n}\n\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    printf("%lld", giaiThua(n));\n    return 0;\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\n${C_STARTER_NOTE}\nlong long giaiThua(int n) {\n    return 1;\n}\n\nint main() {\n    int n; cin >> n;\n    cout << giaiThua(n);\n    return 0;\n}`,
    },
    solution: {
      c: `long long giaiThua(int n) {\n    if (n == 0) return 1;\n    return n * giaiThua(n - 1);\n}`,
    },
    simulationRules: { requiredFunctions: ['giaiThua'] },
    tests: [
      { input: '5', output: '120' },
      { input: '0', output: '1' },
      { input: '12', output: '479001600', hidden: true },
    ],
    tags: ['đệ quy', 'hàm'],
    estimatedMinutes: 12,
  },

  /* ============================== LẬP TRÌNH PYTHON ============================== */
  {
    id: 'cp_py_01',
    slug: 'py-dao-nguoc-danh-sach',
    title: 'Đảo ngược danh sách',
    courseId: 'crs_py',
    chapter: 1,
    chapterTitle: 'Chương 1. Cú pháp và cấu trúc dữ liệu',
    conceptId: 'cpt_py_collections',
    topic: 'Danh sách',
    difficulty: 'easy',
    judgeKind: 'simulated',
    languages: ['python'],
    statement: `Viết hàm \`dao_nguoc\` nhận một danh sách và trả về danh sách mới đã đảo ngược thứ tự (không sửa danh sách gốc).`,
    inputFormat: 'Một dòng gồm các số nguyên cách nhau bởi khoảng trắng.',
    outputFormat: 'Các số theo thứ tự đảo ngược, cách nhau bởi khoảng trắng.',
    constraints: 'Số phần tử từ 1 đến 1000.',
    examples: [
      { input: '1 2 3 4 5', output: '5 4 3 2 1' },
      { input: '7', output: '7' },
    ],
    hints: [
      'Python có sẵn cách đảo ngược một danh sách mà không cần vòng lặp.',
      'Cú pháp cắt danh sách `lst[::-1]` trả về danh sách mới đã đảo ngược.',
      'Dùng `return lst[::-1]` để không làm thay đổi danh sách gốc.',
    ],
    solutionApproach: 'Trả về bản cắt `lst[::-1]` của danh sách.',
    starter: {
      python: `def dao_nguoc(lst):\n${PY_STARTER_NOTE}\n    return lst\n\n\nif __name__ == "__main__":\n    data = [int(x) for x in input().split()]\n    print(*dao_nguoc(data))`,
    },
    solution: { python: `def dao_nguoc(lst):\n    return lst[::-1]` },
    simulationRules: { requiredFunctions: ['dao_nguoc'] },
    tests: [
      { input: '1 2 3 4 5', output: '5 4 3 2 1' },
      { input: '7', output: '7' },
      { input: '10 20', output: '20 10', hidden: true },
    ],
    tags: ['danh sách', 'cắt danh sách'],
    estimatedMinutes: 8,
  },
  {
    id: 'cp_py_02',
    slug: 'py-dem-tu',
    title: 'Đếm số từ trong câu',
    courseId: 'crs_py',
    chapter: 1,
    chapterTitle: 'Chương 1. Cú pháp và cấu trúc dữ liệu',
    conceptId: 'cpt_py_collections',
    topic: 'Xử lý chuỗi',
    difficulty: 'easy',
    judgeKind: 'simulated',
    languages: ['python'],
    statement: `Viết hàm \`dem_tu\` đếm số từ trong một câu. Từ được ngăn cách bởi một hoặc nhiều khoảng trắng.`,
    inputFormat: 'Một dòng là câu cần đếm.',
    outputFormat: 'Số từ trong câu.',
    constraints: 'Độ dài câu tối đa 1000 ký tự.',
    examples: [
      { input: 'hoc lap trinh python', output: '4' },
      { input: '   nhieu   khoang   trang  ', output: '3' },
    ],
    hints: [
      'Tách chuỗi thành danh sách các từ bằng phương thức `split()`.',
      '`split()` không truyền tham số sẽ tự bỏ qua các khoảng trắng thừa ở đầu, cuối và giữa.',
      'Dùng `return len(text.split())`.',
    ],
    solutionApproach: 'Dùng `text.split()` rồi lấy `len` của danh sách kết quả.',
    starter: {
      python: `def dem_tu(text):\n${PY_STARTER_NOTE}\n    return 0\n\n\nif __name__ == "__main__":\n    print(dem_tu(input()))`,
    },
    solution: { python: `def dem_tu(text):\n    return len(text.split())` },
    simulationRules: { requiredFunctions: ['dem_tu'] },
    tests: [
      { input: 'hoc lap trinh python', output: '4' },
      { input: '   nhieu   khoang   trang  ', output: '3' },
      { input: 'mot', output: '1', hidden: true },
    ],
    tags: ['chuỗi', 'split'],
    estimatedMinutes: 8,
  },
  {
    id: 'cp_py_03',
    slug: 'py-loc-chan',
    title: 'Lọc các số chẵn bằng list comprehension',
    courseId: 'crs_py',
    chapter: 1,
    chapterTitle: 'Chương 1. Cú pháp và cấu trúc dữ liệu',
    conceptId: 'cpt_py_collections',
    topic: 'Comprehension',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: ['python'],
    statement: `Viết hàm \`loc_chan\` nhận danh sách số nguyên và trả về danh sách chỉ gồm các số chẵn, **giữ nguyên thứ tự**.

Yêu cầu dùng **list comprehension**.`,
    inputFormat: 'Các số nguyên cách nhau bởi khoảng trắng.',
    outputFormat: 'Các số chẵn cách nhau bởi khoảng trắng (có thể rỗng).',
    constraints: 'Số phần tử từ 1 đến 1000.',
    examples: [
      { input: '1 2 3 4 5 6', output: '2 4 6' },
      { input: '1 3 5', output: '' },
    ],
    hints: [
      'Một số chẵn khi chia lấy dư cho 2 bằng 0.',
      'List comprehension có dạng `[x for x in lst if điều_kiện]`.',
      'Dùng `return [x for x in lst if x % 2 == 0]`.',
    ],
    solutionApproach: 'List comprehension lọc `x % 2 == 0`.',
    starter: {
      python: `def loc_chan(lst):\n${PY_STARTER_NOTE}\n    return []\n\n\nif __name__ == "__main__":\n    data = [int(x) for x in input().split()]\n    print(*loc_chan(data))`,
    },
    solution: { python: `def loc_chan(lst):\n    return [x for x in lst if x % 2 == 0]` },
    simulationRules: { requiredFunctions: ['loc_chan'] },
    tests: [
      { input: '1 2 3 4 5 6', output: '2 4 6' },
      { input: '1 3 5', output: '' },
      { input: '-4 -3 0 8', output: '-4 0 8', hidden: true },
    ],
    tags: ['danh sách', 'comprehension'],
    estimatedMinutes: 10,
  },
  {
    id: 'cp_py_04',
    slug: 'py-dem-ky-tu-dict',
    title: 'Đếm ký tự bằng từ điển',
    courseId: 'crs_py',
    chapter: 1,
    chapterTitle: 'Chương 1. Cú pháp và cấu trúc dữ liệu',
    conceptId: 'cpt_py_collections',
    topic: 'Từ điển',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: ['python'],
    statement: `Viết hàm \`dem_ky_tu\` nhận một chuỗi và trả về từ điển đếm số lần xuất hiện của từng ký tự (bỏ qua khoảng trắng).

Kết quả in ra theo thứ tự ký tự xuất hiện lần đầu.`,
    inputFormat: 'Một dòng chuỗi ký tự.',
    outputFormat: 'Mỗi dòng một cặp "ký_tự số_lần", theo thứ tự xuất hiện.',
    constraints: 'Độ dài chuỗi tối đa 1000.',
    examples: [
      { input: 'aab', output: 'a 2\\nb 1' },
      { input: 'hello', output: 'h 1\\ne 1\\nl 2\\no 1' },
    ],
    hints: [
      'Từ điển Python có thể dùng để đếm: kiểm tra khoá đã có chưa rồi tăng giá trị.',
      'Bỏ qua ký tự khoảng trắng bằng cách kiểm tra `ch != " "`.',
      'Hoặc dùng `dem[ch] = dem.get(ch, 0) + 1` cho ngắn gọn.',
    ],
    solutionApproach: 'Tạo dict rỗng, với mỗi ký tự không phải khoảng trắng thì tăng bộ đếm.',
    starter: {
      python: `def dem_ky_tu(text):\n${PY_STARTER_NOTE}\n    return {}\n\n\nif __name__ == "__main__":\n    for ch, count in dem_ky_tu(input()).items():\n        print(ch, count)`,
    },
    solution: {
      python: `def dem_ky_tu(text):\n    dem = {}\n    for ch in text:\n        if ch == " ":\n            continue\n        dem[ch] = dem.get(ch, 0) + 1\n    return dem`,
    },
    simulationRules: { requiredFunctions: ['dem_ky_tu'] },
    tests: [
      { input: 'aab', output: 'a 2\\nb 1' },
      { input: 'hello', output: 'h 1\\ne 1\\nl 2\\no 1' },
      { input: 'x y x', output: 'x 2\\ny 1', hidden: true },
    ],
    tags: ['từ điển', 'chuỗi'],
    estimatedMinutes: 12,
  },
  {
    id: 'cp_py_05',
    slug: 'py-tong-chu-so',
    title: 'Tính tổng các chữ số của một số',
    courseId: 'crs_py',
    chapter: 1,
    chapterTitle: 'Chương 1. Cú pháp và cấu trúc dữ liệu',
    conceptId: 'cpt_py_syntax',
    topic: 'Cú pháp',
    difficulty: 'easy',
    judgeKind: 'simulated',
    languages: ['python'],
    statement: `Viết hàm \`tong_chu_so\` nhận một số nguyên dương n và trả về tổng các chữ số của n.

Ví dụ n = 1234 có tổng chữ số bằng 10.`,
    inputFormat: 'Một số nguyên dương n.',
    outputFormat: 'Tổng các chữ số của n.',
    constraints: '1 ≤ n ≤ 10^18.',
    examples: [
      { input: '1234', output: '10' },
      { input: '9', output: '9' },
    ],
    hints: [
      'Có thể chuyển số thành chuỗi rồi duyệt từng ký tự.',
      'Mỗi ký tự số chuyển về số nguyên bằng hàm `int()`.',
      'Hoặc dùng vòng lặp `while n > 0` với `n % 10` và `n //= 10`.',
    ],
    solutionApproach: 'Chuyển số về chuỗi và cộng giá trị int của từng ký tự.',
    starter: {
      python: `def tong_chu_so(n):\n${PY_STARTER_NOTE}\n    return 0\n\n\nif __name__ == "__main__":\n    print(tong_chu_so(int(input())))`,
    },
    solution: { python: `def tong_chu_so(n):\n    return sum(int(ch) for ch in str(n))` },
    simulationRules: { requiredFunctions: ['tong_chu_so'] },
    tests: [
      { input: '1234', output: '10' },
      { input: '9', output: '9' },
      { input: '1000000', output: '1', hidden: true },
    ],
    tags: ['cú pháp', 'vòng lặp'],
    estimatedMinutes: 8,
  },
];
