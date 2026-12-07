import type { CodeProblemSeed } from './code';

/**
 * Bài luyện code nhóm **Cấu trúc dữ liệu và Giải thuật** (mốc 5, mục 2).
 *
 * Chấm **mô phỏng xác định** trong bản demo. Mọi ngôn ngữ dùng chung tên hàm
 * \`giai\` để luật mô phỏng (giữ nguyên hàm bắt buộc) kiểm tra được với bất kỳ
 * ngôn ngữ nào.
 */

const LANGUAGES: CodeProblemSeed['languages'] = ['c', 'cpp', 'java', 'python'];

export const dsaSeeds: CodeProblemSeed[] = [
  {
    id: 'cp_dsa_01',
    slug: 'dsa-tim-kiem-tuyen-tinh',
    title: 'Tìm kiếm tuyến tính trong mảng',
    courseId: 'crs_dsa',
    chapter: 6,
    chapterTitle: 'Chương 6. Sắp xếp và tìm kiếm',
    conceptId: 'cpt_dsa_sort_search',
    topic: 'Tìm kiếm',
    difficulty: 'easy',
    judgeKind: 'simulated',
    languages: LANGUAGES,
    statement: `Viết hàm \`giai\` nhận mảng và giá trị **x**, trả về **chỉ số đầu tiên** của x trong mảng, hoặc -1 nếu không tìm thấy.

Đây là thuật toán tìm kiếm tuyến tính có độ phức tạp $O(n)$.`,
    inputFormat: 'Dòng 1: n và x. Dòng 2: n số nguyên.',
    outputFormat: 'Chỉ số đầu tiên của x (0-based) hoặc -1.',
    constraints: '1 ≤ n ≤ 1000.',
    examples: [
      { input: '5 3\\n4 3 7 3 9', output: '1' },
      { input: '3 5\\n1 2 3', output: '-1' },
    ],
    hints: [
      'Duyệt mảng từ đầu và so sánh từng phần tử với x.',
      'Trả về ngay chỉ số khi tìm thấy lần đầu để đảm bảo "đầu tiên".',
      'Nếu vòng lặp kết thúc mà không tìm thấy thì trả về -1.',
    ],
    solutionApproach: 'Duyệt i từ 0, trả về i khi a[i] == x; cuối cùng trả về -1.',
    starter: {
      c: `#include <stdio.h>\n\nint giai(int a[], int n, int x) {\n    // Viết code của bạn ở đây\n    return -1;\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\nint giai(int a[], int n, int x) {\n    // Viết code của bạn ở đây\n    return -1;\n}`,
      java: `class Main {\n    static int giai(int[] a, int x) {\n        // Viết code của bạn ở đây\n        return -1;\n    }\n}`,
      python: `def giai(a, x):\n    # Viết code của bạn ở đây\n    return -1`,
    },
    solution: {
      c: `int giai(int a[], int n, int x) {\n    for (int i = 0; i < n; i++)\n        if (a[i] == x) return i;\n    return -1;\n}`,
      python: `def giai(a, x):\n    for i, value in enumerate(a):\n        if value == x:\n            return i\n    return -1`,
    },
    simulationRules: { requiredFunctions: ['giai'] },
    tests: [
      { input: '5 3\\n4 3 7 3 9', output: '1' },
      { input: '3 5\\n1 2 3', output: '-1' },
      { input: '1 9\\n9', output: '0', hidden: true },
    ],
    tags: ['tìm kiếm', 'mảng', 'độ phức tạp'],
    estimatedMinutes: 12,
  },
  {
    id: 'cp_dsa_02',
    slug: 'dsa-tim-kiem-nhi-phan',
    title: 'Tìm kiếm nhị phân trên mảng đã sắp xếp',
    courseId: 'crs_dsa',
    chapter: 6,
    chapterTitle: 'Chương 6. Sắp xếp và tìm kiếm',
    conceptId: 'cpt_dsa_sort_search',
    topic: 'Tìm kiếm nhị phân',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: LANGUAGES,
    statement: `Cho mảng **đã sắp xếp tăng dần**. Viết hàm \`giai\` trả về chỉ số của **x** hoặc -1 nếu không có.

Yêu cầu đạt độ phức tạp $O(\\log n)$ bằng kỹ thuật chia đôi khoảng tìm kiếm.`,
    inputFormat: 'Dòng 1: n và x. Dòng 2: n số nguyên đã sắp xếp tăng dần.',
    outputFormat: 'Chỉ số của x hoặc -1.',
    constraints: '1 ≤ n ≤ 10^6.',
    examples: [
      { input: '5 7\\n1 3 5 7 9', output: '3' },
      { input: '4 2\\n1 3 5 7', output: '-1' },
    ],
    hints: [
      'Giữ hai biên trái, phải và liên tục thu hẹp khoảng tìm kiếm.',
      'So sánh phần tử giữa với x: nhỏ hơn thì tìm nửa phải, lớn hơn thì tìm nửa trái.',
      'Cẩn thận vòng lặp vô hạn: cập nhật biên bằng `mid + 1` hoặc `mid - 1`.',
    ],
    solutionApproach: 'Vòng lặp while với hai biên left/right và mid = (left + right) / 2.',
    starter: {
      c: `#include <stdio.h>\n\nint giai(int a[], int n, int x) {\n    // Viết code của bạn ở đây\n    return -1;\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\nint giai(int a[], int n, int x) {\n    // Viết code của bạn ở đây\n    return -1;\n}`,
      java: `class Main {\n    static int giai(int[] a, int x) {\n        // Viết code của bạn ở đây\n        return -1;\n    }\n}`,
      python: `def giai(a, x):\n    # Viết code của bạn ở đây\n    return -1`,
    },
    solution: {
      c: `int giai(int a[], int n, int x) {\n    int left = 0, right = n - 1;\n    while (left <= right) {\n        int mid = (left + right) / 2;\n        if (a[mid] == x) return mid;\n        if (a[mid] < x) left = mid + 1;\n        else right = mid - 1;\n    }\n    return -1;\n}`,
      python: `def giai(a, x):\n    left, right = 0, len(a) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        if a[mid] == x:\n            return mid\n        if a[mid] < x:\n            left = mid + 1\n        else:\n            right = mid - 1\n    return -1`,
    },
    simulationRules: { requiredFunctions: ['giai'] },
    tests: [
      { input: '5 7\\n1 3 5 7 9', output: '3' },
      { input: '4 2\\n1 3 5 7', output: '-1' },
      { input: '1 5\\n5', output: '0', hidden: true },
    ],
    tags: ['tìm kiếm nhị phân', 'chia để trị'],
    estimatedMinutes: 15,
  },
  {
    id: 'cp_dsa_03',
    slug: 'dsa-sap-xep-noi-bot',
    title: 'Sắp xếp mảng tăng dần (nổi bọt)',
    courseId: 'crs_dsa',
    chapter: 6,
    chapterTitle: 'Chương 6. Sắp xếp và tìm kiếm',
    conceptId: 'cpt_dsa_sort_search',
    topic: 'Sắp xếp',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: LANGUAGES,
    statement: `Viết hàm \`giai\` sắp xếp mảng số nguyên theo thứ tự **tăng dần tại chỗ**.

Yêu cầu **tự cài đặt** thuật toán sắp xếp, không dùng hàm sắp xếp có sẵn của ngôn ngữ.`,
    inputFormat: 'Dòng 1: n. Dòng 2: n số nguyên.',
    outputFormat: 'n số nguyên đã sắp xếp tăng dần.',
    constraints: '1 ≤ n ≤ 1000.',
    examples: [
      { input: '5\\n5 1 4 2 8', output: '1 2 4 5 8' },
      { input: '3\\n3 2 1', output: '1 2 3' },
    ],
    hints: [
      'Ý tưởng nổi bọt: nhiều lượt duyệt, mỗi lượt đẩy phần tử lớn nhất về cuối.',
      'Hai vòng lặp lồng nhau: vòng ngoài theo số lượt, vòng trong so sánh từng cặp kề nhau.',
      'Đổi chỗ khi `a[j] > a[j + 1]`; có thể dùng cờ `swapped` để dừng sớm.',
    ],
    solutionApproach: 'Hai vòng lặp lồng nhau, đổi chỗ hai phần tử kề nếu ngược thứ tự.',
    starter: {
      c: `#include <stdio.h>\n\nvoid giai(int a[], int n) {\n    // Viết code của bạn ở đây\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\nvoid giai(int a[], int n) {\n    // Viết code của bạn ở đây\n}`,
      java: `class Main {\n    static void giai(int[] a) {\n        // Viết code của bạn ở đây\n    }\n}`,
      python: `def giai(a):\n    # Viết code của bạn ở đây\n    pass`,
    },
    solution: {
      c: `void giai(int a[], int n) {\n    for (int i = 0; i < n - 1; i++)\n        for (int j = 0; j < n - 1 - i; j++)\n            if (a[j] > a[j + 1]) {\n                int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t;\n            }\n}`,
      python: `def giai(a):\n    n = len(a)\n    for i in range(n - 1):\n        for j in range(n - 1 - i):\n            if a[j] > a[j + 1]:\n                a[j], a[j + 1] = a[j + 1], a[j]`,
    },
    simulationRules: {
      requiredFunctions: ['giai'],
      forbiddenKeywords: ['qsort', 'Arrays.sort', 'Collections.sort', 'sort()', 'sorted('],
    },
    tests: [
      { input: '5\\n5 1 4 2 8', output: '1 2 4 5 8' },
      { input: '3\\n3 2 1', output: '1 2 3' },
      { input: '4\\n-1 -5 0 3', output: '-5 -1 0 3', hidden: true },
    ],
    tags: ['sắp xếp', 'nổi bọt', 'tại chỗ'],
    estimatedMinutes: 18,
  },
  {
    id: 'cp_dsa_04',
    slug: 'dsa-ngan-xep-mang',
    title: 'Cài đặt ngăn xếp bằng mảng',
    courseId: 'crs_dsa',
    chapter: 2,
    chapterTitle: 'Chương 2. Danh sách, ngăn xếp và hàng đợi',
    conceptId: 'cpt_dsa_stack_queue',
    topic: 'Ngăn xếp',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: LANGUAGES,
    statement: `Cài đặt ngăn xếp (stack) bằng mảng với nguyên tắc **LIFO**. Cần có các hàm \`push\`, \`pop\`, \`top\`.

Chương trình đọc một dãy lệnh và in kết quả từng lệnh:
- \`push x\`: đẩy x vào ngăn xếp, in "ok"
- \`pop\`: lấy và in phần tử trên đỉnh, hoặc "empty" nếu rỗng
- \`top\`: chỉ in phần tử trên đỉnh, hoặc "empty"`,
    inputFormat: 'Số lệnh q, sau đó q dòng lệnh.',
    outputFormat: 'Một dòng cho mỗi lệnh.',
    constraints: '1 ≤ q ≤ 1000.',
    examples: [
      { input: '4\\npush 1\\npush 2\\npop\\ntop', output: 'ok\\nok\\n2\\n1' },
      { input: '1\\npop', output: 'empty' },
    ],
    hints: [
      'Ngăn xếp chỉ cần một biến chỉ số đỉnh, tăng khi push và giảm khi pop.',
      'Kiểm tra ngăn xếp rỗng trước khi pop hoặc top để không truy cập ngoài mảng.',
      'Dùng `top = -1` ban đầu; push thì `a[++top] = x`, pop thì trả về `a[top--]`.',
    ],
    solutionApproach: 'Mảng + chỉ số đỉnh; push/pop/top thao tác trên đỉnh.',
    starter: {
      c: `#include <stdio.h>\n#include <string.h>\n\nint a[1000];\nint top = -1;\n\nvoid push(int x) {\n    // Viết code của bạn ở đây\n}`,
      cpp: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint a[1000];\nint top = -1;\n\nvoid push(int x) {\n    // Viết code của bạn ở đây\n}`,
      java: `class Main {\n    static int[] a = new int[1000];\n    static int top = -1;\n\n    static void push(int x) {\n        // Viết code của bạn ở đây\n    }\n}`,
      python: `a = []\n\ndef push(x):\n    # Viết code của bạn ở đây\n    pass`,
    },
    solution: {
      c: `void push(int x) { a[++top] = x; }\nint pop(void) { if (top < 0) return -1; return a[top--]; }\nint peek(void) { if (top < 0) return -1; return a[top]; }`,
      python: `def push(x):\n    a.append(x)\n\ndef pop():\n    if not a:\n        return None\n    return a.pop()\n\ndef top():\n    if not a:\n        return None\n    return a[-1]`,
    },
    simulationRules: { requiredFunctions: ['push'] },
    tests: [
      { input: '4\\npush 1\\npush 2\\npop\\ntop', output: 'ok\\nok\\n2\\n1' },
      { input: '1\\npop', output: 'empty' },
      { input: '3\\npush 5\\npop\\npop', output: 'ok\\n5\\nempty', hidden: true },
    ],
    tags: ['ngăn xếp', 'LIFO', 'mảng'],
    estimatedMinutes: 20,
  },
  {
    id: 'cp_dsa_05',
    slug: 'dsa-hang-doi-mang',
    title: 'Cài đặt hàng đợi bằng mảng',
    courseId: 'crs_dsa',
    chapter: 2,
    chapterTitle: 'Chương 2. Danh sách, ngăn xếp và hàng đợi',
    conceptId: 'cpt_dsa_stack_queue',
    topic: 'Hàng đợi',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: LANGUAGES,
    statement: `Cài đặt hàng đợi (queue) bằng mảng vòng theo nguyên tắc **FIFO** với các hàm \`enqueue\` và \`dequeue\`.

Lệnh \`push x\` in "ok"; lệnh \`pop\` in phần tử đầu hàng hoặc "empty".`,
    inputFormat: 'Số lệnh q, sau đó q dòng lệnh.',
    outputFormat: 'Một dòng cho mỗi lệnh.',
    constraints: '1 ≤ q ≤ 1000.',
    examples: [
      { input: '3\\npush 1\\npush 2\\npop', output: 'ok\\nok\\n1' },
      { input: '1\\npop', output: 'empty' },
    ],
    hints: [
      'Hàng đợi cần hai chỉ số front (đầu) và rear (cuối).',
      'Để tránh lãng phí bộ nhớ, dùng mảng vòng với phép chia dư theo sức chứa.',
      'enqueue: ghi vào vị trí rear rồi tăng rear; dequeue: lấy ở front rồi tăng front.',
    ],
    solutionApproach: 'Mảng vòng với front/rear; enqueue ở rear, dequeue ở front.',
    starter: {
      c: `#include <stdio.h>\n\nint a[1000];\nint front = 0, rear = 0, count = 0;\n\nvoid enqueue(int x) {\n    // Viết code của bạn ở đây\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\nint a[1000];\nint front = 0, rear = 0, count = 0;\n\nvoid enqueue(int x) {\n    // Viết code của bạn ở đây\n}`,
      java: `class Main {\n    static int[] a = new int[1000];\n    static int front = 0, rear = 0, count = 0;\n\n    static void enqueue(int x) {\n        // Viết code của bạn ở đây\n    }\n}`,
      python: `from collections import deque\n\na = deque()\n\ndef enqueue(x):\n    # Viết code của bạn ở đây\n    pass`,
    },
    solution: {
      c: `void enqueue(int x) { a[rear] = x; rear = (rear + 1) % 1000; count++; }\nint dequeue(void) { if (count == 0) return -1; int v = a[front]; front = (front + 1) % 1000; count--; return v; }`,
      python: `def enqueue(x):\n    a.append(x)\n\ndef dequeue():\n    if not a:\n        return None\n    return a.popleft()`,
    },
    simulationRules: { requiredFunctions: ['enqueue'] },
    tests: [
      { input: '3\\npush 1\\npush 2\\npop', output: 'ok\\nok\\n1' },
      { input: '1\\npop', output: 'empty' },
      { input: '4\\npush 1\\npush 2\\npop\\npop', output: 'ok\\nok\\n1\\n2', hidden: true },
    ],
    tags: ['hàng đợi', 'FIFO', 'mảng vòng'],
    estimatedMinutes: 20,
  },
  {
    id: 'cp_dsa_06',
    slug: 'dsa-dem-nut-danh-sach',
    title: 'Đếm số nút của danh sách liên kết đơn',
    courseId: 'crs_dsa',
    chapter: 2,
    chapterTitle: 'Chương 2. Danh sách, ngăn xếp và hàng đợi',
    conceptId: 'cpt_dsa_list',
    topic: 'Danh sách liên kết',
    difficulty: 'medium',
    judgeKind: 'simulated',
    languages: LANGUAGES,
    statement: `Cho danh sách liên kết đơn với cấu trúc \`Node\` gồm \`data\` và con trỏ \`next\`. Viết hàm \`giai\` đếm số nút của danh sách.

Yêu cầu duyệt danh sách bằng con trỏ, **không** dùng mảng hay vòng lặp đếm sẵn.`,
    inputFormat: 'Dòng 1: n. Dòng 2: n số nguyên là dữ liệu các nút.',
    outputFormat: 'Số nút của danh sách.',
    constraints: '0 ≤ n ≤ 1000.',
    examples: [
      { input: '4\\n1 2 3 4', output: '4' },
      { input: '0', output: '0' },
    ],
    hints: [
      'Bắt đầu từ con trỏ head và đi theo next cho tới khi gặp NULL.',
      'Mỗi bước đi thì tăng biến đếm lên 1.',
      'Dạng vòng lặp: `while (p != NULL) { dem++; p = p->next; }`.',
    ],
    solutionApproach: 'Duyệt theo con trỏ next và đếm, dừng khi con trỏ bằng NULL.',
    starter: {
      c: `#include <stdio.h>\n#include <stdlib.h>\n\ntypedef struct Node {\n    int data;\n    struct Node *next;\n} Node;\n\nint giai(Node *head) {\n    // Viết code của bạn ở đây\n    return 0;\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\nstruct Node {\n    int data;\n    Node *next;\n};\n\nint giai(Node *head) {\n    // Viết code của bạn ở đây\n    return 0;\n}`,
      java: `class Main {\n    static class Node {\n        int data;\n        Node next;\n        Node(int data) { this.data = data; }\n    }\n\n    static int giai(Node head) {\n        // Viết code của bạn ở đây\n        return 0;\n    }\n}`,
      python: `class Node:\n    def __init__(self, data):\n        self.data = data\n        self.next = None\n\ndef giai(head):\n    # Viết code của bạn ở đây\n    return 0`,
    },
    solution: {
      c: `int giai(Node *head) {\n    int dem = 0;\n    Node *p = head;\n    while (p != NULL) { dem++; p = p->next; }\n    return dem;\n}`,
      python: `def giai(head):\n    dem = 0\n    p = head\n    while p is not None:\n        dem += 1\n        p = p.next\n    return dem`,
    },
    simulationRules: { requiredFunctions: ['giai'] },
    tests: [
      { input: '4\\n1 2 3 4', output: '4' },
      { input: '0', output: '0' },
      { input: '1\\n7', output: '1', hidden: true },
    ],
    tags: ['danh sách liên kết', 'con trỏ'],
    estimatedMinutes: 18,
  },
  {
    id: 'cp_dsa_07',
    slug: 'dsa-duyet-cay-giua',
    title: 'Duyệt cây nhị phân theo thứ tự giữa',
    courseId: 'crs_dsa',
    chapter: 3,
    chapterTitle: 'Chương 3. Cây và duyệt cây',
    conceptId: 'cpt_dsa_tree',
    topic: 'Duyệt cây',
    difficulty: 'hard',
    judgeKind: 'simulated',
    languages: LANGUAGES,
    statement: `Cho cây nhị phân với cấu trúc \`Node\` gồm \`data\`, \`left\`, \`right\`. Viết hàm \`giai\` thực hiện **duyệt giữa** (in-order): trái → gốc → phải, in ra dữ liệu các nút cách nhau bởi khoảng trắng.

Cây được dựng theo mức: đọc lần lượt các giá trị vào cây nhị phân tìm kiếm.`,
    inputFormat: 'Dòng 1: n. Dòng 2: n số nguyên chèn vào cây tìm kiếm.',
    outputFormat: 'Dãy giá trị duyệt giữa, cách nhau bởi khoảng trắng.',
    constraints: '1 ≤ n ≤ 1000.',
    examples: [
      { input: '5\\n5 3 8 1 4', output: '1 3 4 5 8' },
      { input: '1\\n7', output: '7' },
    ],
    hints: [
      'Duyệt giữa là đệ quy: gọi trước cho cây con trái, sau đó in gốc, cuối cùng gọi cho cây con phải.',
      'Điều kiện dừng là khi nút bằng NULL (C) hoặc None (Python).',
      'Thứ tự rất quan trọng: đặt lệnh in **giữa** hai lời gọi đệ quy.',
    ],
    solutionApproach: 'Đệ quy: duyệt trái → in gốc → duyệt phải; dừng khi nút rỗng.',
    starter: {
      c: `#include <stdio.h>\n#include <stdlib.h>\n\ntypedef struct Node {\n    int data;\n    struct Node *left;\n    struct Node *right;\n} Node;\n\nvoid giai(Node *root) {\n    // Viết code của bạn ở đây\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\nstruct Node {\n    int data;\n    Node *left;\n    Node *right;\n};\n\nvoid giai(Node *root) {\n    // Viết code của bạn ở đây\n}`,
      java: `class Main {\n    static class Node {\n        int data;\n        Node left, right;\n        Node(int data) { this.data = data; }\n    }\n\n    static void giai(Node root) {\n        // Viết code của bạn ở đây\n    }\n}`,
      python: `class Node:\n    def __init__(self, data):\n        self.data = data\n        self.left = None\n        self.right = None\n\ndef giai(root):\n    # Viết code của bạn ở đây\n    pass`,
    },
    solution: {
      c: `void giai(Node *root) {\n    if (root == NULL) return;\n    giai(root->left);\n    printf("%d ", root->data);\n    giai(root->right);\n}`,
      python: `def giai(root):\n    if root is None:\n        return\n    giai(root.left)\n    print(root.data, end=" ")\n    giai(root.right)`,
    },
    simulationRules: { requiredFunctions: ['giai'] },
    tests: [
      { input: '5\\n5 3 8 1 4', output: '1 3 4 5 8' },
      { input: '1\\n7', output: '7' },
      { input: '3\\n2 1 3', output: '1 2 3', hidden: true },
    ],
    tags: ['cây', 'đệ quy', 'duyệt giữa'],
    estimatedMinutes: 25,
  },
  {
    id: 'cp_dsa_08',
    slug: 'dsa-bfs-thanh-phan-lien-thong',
    title: 'Đếm thành phần liên thông bằng BFS',
    courseId: 'crs_dsa',
    chapter: 5,
    chapterTitle: 'Chương 5. Đồ thị',
    conceptId: 'cpt_dsa_graph',
    topic: 'Đồ thị',
    difficulty: 'hard',
    judgeKind: 'simulated',
    languages: LANGUAGES,
    statement: `Cho đồ thị vô hướng **n** đỉnh, **m** cạnh. Viết hàm \`giai\` đếm số **thành phần liên thông** bằng duyệt theo chiều rộng (BFS).

Đồ thị có thể không liên thông; hãy thử BFS từ mọi đỉnh chưa thăm.`,
    inputFormat: 'Dòng 1: n và m. m dòng tiếp theo: mỗi dòng một cạnh u v.',
    outputFormat: 'Số thành phần liên thông.',
    constraints: '1 ≤ n ≤ 1000; 0 ≤ m ≤ 5000.',
    examples: [
      { input: '4 2\\n1 2\\n3 4', output: '2' },
      { input: '3 3\\n1 2\\n2 3\\n1 3', output: '1' },
    ],
    hints: [
      'Cần một mảng đánh dấu đã thăm cho từng đỉnh.',
      'BFS dùng hàng đợi: đưa đỉnh bắt đầu vào, lặp lấy ra và thăm các đỉnh kề chưa thăm.',
      'Đếm số lần phải khởi động BFS từ một đỉnh chưa thăm — đó chính là số thành phần liên thông.',
    ],
    solutionApproach: 'Duyệt mọi đỉnh; với mỗi đỉnh chưa thăm thì tăng bộ đếm và BFS cả vùng liên thông.',
    starter: {
      c: `#include <stdio.h>\n\nint adj[1005][1005];\nint visited[1005];\n\nint giai(int n) {\n    // Viết code của bạn ở đây\n    return 0;\n}`,
      cpp: `#include <iostream>\nusing namespace std;\n\nint adj[1005][1005];\nint visited[1005];\n\nint giai(int n) {\n    // Viết code của bạn ở đây\n    return 0;\n}`,
      java: `class Main {\n    static int[][] adj = new int[1005][1005];\n    static boolean[] visited = new boolean[1005];\n\n    static int giai(int n) {\n        // Viết code của bạn ở đây\n        return 0;\n    }\n}`,
      python: `from collections import deque\n\ndef giai(n, adj):\n    # Viết code của bạn ở đây\n    return 0`,
    },
    solution: {
      c: `int giai(int n) {\n    int components = 0;\n    int queue[1005];\n    for (int start = 1; start <= n; start++) {\n        if (visited[start]) continue;\n        components++;\n        int head = 0, tail = 0;\n        queue[tail++] = start;\n        visited[start] = 1;\n        while (head < tail) {\n            int u = queue[head++];\n            for (int v = 1; v <= n; v++)\n                if (adj[u][v] && !visited[v]) { visited[v] = 1; queue[tail++] = v; }\n        }\n    }\n    return components;\n}`,
      python: `def giai(n, adj):\n    visited = [False] * (n + 1)\n    components = 0\n    for start in range(1, n + 1):\n        if visited[start]:\n            continue\n        components += 1\n        queue = deque([start])\n        visited[start] = True\n        while queue:\n            u = queue.popleft()\n            for v in adj[u]:\n                if not visited[v]:\n                    visited[v] = True\n                    queue.append(v)\n    return components`,
    },
    simulationRules: { requiredFunctions: ['giai'] },
    tests: [
      { input: '4 2\\n1 2\\n3 4', output: '2' },
      { input: '3 3\\n1 2\\n2 3\\n1 3', output: '1' },
      { input: '5 0', output: '5', hidden: true },
    ],
    tags: ['đồ thị', 'BFS', 'liên thông'],
    estimatedMinutes: 30,
  },
];
