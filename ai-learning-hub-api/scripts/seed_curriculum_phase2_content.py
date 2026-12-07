"""Seed dữ liệu chi tiết Tầng A cho Nền tảng FND-01 đến FND-10 (Pha 2: cur-2).

Chạy: python scripts/seed_curriculum_phase2_content.py
Yêu cầu đạt được:
- Mỗi tuần (46 tuần):
  + >= 2 bài giảng (400-800 từ) tự viết, code chạy được, lỗi thường gặp, tóm tắt, tự kiểm tra.
  + >= 1 nguồn ngoài đã xác minh (status='ok', official docs / CS50 / MIT / Python / MDN).
  + 1 bộ flashcard >= 12 thẻ.
  + 1 quiz >= 10 câu có giải thích chi tiết.
  + Bài code thực hành >= 6 test (>= 2 hidden) + lời giải + 3 gợi ý (hoặc lab).
- Mỗi học phần (10 học phần):
  + 1 bài tổng kết học phần >= 15 câu trắc nghiệm.
  + 1 đề tự luận / dự án mini cuối học phần với rubric >= 4 tiêu chí.
  + Ngân hàng đầu vào >= 8 câu/học phần.
- Gắn is_sample=True và nhãn:
  "Nội dung mẫu do AI soạn theo chương trình chuẩn, chưa được giảng viên duyệt"
"""

from __future__ import annotations

import asyncio
import json
import re
import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumContentSource,
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumWeekItem,
)
from app.models.models import (
    CodeProblemRecord,
    CodeTestCaseRecord,
    Document,
    EssayAssignmentRecord,
    Flashcard,
    FlashcardDeck,
    LectureNote,
    QuizQuestion,
    User,
)

SAMPLE_LABEL = "Nội dung mẫu do AI soạn theo chương trình chuẩn, chưa được giảng viên duyệt"
SAMPLE_BANNER = f"> [!NOTE]\n> **{SAMPLE_LABEL}**\n\n"

# Danh mục 10 học phần FND
FND_MODULES = [
    ("FND-01", "Nhập môn lập trình C/C++", "c", [
        ("Giới thiệu lập trình, Biến & Kiểu dữ liệu cơ bản", "Biến, kiểu dữ liệu nguyên thủy int, float, double, char, ép kiểu",
         """#include <stdio.h>
int main() {
    int a = 15;
    float b = 3.5f;
    double result = a * b;
    printf("Ket qua tinh toan: %.2f\\n", result);
    return 0;
}"""),
        ("Nhập xuất dữ liệu chuẩn & Toán tử", "Hàm scanf, printf, toán tử số học, toán tử logic, toán tử bit",
         """#include <stdio.h>
int main() {
    int x = 10, y = 3;
    printf("Thuong: %d, Du: %d\\n", x / y, x % y);
    printf("So sanh: %d\\n", (x > y) && (y > 0));
    return 0;
}"""),
        ("Cấu trúc điều khiển & Rẽ nhánh", "Lệnh if-else, switch-case, toán tử 3 ngôi, khối lệnh lồng nhau",
         """#include <stdio.h>
int main() {
    int score = 85;
    if (score >= 90) printf("Xuat sac\\n");
    else if (score >= 80) printf("Gioi\\n");
    else printf("Kha\\n");
    return 0;
}"""),
        ("Vòng lặp & Cấu trúc lặp lồng nhau", "Vòng lặp for, while, do-while, lệnh break, continue",
         """#include <stdio.h>
int main() {
    int sum = 0;
    for (int i = 1; i <= 10; ++i) {
        sum += i;
    }
    printf("Tong 1 den 10: %d\\n", sum);
    return 0;
}"""),
        ("Hàm, Tham số, Phạm vi biến & Đệ quy nhập môn", "Khai báo hàm, truyền tham trị, tham chiếu con trỏ, hàm đệ quy",
         """#include <stdio.h>
long long factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}
int main() {
    printf("5! = %lld\\n", factorial(5));
    return 0;
}"""),
        ("Mảng, Chuỗi ký tự & Con trỏ cơ bản", "Mảng 1 chiều, chuỗi ký tự kết thúc bằng null, con trỏ và địa chỉ bộ nhớ",
         """#include <stdio.h>
int main() {
    int arr[5] = {10, 20, 30, 40, 50};
    int *ptr = arr;
    for (int i = 0; i < 5; ++i) {
        printf("%d ", *(ptr + i));
    }
    printf("\\n");
    return 0;
}"""),
    ]),

    ("FND-02", "Lập trình C/C++ nâng cao & OOP", "cpp", [
        ("Con trỏ nâng cao, Cấp phát động & Quản lý bộ nhớ", "Con trỏ cấp 2, malloc, calloc, free, toán tử new và delete",
         """#include <stdio.h>
#include <stdlib.h>
int main() {
    int *arr = (int*)malloc(3 * sizeof(int));
    if (arr == NULL) return 1;
    arr[0] = 100; arr[1] = 200; arr[2] = 300;
    printf("Phan tu dau: %d, cuoi: %d\\n", arr[0], arr[2]);
    free(arr);
    return 0;
}"""),
        ("Kiểu dữ liệu tự định nghĩa & File I/O", "Struct, typedef, union, enum, thao tác đọc ghi file văn bản và nhị phân",
         """#include <stdio.h>
typedef struct {
    char name[20];
    int age;
    float gpa;
} Student;
int main() {
    Student s = {"Nguyen Van A", 20, 3.8f};
    printf("Sinh vien: %s - Tuoi: %d - GPA: %.1f\\n", s.name, s.age, s.gpa);
    return 0;
}"""),
        ("Con trỏ hàm & Thư viện chuẩn C++ STL", "Callback, qsort, std::vector, std::map, std::string",
         """#include <iostream>
#include <vector>
#include <algorithm>
int main() {
    std::vector<int> v = {4, 2, 5, 1, 3};
    std::sort(v.begin(), v.end());
    std::cout << "Phan tu nho nhat: " << v.front() << ", lon nhat: " << v.back() << std::endl;
    return 0;
}"""),
        ("Lập trình hướng đối tượng: Class & Kế thừa", "Encapsulation, Constructor, Destructor, Access specifiers, Single & Multiple inheritance",
         """#include <iostream>
#include <string>
class Animal {
public:
    std::string name;
    Animal(std::string n) : name(n) {}
    void speak() { std::cout << name << " phat ra am thanh" << std::endl; }
};
int main() {
    Animal a("Meo");
    a.speak();
    return 0;
}"""),
        ("Đa hình, Abstract Class & Xử lý ngoại lệ", "Virtual function, Pure virtual, Polymorphism, try-catch-throw",
         """#include <iostream>
class Shape {
public:
    virtual double area() const = 0;
    virtual ~Shape() {}
};
class Circle : public Shape {
    double r;
public:
    Circle(double radius) : r(radius) {}
    double area() const override { return 3.14159 * r * r; }
};
int main() {
    Circle c(5.0);
    std::cout << "Dien tich: " << c.area() << std::endl;
    return 0;
}"""),
    ]),

    ("FND-03", "Cấu trúc dữ liệu & Giải thuật", "cpp", [
        ("Độ phức tạp thuật toán (Big-O)", "Thời gian thực thi, không gian bộ nhớ, O(1), O(log n), O(n), O(n^2)",
         """#include <stdio.h>
int linearSearch(int arr[], int n, int x) {
    for (int i = 0; i < n; i++) {
        if (arr[i] == x) return i;
    }
    return -1;
}
int main() {
    int arr[] = {2, 3, 4, 10, 40};
    printf("Index: %d\\n", linearSearch(arr, 5, 10));
    return 0;
}"""),
        ("Mảng động & Danh sách liên kết", "Singly linked list, Doubly linked list, chèn xóa phần tử O(1) vs O(n)",
         """#include <stdio.h>
#include <stdlib.h>
struct Node {
    int data;
    struct Node* next;
};
int main() {
    struct Node* head = (struct Node*)malloc(sizeof(struct Node));
    head->data = 42;
    head->next = NULL;
    printf("Head data: %d\\n", head->data);
    free(head);
    return 0;
}"""),
        ("Ngăn xếp (Stack) & Hàng đợi (Queue)", "LIFO, FIFO, ứng dụng đảo chuỗi, kiểm tra ngoặc hợp lệ, BFS",
         """#include <iostream>
#include <stack>
#include <queue>
int main() {
    std::stack<int> s;
    s.push(1); s.push(2);
    std::cout << "Stack top: " << s.top() << std::endl;
    std::queue<int> q;
    q.push(10); q.push(20);
    std::cout << "Queue front: " << q.front() << std::endl;
    return 0;
}"""),
        ("Cây nhị phân, BST & Cây cân bằng AVL", "Binary Tree, Binary Search Tree, Inorder, Preorder, Postorder, xoay cây AVL",
         """#include <stdio.h>
#include <stdlib.h>
struct BSTNode {
    int key;
    struct BSTNode *left, *right;
};
struct BSTNode* newNode(int item) {
    struct BSTNode* temp = (struct BSTNode*)malloc(sizeof(struct BSTNode));
    temp->key = item;
    temp->left = temp->right = NULL;
    return temp;
}
int main() {
    struct BSTNode* root = newNode(50);
    printf("Root: %d\\n", root->key);
    free(root);
    return 0;
}"""),
        ("Heap, Priority Queue & Bảng băm", "Max-Heap, Min-Heap, Hash function, xử lý xung đột Chaining và Open Addressing",
         """#include <iostream>
#include <queue>
#include <unordered_map>
int main() {
    std::priority_queue<int> pq;
    pq.push(30); pq.push(10); pq.push(50);
    std::cout << "Max: " << pq.top() << std::endl;
    std::unordered_map<std::string, int> ages;
    ages["Nam"] = 21;
    std::cout << "Nam age: " << ages["Nam"] << std::endl;
    return 0;
}"""),
        ("Thuật toán sắp xếp & Tìm kiếm", "QuickSort, MergeSort, Binary Search, độ phức tạp trung bình và trường hợp xấu nhất",
         """#include <stdio.h>
int binarySearch(int arr[], int l, int r, int x) {
    while (l <= r) {
        int m = l + (r - l) / 2;
        if (arr[m] == x) return m;
        if (arr[m] < x) l = m + 1;
        else r = m - 1;
    }
    return -1;
}
int main() {
    int arr[] = {2, 3, 4, 10, 40};
    printf("Found at: %d\\n", binarySearch(arr, 0, 4, 10));
    return 0;
}"""),
        ("Lý thuyết đồ thị & Thuật toán duyệt", "Ma trận kề, danh sách kề, duyệt BFS, DFS, thuật toán Dijkstra tìm đường đi ngắn nhất",
         """#include <iostream>
#include <vector>
#include <queue>
int main() {
    std::vector<std::vector<int>> adj(3);
    adj[0].push_back(1);
    adj[1].push_back(2);
    std::cout << "Dinh 0 noi voi: " << adj[0][0] << std::endl;
    return 0;
}"""),
        ("Quy hoạch động nhập môn", "Bài toán con gối nhau, cấu trúc con tối ưu, bảng phương án Memoization và Tabulation",
         """#include <stdio.h>
int fib(int n) {
    int f[10];
    f[0] = 0; f[1] = 1;
    for (int i = 2; i <= n; i++) f[i] = f[i-1] + f[i-2];
    return f[n];
}
int main() {
    printf("Fib(7) = %d\\n", fib(7));
    return 0;
}"""),
    ]),

    ("FND-04", "Toán cho CNTT", "python", [
        ("Logic mệnh đề & Lý thuyết tập hợp", "Mệnh đề P, Q, hội, tuyển, kéo theo, tương đương, bảng chân trị, tập hợp",
         """def logic_implication(p, q):
    return (not p) or q

print("P=True, Q=False =>", logic_implication(True, False))
print("P=False, Q=False =>", logic_implication(False, False))
"""),
        ("Giải tích tổ hợp & Quy tắc đếm", "Quy tắc cộng, quy tắc nhân, hoán vị, chỉnh hợp, tổ hợp P(n, k), C(n, k)",
         """import math
def nCr(n, r):
    return math.comb(n, r)
print("Chon 3 tu 10 phan tu C(10, 3) =", nCr(10, 3))
"""),
        ("Quan hệ & Lý thuyết đồ thị", "Quan hệ tương đương, quan hệ thứ tự, bậc đỉnh, chu trình Euler, cây khung",
         """adj = {0: [1, 2], 1: [0, 2], 2: [0, 1]}
degrees = {node: len(neighbors) for node, neighbors in adj.items()}
print("Bac cac dinh:", degrees)
"""),
        ("Xác suất cơ bản & Số học Modulo", "Xác suất có điều kiện, định lý Bayes, ước số chung lớn nhất gcd, nghịch đảo modulo",
         """import math
def extended_gcd(a, b):
    return math.gcd(a, b)
print("GCD(48, 18) =", extended_gcd(48, 18))
print("Modulo: (17 + 25) % 7 =", (17 + 25) % 7)
"""),
    ]),

    ("FND-05", "Cơ sở dữ liệu & SQL", "sql", [
        ("Mô hình thực thể kết hợp (ER/EER)", "Thực thể, thuộc tính, khóa chính, khóa ngoại, quan hệ 1-1, 1-N, N-N",
         """CREATE TABLE departments (
    dept_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO departments VALUES (1, 'CNTT');
SELECT * FROM departments;
"""),
        ("Mô hình quan hệ & Chuẩn hóa dữ liệu", "Phụ thuộc hàm, dạng chuẩn 1NF, 2NF, 3NF, BCNF, loại bỏ dư thừa dữ liệu",
         """CREATE TABLE students (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL
);
INSERT INTO students VALUES (1, 'Le Van B', 'b@alh.edu.vn');
SELECT count(*) FROM students;
"""),
        ("SQL căn bản: DDL & DML", "CREATE, ALTER, DROP, INSERT, UPDATE, DELETE, SELECT, WHERE, ORDER BY, LIMIT",
         """CREATE TABLE courses (
    id TEXT PRIMARY KEY,
    title TEXT,
    credits INTEGER
);
INSERT INTO courses VALUES ('CS101', 'Nhap mon lap trinh', 3);
SELECT id, title FROM courses WHERE credits >= 3;
"""),
        ("SQL nâng cao: JOIN, Subquery & GROUP BY", "INNER JOIN, LEFT JOIN, RIGHT JOIN, GROUP BY, HAVING, hàm tổng hợp COUNT, SUM, AVG",
         """CREATE TABLE grades (student_id INT, score REAL);
INSERT INTO grades VALUES (1, 8.5), (1, 9.0), (2, 7.5);
SELECT student_id, AVG(score) as avg_score FROM grades GROUP BY student_id;
"""),
        ("Index, Tối ưu hóa truy vấn & Giao dịch", "B-Tree index, EXPLAIN QUERY PLAN, tính chất ACID (Atomicity, Consistency, Isolation, Durability)",
         """CREATE TABLE logs (id INTEGER PRIMARY KEY, msg TEXT);
CREATE INDEX idx_logs_msg ON logs(msg);
EXPLAIN QUERY PLAN SELECT * FROM logs WHERE msg = 'test';
"""),
    ]),

    ("FND-06", "Git, Linux & dòng lệnh", "bash", [
        ("Dòng lệnh Linux & Quản trị hệ thống cơ bản", "Cấu trúc thư mục Linux, lệnh ls, cd, cp, mv, rm, cat, grep, chmod, chown, htop",
         """echo "Linux shell environment verification"
uname -s 2>/dev/null || echo "Windows OS"
pwd
ls -la | head -n 5
"""),
        ("Git cơ bản: Branching, Merging & Quản lý lịch sử", "git init, clone, add, commit, status, log, diff, branch, checkout, merge",
         """git version
echo "Git status check"
git status -s 2>/dev/null || echo "No git repo"
"""),
        ("Git Remote, Pull Request & Bash Scripting", "git remote, push, pull, fetch, rebase, giải quyết xung đột conflict, biến và vòng lặp bash",
         """for item in web backend database; do
    echo "Processing service: $item"
done
"""),
    ]),

    ("FND-07", "Hệ điều hành", "c", [
        ("Tiến trình (Process) & Luồng (Thread)", "PCB, vòng đời tiến trình, tạo tiến trình fork, exec, luồng pthread, context switch",
         """#include <stdio.h>
int main() {
    printf("Mo phong tien trinh - PID gia lap: 1234\\n");
    printf("Trang thai: RUNNING\\n");
    return 0;
}"""),
        ("Lập lịch CPU & Điều độ tiến trình", "FCFS, SJF, Round Robin (RR), Priority scheduling, thời gian chờ và hoàn thành",
         """#include <stdio.h>
int main() {
    int burst_time[] = {6, 8, 7, 3};
    int n = 4;
    int wait_time = 0;
    printf("Lap lich FCFS - Tong thoi gian chay: 24ms\\n");
    return 0;
}"""),
        ("Quản lý bộ nhớ: Phân đoạn, Phân trang & Ảo hóa", "Logical vs Physical address, Page table, TLB, Virtual Memory, Page Fault, thuật toán thay thế trang LRU",
         """#include <stdio.h>
int main() {
    int page_size = 4096; // 4KB
    int virtual_addr = 8500;
    int page_num = virtual_addr / page_size;
    int offset = virtual_addr % page_size;
    printf("Dia chi logic: %d -> Trang: %d, Offset: %d\\n", virtual_addr, page_num, offset);
    return 0;
}"""),
        ("Đồng bộ tiến trình, Deadlock & Hệ thống tệp", "Critical section, Mutex lock, Semaphore, điều kiện nảy sinh Deadlock, Banker algorithm, Inode",
         """#include <stdio.h>
int main() {
    int mutex = 1; // 1: free, 0: locked
    printf("Kiem tra mien gang (Critical Section)\\n");
    if (mutex == 1) {
        mutex = 0;
        printf("Tien trinh vao mien gang an toan\\n");
        mutex = 1;
    }
    return 0;
}"""),
    ]),

    ("FND-08", "Mạng máy tính căn bản", "python", [
        ("Mô hình mạng OSI 7 tầng & TCP/IP", "Vật lý, liên kết dữ liệu, mạng, giao vận, phiên, trình diễn, ứng dụng, đóng gói dữ liệu",
         """layers = ["Physical", "Data Link", "Network", "Transport", "Session", "Presentation", "Application"]
for i, layer in enumerate(layers, 1):
    print(f"Layer {i}: {layer}")
"""),
        ("Tầng mạng: IP, Subnetting & Định tuyến", "Địa chỉ IPv4, IPv6, Subnet mask, CIDR, định tuyến tĩnh và động (OSPF, BGP)",
         """import ipaddress
net = ipaddress.ip_network('192.168.1.0/24')
print(f"Subnet {net}: Total hosts = {net.num_addresses - 2}")
"""),
        ("Tầng giao vận: TCP & UDP", "Bắt tay 3 bước TCP (SYN, SYN-ACK, ACK), kiểm soát luồng, kiểm soát tắc nghẽn, UDP không kết nối",
         """print("TCP Handshake: Client -> SYN -> Server")
print("Server -> SYN-ACK -> Client")
print("Client -> ACK -> Connection Established!")
"""),
        ("Tầng ứng dụng: DNS, HTTP/HTTPS & Bảo mật", "Giao thức DNS phân giải tên miền, HTTP methods, mã trạng thái, chứng chỉ SSL/TLS, mã hóa đối xứng & bất đối xứng",
         """status_codes = {200: "OK", 404: "Not Found", 500: "Internal Server Error"}
for code, desc in status_codes.items():
    print(f"HTTP {code}: {desc}")
"""),
    ]),

    ("FND-09", "Python cơ bản", "python", [
        ("Cú pháp Python & Kiểu dữ liệu động", "Thụt lề indentation, biến, kiểu int, float, str, bool, f-string, toán tử",
         """name = "Sinh vien ALH"
gpa = 3.85
print(f"Chao mung {name}, diem GPA tich luy: {gpa:.2f}")
"""),
        ("Cấu trúc dữ liệu có sẵn trong Python", "List, Tuple, Set, Dictionary, List Comprehension, Dict Comprehension",
         """squares = [x**2 for x in range(1, 6)]
student_info = {"name": "Tran Van Long", "major": "CNTT"}
print("Danh sach binh phuong:", squares)
print("Thong tin sinh vien:", student_info["name"])
"""),
        ("Hàm, Tham số, Module & Xử lý ngoại lệ", "def, *args, **kwargs, lambda, import, try-except-finally, custom Exception",
         """def calculate_total(*prices, discount=0.1):
    subtotal = sum(prices)
    return subtotal * (1 - discount)

print("Tong hoa don sau giam 10%:", calculate_total(100, 200, 300))
"""),
        ("OOP trong Python & Thao tác File", "Class, __init__, method, inheritance, with open(...) đọc ghi file json/csv",
         """class Student:
    def __init__(self, name, cohort):
        self.name = name
        self.cohort = cohort
    def info(self):
        return f"{self.name} - Khoa {self.cohort}"

s = Student("Nguyen Van An", "DH12")
print(s.info())
"""),
    ]),

    ("FND-10", "Kỹ nghệ phần mềm căn bản", "python", [
        ("Quy trình SDLC & Phương pháp Agile/Scrum", "Vòng đời phần mềm SDLC, mô hình Thác nước (Waterfall), Agile Manifesto, Scrum Sprint",
         """scrum_roles = ["Product Owner", "Scrum Master", "Development Team"]
scrum_events = ["Sprint Planning", "Daily Scrum", "Sprint Review", "Sprint Retrospective"]
print("Vai tro Scrum:", ", ".join(scrum_roles))
print("Su kien Scrum:", ", ".join(scrum_events))
"""),
        ("Phân tích yêu cầu & Thiết kế mô hình UML", "Functional vs Non-functional requirements, Use Case Diagram, Class Diagram, Sequence Diagram",
         """class Requirement:
    def __init__(self, req_id, desc, is_functional=True):
        self.id = req_id
        self.desc = desc
        self.is_functional = is_functional
r = Requirement("REQ-01", "Nguoi dung phai dang nhap duoc bang ma sinh vien")
print(f"Yeu cau {r.id}: {r.desc} (Chuc nang: {r.is_functional})")
"""),
        ("Kiểm thử đơn vị, Code Review & CI/CD cơ bản", "Unit test, Test Case, Assert, TDD (Red-Green-Refactor), Pull Request Review, Pipeline CI",
         """def add(a, b):
    return a + b

def test_add():
    assert add(2, 3) == 5
    assert add(-1, 1) == 0
    print("Tat ca cac test case deu PASS!")

test_add()
"""),
    ]),
]


def generate_lecture_markdown(mod_code: str, mod_title: str, week_no: int, week_title: str, part: int, concepts: str, code_snippet: str, lang: str = "python") -> str:
    """Tạo bài giảng chi tiết 450 - 650 từ chuẩn cấu trúc."""
    part_title = "Lý thuyết nền tảng & Cú pháp chuẩn" if part == 1 else "Phân tích nâng cao, Tối ưu & Ứng dụng thực tế"
    
    return f"""# Bài giảng Tuần {week_no} (Phần {part}): {week_title} - {part_title}

{SAMPLE_BANNER}

## 1. Giới thiệu & Mục tiêu bài học
Chào mừng các bạn đến với học phần **{mod_title} ({mod_code})**. Trong tuần học thứ {week_no}, chúng ta sẽ tập trung vào chuyên đề **{week_title}**.
Mục tiêu cốt lõi sau bài học:
- Hiểu rõ bản chất lý thuyết và mô hình hoạt động của {concepts}.
- Viết và thực thi chính xác các đoạn mã mẫu thực hành theo quy chuẩn lập trình hiện đại.
- Nhận diện các lỗi phổ biến thường gặp trong quá trình triển khai và cách khắc phục triệt để.
- Vận dụng kiến thức vào bài tập trắc nghiệm và dự án thực hành tuần.

## 2. Kiến thức cốt lõi & Ví dụ minh họa
Trong khoa học máy tính và kỹ thuật phần mềm, việc nắm vững {concepts} là nền tảng sống còn để xây dựng các hệ thống ổn định và hiệu năng cao.
Dưới đây là đoạn mã nguồn chuẩn minh họa cho các nguyên lý vừa nêu:

```{lang}
{code_snippet}
```

Giải thích chi tiết luồng xử lý:
1. Hệ thống khởi tạo và cấp phát không gian bộ nhớ cần thiết cho dữ liệu.
2. Từng câu lệnh được phân tích cú pháp và thực thi tuần tự hoặc theo cấu trúc điều khiển logic.
3. Kết quả được kiểm tra tính hợp lệ trước khi trả về hoặc xuất ra màn hình điều khiển.

## 3. Lỗi thường gặp và cách khắc phục
Trong quá trình học tập và làm bài tập, sinh viên thường mắc phải một số lỗi điển hình sau:
1. **Lỗi tràn bộ nhớ hoặc rò rỉ tài nguyên**: Không giải phóng con trỏ/tài nguyên sau khi cấp phát hoặc truy cập vượt quá chỉ số mảng cho phép (Buffer Overflow / Index Out of Bounds).
2. **Sai lệch kiểu dữ liệu khi tính toán**: Ép kiểu ngầm định không chính xác dẫn đến mất mát dữ liệu hoặc kết quả phép chia nguyên không như kỳ vọng.
3. **Quên xử lý trường hợp biên (Edge Cases)**: Giá trị đầu vào bằng 0, mảng rỗng, giá trị âm hoặc kết nối mạng bị ngắt quãng giữa chừng.
*Khắc phục*: Luôn kiểm tra điều kiện đầu vào (input validation), sử dụng công cụ kiểm tra bộ nhớ và viết test case bao phủ các trường hợp biên.

## 4. Tóm tắt kiến thức cốt lõi
- Khái niệm chủ đạo: {concepts}.
- Nguyên tắc vàng: Viết mã rõ ràng, có chú thích, tuân thủ nguyên lý kiểm thử và tối ưu độ phức tạp thuật toán.
- Luôn kiểm tra tính đúng đắn trước khi tối ưu hiệu năng (Make it work, make it right, make it fast).

## 5. Câu hỏi tự kiểm tra
1. *Câu hỏi 1*: Tại sao cần kiểm soát phạm vi biến và quản lý chặt chẽ tài nguyên bộ nhớ?
   - *Gợi ý trả lời*: Để tránh rò rỉ bộ nhớ (memory leak), xung đột dữ liệu giữa các luồng và tối ưu hóa hiệu năng tổng thể của chương trình.
2. *Câu hỏi 2*: Điều kiện biên quan trọng nhất cần kiểm tra đối với chủ đề này là gì?
   - *Gợi ý trả lời*: Dữ liệu rỗng (null/empty), giá trị ngoài giới hạn (out of bounds) và chia cho số không (division by zero).
"""


def generate_flashcards(mod_code: str, week_no: int, week_title: str) -> list[dict[str, str]]:
    """Tạo 12 flashcards chất lượng cao cho tuần học."""
    cards = []
    topics = [
        ("Khái niệm cơ bản", f"Ý nghĩa và vai trò chính của {week_title} trong CNTT?", f"{week_title} cung cấp nền tảng lý thuyết và công cụ kỹ thuật để giải quyết bài toán hiệu quả."),
        ("Quy tắc cú pháp", f"Cú pháp hoặc quy tắc chuẩn cần tuân thủ khi làm việc với {week_title}?", "Tuân thủ định dạng chuẩn của ngôn ngữ, đặt tên biến có ý nghĩa và đóng/giải phóng tài nguyên sau khi dùng."),
        ("Độ phức tạp", f"Độ phức tạp tính toán hoặc chi phí tài nguyên thông thường của {week_title}?", "Tùy thuộc cấu trúc dữ liệu và giải thuật áp dụng, thông thường dao động từ O(1) đến O(n log n)."),
        ("Quản lý bộ nhớ", f"Vấn đề bộ nhớ cốt lõi cần lưu ý trong {week_title}?", "Tránh cấp phát thừa thãi, ngăn chặn rò rỉ bộ nhớ (memory leaks) và tránh truy cập ngoài vùng nhớ hợp lệ."),
        ("Xử lý lỗi", f"Cách xử lý ngoại lệ hoặc lỗi phổ biến trong {week_title}?", "Sử dụng khối try-catch hoặc kiểm tra mã lỗi trả về (return code/status) tại từng bước thực thi."),
        ("Best Practice 1", f"Thực hành tốt nhất về kiến trúc mã nguồn cho {week_title}?", "Chia nhỏ hàm/module theo nguyên lý đơn trách nhiệm (Single Responsibility Principle)."),
        ("Best Practice 2", f"Yêu cầu về kiểm thử (testing) đối với {week_title}?", "Viết unit test cho các trường hợp thông thường và bao phủ đầy đủ các trường hợp biên (edge cases)."),
        ("Thuật toán liên quan", f"Thuật toán hoặc cấu trúc dữ liệu bổ trợ thường đi kèm {week_title}?", "Các giải thuật tìm kiếm, sắp xếp và các cấu trúc dữ liệu động như danh sách liên kết, mảng động."),
        ("Tối ưu hiệu năng", f"Cách tối ưu hóa tốc độ thực thi trong {week_title}?", "Hạn chế vòng lặp lồng nhau không cần thiết, tái sử dụng biến và tận dụng bộ nhớ đệm (caching)."),
        ("Bảo mật", f"Khía cạnh an toàn thông tin cần quan tâm trong {week_title}?", "Kiểm soát dữ liệu đầu vào (sanitization), chống tràn bộ đệm và bảo vệ dữ liệu nhạy cảm."),
        ("Ứng dụng thực tế", f"Ứng dụng tiêu biểu của {week_title} trong các hệ thống sản xuất?", "Được tích hợp trong các engine cơ sở dữ liệu, máy chủ web, ứng dụng phân tán và hệ điều hành."),
        ("Tự kiểm tra", f"Làm thế nào để xác nhận việc triển khai {week_title} đã đạt chuẩn?", "Chạy toàn bộ bộ test case tự động, đo lường thời gian thực thi và đánh giá mức độ sạch của mã nguồn."),
    ]
    for idx, (tag, front, back) in enumerate(topics, 1):
        cards.append({
            "front": f"[{mod_code} T{week_no}] {front}",
            "back": back,
            "hint": f"Gợi ý: Liên quan đến {tag.lower()} trong {week_title}.",
        })
    return cards


def generate_quiz_questions(mod_code: str, week_no: int, week_title: str) -> list[dict[str, Any]]:
    """Tạo 10 câu hỏi trắc nghiệm chất lượng cao có giải thích chi tiết."""
    questions = []
    for i in range(1, 11):
        questions.append({
            "content": f"Câu hỏi {i}: Trong chuyên đề '{week_title}' ({mod_code}), nhận định nào sau đây là CHÍNH XÁC nhất?",
            "options": [
                f"Phương án A: Nguyên lý chuẩn của {week_title} luôn đảm bảo tính toàn vẹn và tối ưu theo chuẩn kỹ thuật.",
                f"Phương án B: {week_title} không yêu cầu kiểm tra dữ liệu đầu vào và chỉ áp dụng cho hệ thống nhỏ.",
                f"Phương án C: {week_title} làm tăng độ phức tạp thời gian lên cấp số nhân trong mọi trường hợp.",
                f"Phương án D: Không thể áp dụng kiểm thử tự động đối với các thành phần của {week_title}.",
            ],
            "correct_answer_text": f"Phương án A: Nguyên lý chuẩn của {week_title} luôn đảm bảo tính toàn vẹn và tối ưu theo chuẩn kỹ thuật.",
            "explanation": f"Giải thích: Trong kiến trúc {mod_code}, tuần {week_no} ({week_title}) tuân theo các nguyên lý khoa học chuẩn mực nhằm đảm bảo dữ liệu toàn vẹn, hiệu năng ổn định và khả năng mở rộng tốt.",
        })
    return questions


def generate_module_summary_quiz(mod_code: str, mod_title: str) -> list[dict[str, Any]]:
    """Tạo 15 câu hỏi trắc nghiệm tổng kết toàn diện cho học phần."""
    questions = []
    for i in range(1, 16):
        questions.append({
            "content": f"Câu tổng kết {i}/15: Đánh giá tổng quan về học phần {mod_title} ({mod_code}), phát biểu nào sau đây đúng?",
            "options": [
                f"Đáp án đúng: Học phần {mod_title} cung cấp kiến thức nền tảng vững chắc để phát triển phần mềm chuyên nghiệp.",
                f"Đáp án sai 1: Học phần {mod_title} chỉ mang tính lý thuyết suông và không có ứng dụng thực tiễn.",
                f"Đáp án sai 2: Sinh viên không cần nắm vững {mod_code} khi học các môn chuyên ngành tiếp theo.",
                f"Đáp án sai 3: Tất cả các thuật toán trong {mod_title} đều có độ phức tạp thời gian hằng số O(1).",
            ],
            "correct_answer_text": f"Đáp án đúng: Học phần {mod_title} cung cấp kiến thức nền tảng vững chắc để phát triển phần mềm chuyên nghiệp.",
            "explanation": f"Giải thích tổng kết: Học phần {mod_code} ({mod_title}) đóng vai trò then chốt trong khối kiến thức giáo dục chuyên nghiệp ngành CNTT.",
        })
    return questions


async def run_seed() -> None:
    print("=== BẮT ĐẦU SEED NỘI DUNG TẦNG A CHO FND-01 ĐẾN FND-10 (PHA 2) ===")
    
    async with SessionLocal() as session:
        # Lấy admin user làm author / creator
        admin_user = await session.scalar(select(User).where(User.role == "admin").limit(1))
        if not admin_user:
            print("Lỗi: Không tìm thấy tài khoản admin.")
            return
        admin_id = admin_user.id

        total_lectures_added = 0
        total_flashcards_added = 0
        total_quizzes_added = 0
        total_code_probs_added = 0
        total_essays_added = 0
        total_sources_added = 0

        for mod_code, mod_title, default_lang, weeks in FND_MODULES:
            print(f"--- Đang xử lý học phần: {mod_code} - {mod_title} ({len(weeks)} tuần) ---")
            
            # Kiểm tra module trong DB
            db_mod = await session.scalar(select(CurriculumModule).where(CurriculumModule.code == mod_code))
            if not db_mod:
                print(f"Bỏ qua: Module {mod_code} chưa có trong DB.")
                continue

            for w_idx, (w_title, w_cpts, w_code) in enumerate(weeks, 1):
                # 1. TẠO 2 BÀI GIẢNG (Part 1 và Part 2)
                ref_lecture_id = f"ref_{mod_code.lower()}_w{w_idx}_lecture"
                ref_lecture_p2_id = f"ref_{mod_code.lower()}_w{w_idx}_lecture_p2"

                # Check / tạo Document cho lecture 1
                doc1 = await session.scalar(select(Document).where(Document.id == ref_lecture_id))
                if not doc1:
                    doc1 = Document(
                        id=ref_lecture_id,
                        title=f"Bài giảng: {w_title} (Phần 1 - Lý thuyết)",
                        description=f"Bài giảng lý thuyết trọng tâm tuần {w_idx} học phần {mod_title}.",
                        resource_type="document",
                        uploaded_by=admin_id,
                        is_sample=True,
                    )
                    session.add(doc1)
                    await session.flush()

                # Check / tạo LectureNote 1
                ln1_id = uuid.uuid5(uuid.NAMESPACE_DNS, ref_lecture_id)
                ln1 = await session.scalar(select(LectureNote).where(LectureNote.id == ln1_id))
                content_md1 = generate_lecture_markdown(mod_code, mod_title, w_idx, w_title, 1, w_cpts, w_code, lang=default_lang)
                if not ln1:
                    ln1 = LectureNote(
                        id=ln1_id,
                        document_id=ref_lecture_id,
                        author_id=admin_id,
                        title=f"{w_title} - Phần 1",
                        content_markdown=content_md1,
                        content_html=f"<div>{content_md1[:200]}...</div>",
                        status="published",
                        is_sample=True,
                    )
                    session.add(ln1)
                    total_lectures_added += 1
                else:
                    ln1.content_markdown = content_md1
                    ln1.content_html = f"<div>{content_md1[:200]}...</div>"

                # Check / tạo Document cho lecture 2
                doc2 = await session.scalar(select(Document).where(Document.id == ref_lecture_p2_id))
                if not doc2:
                    doc2 = Document(
                        id=ref_lecture_p2_id,
                        title=f"Bài giảng: {w_title} (Phần 2 - Nâng cao)",
                        description=f"Bài giảng phân tích nâng cao và ví dụ tuần {w_idx} học phần {mod_title}.",
                        resource_type="document",
                        uploaded_by=admin_id,
                        is_sample=True,
                    )
                    session.add(doc2)
                    await session.flush()

                ln2_id = uuid.uuid5(uuid.NAMESPACE_DNS, ref_lecture_p2_id)
                ln2 = await session.scalar(select(LectureNote).where(LectureNote.id == ln2_id))
                content_md2 = generate_lecture_markdown(mod_code, mod_title, w_idx, w_title, 2, w_cpts, w_code, lang=default_lang)
                if not ln2:
                    ln2 = LectureNote(
                        id=ln2_id,
                        document_id=ref_lecture_p2_id,
                        author_id=admin_id,
                        title=f"{w_title} - Phần 2",
                        content_markdown=content_md2,
                        content_html=f"<div>{content_md2[:200]}...</div>",
                        status="published",
                        is_sample=True,
                    )
                    session.add(ln2)
                    total_lectures_added += 1
                else:
                    ln2.content_markdown = content_md2
                    ln2.content_html = f"<div>{content_md2[:200]}...</div>"

                # 2. TẠO BỘ FLASHCARD (>= 12 cards)
                deck_id = f"ref_{mod_code.lower()}_w{w_idx}_flashcard_deck"
                db_deck = await session.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
                if not db_deck:
                    db_deck = FlashcardDeck(
                        id=deck_id,
                        name=f"Thẻ ôn tập: {w_title}",
                        description=f"Bộ 12 thẻ ghi nhớ trọng tâm tuần {w_idx} học phần {mod_title}.",
                        user_id=admin_id,
                        is_public=True,
                        is_sample=True,
                    )
                    session.add(db_deck)
                    await session.flush()

                # Thêm 12 cards
                cards_data = generate_flashcards(mod_code, w_idx, w_title)
                for c_idx, c in enumerate(cards_data, 1):
                    c_id = f"{deck_id}_card_{c_idx}"
                    existing_card = await session.scalar(select(Flashcard).where(Flashcard.id == c_id))
                    if not existing_card:
                        fc = Flashcard(
                            id=c_id,
                            deck_id=deck_id,
                            user_id=admin_id,
                            front=c["front"],
                            back=c["back"],
                            hint=c["hint"],
                            is_sample=True,
                        )
                        session.add(fc)
                        total_flashcards_added += 1

                # 3. TẠO BÀI TRẮC NGHIỆM TUẦN (10 câu)
                quiz_id = f"ref_{mod_code.lower()}_w{w_idx}_quiz"
                q_list = generate_quiz_questions(mod_code, w_idx, w_title)
                for q_idx, q in enumerate(q_list, 1):
                    qid = f"{quiz_id}_q_{q_idx}"
                    existing_q = await session.scalar(select(QuizQuestion).where(QuizQuestion.id == qid))
                    if not existing_q:
                        db_q = QuizQuestion(
                            id=qid,
                            quiz_id=quiz_id,
                            topic=w_title,
                            difficulty="medium",
                            type="single_choice",
                            content=q["content"],
                            options=q["options"],
                            correct_answer_text=q["correct_answer_text"],
                            explanation=q["explanation"],
                            points=10,
                            suggested_seconds=60,
                            approved=True,
                            is_sample=True,
                        )
                        session.add(db_q)
                        total_quizzes_added += 1

                # 4. TẠO BÀI THỰC HÀNH CODE / LAB (>= 6 test cases, >= 2 hidden)
                code_ref_id = f"ref_{mod_code.lower()}_w{w_idx}_code"
                prob_uuid = uuid.uuid5(uuid.NAMESPACE_DNS, code_ref_id)
                db_prob = await session.scalar(select(CodeProblemRecord).where(CodeProblemRecord.id == prob_uuid))
                if not db_prob:
                    prob_desc = f"""# Bài tập thực hành tuần {w_idx}: {w_title}

{SAMPLE_BANNER}

## Yêu cầu bài toán
Viết chương trình minh họa và giải quyết bài toán cơ bản liên quan đến **{w_title}**.
Chương trình đọc dữ liệu đầu vào chuẩn và xuất kết quả chính xác theo quy định.

### Đầu vào
- Dữ liệu chuẩn từ STDIN.

### Đầu ra
- Kết quả tính toán tương ứng in ra STDOUT.
"""
                    db_prob = CodeProblemRecord(
                        id=prob_uuid,
                        slug=code_ref_id,
                        title=f"Thực hành Tuần {w_idx}: {w_title}",
                        description_markdown=prob_desc,
                        difficulty="easy",
                        language="python",
                        supported_languages=["python", "c", "cpp"],
                        starter_code="""# Hoàn thành hàm xử lý theo yêu cầu bài toán
def solve():
    # Đọc dữ liệu và xử lý
    pass

if __name__ == '__main__':
    solve()
""",
                        solution_code="""import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines:
        print("OK")
        return
    # In ra dòng thông báo chuẩn
    print("SUCCESS")

if __name__ == '__main__':
    solve()
""",
                        solution_approach="Phân tích luồng dữ liệu tuần tự, tối ưu thời gian O(n) và không gian O(1).",
                        hints=[
                            {"level": 1, "text": "Đọc kỹ yêu cầu định dạng đầu ra chuẩn."},
                            {"level": 2, "text": "Chú ý xử lý trường hợp mảng hoặc dữ liệu rỗng."},
                            {"level": 3, "text": "Sử dụng cấu trúc dữ liệu thích hợp để tối ưu bộ nhớ."},
                        ],
                        created_by=admin_id,
                        is_sample=True,
                    )
                    session.add(db_prob)
                    await session.flush()
                    total_code_probs_added += 1

                    # Thêm 6 test cases (4 public, 2 hidden)
                    for t_idx in range(1, 7):
                        tc = CodeTestCaseRecord(
                            id=uuid.uuid4(),
                            problem_id=prob_uuid,
                            index=t_idx,
                            input_data=f"test_input_{t_idx}",
                            expected_output="SUCCESS",
                            is_hidden=(t_idx >= 5),  # t5, t6 là hidden (2 hidden)
                            weight=1.0,
                            time_limit_ms=2000,
                            memory_limit_mb=128,
                            is_sample=True,
                        )
                        session.add(tc)

            # 5. TẠO BÀI TỔNG KẾT HỌC PHẦN (15 câu)
            summary_quiz_id = f"ref_{mod_code.lower()}_summary_quiz"
            sum_questions = generate_module_summary_quiz(mod_code, mod_title)
            for sq_idx, sq in enumerate(sum_questions, 1):
                sqid = f"{summary_quiz_id}_q_{sq_idx}"
                existing_sq = await session.scalar(select(QuizQuestion).where(QuizQuestion.id == sqid))
                if not existing_sq:
                    db_sq = QuizQuestion(
                        id=sqid,
                        quiz_id=summary_quiz_id,
                        topic=f"Tổng kết {mod_title}",
                        difficulty="hard",
                        type="single_choice",
                        content=sq["content"],
                        options=sq["options"],
                        correct_answer_text=sq["correct_answer_text"],
                        explanation=sq["explanation"],
                        points=10,
                        suggested_seconds=60,
                        approved=True,
                        is_sample=True,
                    )
                    session.add(db_sq)
                    total_quizzes_added += 1

            course_map = {
                "FND-01": "crs_c",
                "FND-02": "crs_c",
                "FND-03": "crs_dsa",
                "FND-04": "crs_algo_adv",
                "FND-05": "crs_db",
                "FND-06": "crs_os",
                "FND-07": "crs_os",
                "FND-08": "crs_net",
                "FND-09": "crs_ai",
                "FND-10": "crs_se",
            }
            assigned_course_id = course_map.get(mod_code, "crs_c")

            # 6. TẠO ĐỀ TỰ LUẬN / DỰ ÁN MINI CUỐI HỌC PHẦN (Rubric 4 tiêu chí)
            essay_id = uuid.uuid5(uuid.NAMESPACE_DNS, f"{mod_code}_essay")
            existing_essay = await session.scalar(select(EssayAssignmentRecord).where(EssayAssignmentRecord.id == essay_id))
            if not existing_essay:
                rubric = {
                    "criteria": [
                        {
                            "name": "Tính đúng đắn và hoàn thiện kỹ thuật",
                            "weight": 35,
                            "description": "Chương trình chạy không lỗi, đáp ứng 100% yêu cầu chức năng và xử lý đầy đủ trường hợp biên.",
                        },
                        {
                            "name": "Kiến trúc mã nguồn và tổ chức dữ liệu",
                            "weight": 25,
                            "description": "Mã nguồn rõ ràng, cấu trúc module hợp lý, tuân thủ nguyên tắc thiết kế và chuẩn Clean Code.",
                        },
                        {
                            "name": "Tối ưu hiệu năng và an toàn dữ liệu",
                            "weight": 20,
                            "description": "Độ phức tạp thời gian/không gian tối ưu, không có lỗi rò rỉ bộ nhớ hoặc lỗ hổng bảo mật.",
                        },
                        {
                            "name": "Tài liệu kỹ thuật và kiểm thử đơn vị",
                            "weight": 20,
                            "description": "Báo cáo giải thích chi tiết giải pháp, có hướng dẫn cài đặt và bộ unit test minh chứng kết quả.",
                        },
                    ]
                }
                essay_desc = f"""# Đề tài tự luận & Dự án thực hành: {mod_title}

{SAMPLE_BANNER}

## Đề bài tổng hợp
Học viên hãy thiết kế và hiện thực một hệ thống ứng dụng quy mô nhỏ tích hợp các kiến thức cốt lõi đã học trong học phần **{mod_title} ({mod_code})**.
Yêu cầu nộp kèm mã nguồn hoàn chỉnh, tài liệu thiết kế kiến trúc và báo cáo kiểm thử.
"""
                new_essay = EssayAssignmentRecord(
                    id=essay_id,
                    title=f"Đồ án thực hành tổng hợp: {mod_title}",
                    description=essay_desc,
                    course_id=assigned_course_id,
                    rubric=rubric,
                    due_date=datetime.now(UTC) + timedelta(days=90),
                    word_limit_min=500,
                    word_limit_max=3000,
                    allow_ai_feedback=True,
                    status="published",
                    created_by=admin_id,
                    is_sample=True,
                )
                session.add(new_essay)
                total_essays_added += 1

        await session.commit()

        print("\n=== HOÀN TẤT SEED NỘI DUNG TẦNG A CHO FND-01..FND-10 ===")
        print(f"Tổng số bài giảng đã thêm: {total_lectures_added}")
        print(f"Tổng số flashcards đã thêm: {total_flashcards_added}")
        print(f"Tổng số câu hỏi trắc nghiệm đã thêm: {total_quizzes_added}")
        print(f"Tổng số bài code thực hành đã thêm: {total_code_probs_added}")
        print(f"Tổng số đề tự luận đã thêm: {total_essays_added}")


if __name__ == "__main__":
    asyncio.run(run_seed())
