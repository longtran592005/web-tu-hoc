"""Tạo tệp seed_data/curriculum/tracks.yaml chuẩn hóa cho 12 lĩnh vực và toàn bộ học phần."""

import sys
import yaml
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "seed_data" / "curriculum" / "tracks.yaml"

# 10 Foundation Modules
FOUNDATION_MODULES = [
    {
        "code": "FND-01",
        "title": "Nhập môn lập trình C/C++",
        "isShared": True,
        "description": "Nền tảng tư duy giải thuật và lập trình cơ bản bằng ngôn ngữ C/C++ cho sinh viên ngành CNTT.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Giới thiệu lập trình, Biến & Kiểu dữ liệu cơ bản",
                "objectives": [
                    "Hiểu quy trình dịch mã nguồn C/C++ sang mã máy",
                    "Nắm vững các kiểu dữ liệu nguyên thủy: int, float, double, char, bool",
                    "Khai báo biến, hằng số và quy tắc đặt tên chuẩn",
                ],
                "conceptIds": ["cpt_fnd_c_intro", "cpt_fnd_c_variables", "cpt_fnd_c_datatypes"],
            },
            {
                "weekNo": 2,
                "title": "Nhập xuất dữ liệu chuẩn & Toán tử",
                "objectives": [
                    "Sử dụng thành thạo scanf/printf trong C và cin/cout trong C++",
                    "Hiểu các toán tử số học, quan hệ, logic và toán tử gán",
                    "Nắm cơ chế ép kiểu ngầm định và tường minh",
                ],
                "conceptIds": ["cpt_fnd_c_io", "cpt_fnd_c_operators", "cpt_fnd_c_expressions"],
            },
            {
                "weekNo": 3,
                "title": "Cấu trúc điều khiển & Rẽ nhánh",
                "objectives": [
                    "Áp dụng câu lệnh if, if-else, if lồng nhau để xử lý điều kiện",
                    "Sử dụng switch-case và toán tử ba ngôi tối ưu",
                    "Xử lý các bài toán phân nhánh logic phức tạp",
                ],
                "conceptIds": ["cpt_fnd_c_ifelse", "cpt_fnd_c_switch", "cpt_fnd_c_boolean"],
            },
            {
                "weekNo": 4,
                "title": "Vòng lặp & Cấu trúc lặp lồng nhau",
                "objectives": [
                    "Làm chủ vòng lặp for, while, do-while",
                    "Sử dụng lệnh điều khiển break, continue hiệu quả",
                    "Xây dựng thuật toán lặp lồng nhau vẽ hình và tính toán dãy số",
                ],
                "conceptIds": ["cpt_fnd_c_for", "cpt_fnd_c_while", "cpt_fnd_c_nested_loops"],
            },
            {
                "weekNo": 5,
                "title": "Hàm, Tham số, Phạm vi biến & Đệ quy nhập môn",
                "objectives": [
                    "Tổ chức mã nguồn thành các hàm mô-đun hóa độc lập",
                    "Phân biệt truyền tham trị (by value) và truyền tham chiếu (by reference)",
                    "Hiểu cơ chế Call Stack và giải thuật đệ quy cơ bản",
                ],
                "conceptIds": ["cpt_fnd_c_functions", "cpt_fnd_c_scope", "cpt_fnd_c_recursion"],
            },
            {
                "weekNo": 6,
                "title": "Mảng, Chuỗi ký tự & Con trỏ cơ bản",
                "objectives": [
                    "Thao tác mảng 1 chiều, 2 chiều (ma trận)",
                    "Xử lý chuỗi ký tự C-string và std::string",
                    "Hiểu bản chất địa chỉ ô nhớ và con trỏ cơ bản",
                ],
                "conceptIds": ["cpt_fnd_c_arrays", "cpt_fnd_c_strings", "cpt_fnd_c_pointers_basic"],
            },
        ],
    },
    {
        "code": "FND-02",
        "title": "Lập trình C/C++ nâng cao & OOP",
        "isShared": True,
        "description": "Kỹ thuật quản lý bộ nhớ động, cấu trúc dữ liệu tự tạo, thư viện C++ STL và lập trình hướng đối tượng.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Con trỏ nâng cao, Cấp phát động & Quản lý bộ nhớ",
                "objectives": [
                    "Sử dụng malloc, calloc, realloc, free và toán tử new/delete",
                    "Nhận biết và phòng ngừa memory leak, dangling pointer",
                    "Thao tác số học con trỏ và mảng con trỏ",
                ],
                "conceptIds": ["cpt_fnd_c_dynmem", "cpt_fnd_c_memory_leak", "cpt_fnd_c_ptr_arithmetic"],
            },
            {
                "weekNo": 2,
                "title": "Kiểu dữ liệu tự định nghĩa & File I/O",
                "objectives": [
                    "Định nghĩa và quản lý struct, union, enum",
                    "Đọc ghi tệp văn bản (text file) và tệp nhị phân (binary file)",
                    "Quản lý luồng tệp ifstream, ofstream",
                ],
                "conceptIds": ["cpt_fnd_c_struct", "cpt_fnd_c_file_io", "cpt_fnd_c_binary_files"],
            },
            {
                "weekNo": 3,
                "title": "Con trỏ hàm & Thư viện chuẩn C++ STL",
                "objectives": [
                    "Sử dụng con trỏ hàm làm callback và comparator",
                    "Làm chủ container std::vector, std::map, std::set",
                    "Áp dụng các thuật toán STL: sort, binary_search, find",
                ],
                "conceptIds": ["cpt_fnd_c_func_ptr", "cpt_fnd_cpp_stl_vector", "cpt_fnd_cpp_stl_map"],
            },
            {
                "weekNo": 4,
                "title": "Lập trình hướng đối tượng: Class & Kế thừa",
                "objectives": [
                    "Thiết kế lớp với Constructor, Destructor và phạm vi truy cập",
                    "Khai niệm đóng gói (Encapsulation) và Getter/Setter",
                    "Hiện thực kế thừa đơn, đa kế thừa và giải quyết Diamond problem",
                ],
                "conceptIds": ["cpt_fnd_cpp_oop_class", "cpt_fnd_cpp_oop_encapsulation", "cpt_fnd_cpp_oop_inheritance"],
            },
            {
                "weekNo": 5,
                "title": "Đa hình, Abstract Class & Xử lý ngoại lệ",
                "objectives": [
                    "Làm chủ tính đa hình với Virtual functions và vtable",
                    "Thiết kế giao diện bằng Pure virtual functions & Abstract Class",
                    "Xử lý ngoại lệ với try, catch, throw chuẩn C++",
                ],
                "conceptIds": ["cpt_fnd_cpp_oop_polymorphism", "cpt_fnd_cpp_virtual_func", "cpt_fnd_cpp_exceptions"],
            },
        ],
    },
    {
        "code": "FND-03",
        "title": "Cấu trúc dữ liệu & Giải thuật",
        "isShared": True,
        "description": "Nghiên cứu các cấu trúc dữ liệu tuyến tính và phi tuyến tính cốt lõi cùng các thuật toán thiết kế hiệu năng cao.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Độ phức tạp thuật toán (Big-O)",
                "objectives": [
                    "Đánh giá thời gian và không gian thuật toán",
                    "Phân tích tiệm cận Big-O, Big-Omega, Big-Theta",
                    "Tối ưu các vòng lặp và đệ quy",
                ],
                "conceptIds": ["cpt_fnd_algo_complexity", "cpt_fnd_algo_big_o", "cpt_fnd_algo_recurrence"],
            },
            {
                "weekNo": 2,
                "title": "Mảng động & Danh sách liên kết",
                "objectives": [
                    "Cơ chế tự co giãn của mảng động",
                    "Cài đặt danh sách liên kết đơn, danh sách liên kết đôi",
                    "Thao tác thêm, xóa, đảo ngược danh sách liên kết",
                ],
                "conceptIds": ["cpt_fnd_ds_dynamic_array", "cpt_fnd_ds_singly_linked_list", "cpt_fnd_ds_doubly_linked_list"],
            },
            {
                "weekNo": 3,
                "title": "Ngăn xếp (Stack) & Hàng đợi (Queue)",
                "objectives": [
                    "Nguyên lý LIFO của Stack và ứng dụng kiểm tra dấu ngoặc, biến đổi biểu thức",
                    "Nguyên lý FIFO của Queue, Queue vòng và Deque",
                    "Ứng dụng hàng đợi trong lập lịch và đệm dữ liệu",
                ],
                "conceptIds": ["cpt_fnd_ds_stack", "cpt_fnd_ds_queue", "cpt_fnd_ds_deque"],
            },
            {
                "weekNo": 4,
                "title": "Cây nhị phân, BST & Cây cân bằng AVL",
                "objectives": [
                    "Duyệt cây nhị phân: Preorder, Inorder, Postorder, Level-order",
                    "Cài đặt cây tìm kiếm nhị phân (Binary Search Tree)",
                    "Hiểu cơ chế xoay cây duy trì cân bằng của cây AVL",
                ],
                "conceptIds": ["cpt_fnd_ds_binary_tree", "cpt_fnd_ds_bst", "cpt_fnd_ds_avl_tree"],
            },
            {
                "weekNo": 5,
                "title": "Heap, Priority Queue & Bảng băm",
                "objectives": [
                    "Cấu trúc Min Heap, Max Heap và Heapify",
                    "Cài đặt Hàng đợi ưu tiên (Priority Queue)",
                    "Bảng băm (Hash Table) và xử lý đụng độ (Chaining, Open Addressing)",
                ],
                "conceptIds": ["cpt_fnd_ds_heap", "cpt_fnd_ds_priority_queue", "cpt_fnd_ds_hash_table"],
            },
            {
                "weekNo": 6,
                "title": "Thuật toán sắp xếp & Tìm kiếm",
                "objectives": [
                    "So sánh thuật toán sắp xếp O(N^2) và O(N log N)",
                    "Cài đặt QuickSort, MergeSort và HeapSort",
                    "Tìm kiếm nhị phân và các biến thể tìm kiếm cận trên/cận dưới",
                ],
                "conceptIds": ["cpt_fnd_algo_sorting", "cpt_fnd_algo_quicksort", "cpt_fnd_algo_binary_search"],
            },
            {
                "weekNo": 7,
                "title": "Lý thuyết đồ thị & Thuật toán duyệt",
                "objectives": [
                    "Biểu diễn đồ thị bằng ma trận kề và danh sách kề",
                    "Thuật toán duyệt theo chiều rộng (BFS) và chiều sâu (DFS)",
                    "Tìm đường đi ngắn nhất với thuật toán Dijkstra",
                ],
                "conceptIds": ["cpt_fnd_graph_rep", "cpt_fnd_graph_bfs_dfs", "cpt_fnd_graph_dijkstra"],
            },
            {
                "weekNo": 8,
                "title": "Quy hoạch động nhập môn",
                "objectives": [
                    "Nhận biết bài toán con gối nhau và cấu trúc con tối ưu",
                    "Áp dụng phương pháp nhớ (Memoization - Top-down)",
                    "Áp dụng phương pháp bảng (Tabulation - Bottom-up)",
                ],
                "conceptIds": ["cpt_fnd_dp_intro", "cpt_fnd_dp_memoization", "cpt_fnd_dp_knapsack"],
            },
        ],
    },
    {
        "code": "FND-04",
        "title": "Toán cho CNTT",
        "isShared": True,
        "description": "Toán rời rạc, tổ hợp, lý thuyết đồ thị và xác suất ứng dụng trong khoa học máy tính.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Logic mệnh đề & Lý thuyết tập hợp",
                "objectives": ["Bảng chân trị, luật tương đương logic", "Hệ thống chứng minh quy nạp toán học", "Phép toán tập hợp"],
                "conceptIds": ["cpt_fnd_math_logic", "cpt_fnd_math_induction", "cpt_fnd_math_sets"],
            },
            {
                "weekNo": 2,
                "title": "Giải tích tổ hợp & Quy tắc đếm",
                "objectives": ["Quy tắc cộng, quy tắc nhân, nguyên lý bù trừ", "Hoán vị, chỉnh hợp, tổ hợp", "Nguyên lý Dirichlet"],
                "conceptIds": ["cpt_fnd_math_combinatorics", "cpt_fnd_math_permutations", "cpt_fnd_math_pigeonhole"],
            },
            {
                "weekNo": 3,
                "title": "Quan hệ & Lý thuyết đồ thị",
                "objectives": ["Quan hệ tương đương, quan hệ thứ tự", "Đồ thị phẳng, chu trình Euler và Hamilton", "Tô màu đồ thị"],
                "conceptIds": ["cpt_fnd_math_relations", "cpt_fnd_math_graph_euler", "cpt_fnd_math_graph_coloring"],
            },
            {
                "weekNo": 4,
                "title": "Xác suất cơ bản & Số học Modulo",
                "objectives": ["Xác suất có điều kiện, định lý Bayes", "Biến ngẫu nhiên và kỳ vọng", "Số học modulo và thuật toán Euclid"],
                "conceptIds": ["cpt_fnd_math_probability", "cpt_fnd_math_bayes", "cpt_fnd_math_modulo"],
            },
        ],
    },
    {
        "code": "FND-05",
        "title": "Cơ sở dữ liệu & SQL",
        "isShared": True,
        "description": "Mô hình hóa dữ liệu, chuẩn hóa quan hệ và kỹ năng truy vấn, tối ưu hóa SQL.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Mô hình thực thể kết hợp (ER/EER)",
                "objectives": ["Phân tích yêu cầu và vẽ lược đồ ER", "Xác định thực thể, thuộc tính và mối quan hệ", "Khóa chính và khóa ngoại"],
                "conceptIds": ["cpt_fnd_db_er_model", "cpt_fnd_db_keys", "cpt_fnd_db_cardinality"],
            },
            {
                "weekNo": 2,
                "title": "Mô hình quan hệ & Chuẩn hóa dữ liệu",
                "objectives": ["Chuyển đổi sơ đồ ER sang lược đồ quan hệ", "Dạng chuẩn 1NF, 2NF, 3NF và BCNF", "Khắc phục dị thường dữ liệu"],
                "conceptIds": ["cpt_fnd_db_relational_model", "cpt_fnd_db_normalization", "cpt_fnd_db_bcnf"],
            },
            {
                "weekNo": 3,
                "title": "SQL căn bản: DDL & DML",
                "objectives": ["Tạo bảng, sửa đổi cấu trúc (CREATE, ALTER, DROP)", "Thao tác dữ liệu (INSERT, UPDATE, DELETE)", "Truy vấn cơ bản SELECT WHERE"],
                "conceptIds": ["cpt_fnd_db_sql_ddl", "cpt_fnd_db_sql_dml", "cpt_fnd_db_sql_select"],
            },
            {
                "weekNo": 4,
                "title": "SQL nâng cao: JOIN, Subquery & GROUP BY",
                "objectives": ["Inner Join, Left/Right Join, Full Outer Join", "Nhóm dữ liệu với GROUP BY, lọc với HAVING", "Truy vấn con Subquery và CTE"],
                "conceptIds": ["cpt_fnd_db_sql_join", "cpt_fnd_db_sql_aggregate", "cpt_fnd_db_sql_subquery"],
            },
            {
                "weekNo": 5,
                "title": "Index, Tối ưu hóa truy vấn & Giao dịch",
                "objectives": ["B-Tree Index và cách tăng tốc tìm kiếm", "Kế hoạch thực thi EXPLAIN ANALYZE", "Giao dịch ACID và cấp độ cô lập"],
                "conceptIds": ["cpt_fnd_db_indexing", "cpt_fnd_db_query_opt", "cpt_fnd_db_acid_transactions"],
            },
        ],
    },
    {
        "code": "FND-06",
        "title": "Git, Linux & dòng lệnh",
        "isShared": True,
        "description": "Làm chủ môi trường dòng lệnh Linux và kỹ năng quản lý phiên bản mã nguồn với Git.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Dòng lệnh Linux & Quản trị hệ thống cơ bản",
                "objectives": ["Cây thư mục Linux, lệnh điều hướng và quản lý file", "Phân quyền file (chmod, chown)", "Quản lý tiến trình (ps, kill, top)"],
                "conceptIds": ["cpt_fnd_linux_cli", "cpt_fnd_linux_permissions", "cpt_fnd_linux_processes"],
            },
            {
                "weekNo": 2,
                "title": "Git cơ bản: Branching, Merging & Quản lý lịch sử",
                "objectives": ["Lưu đồ làm việc Working Directory, Staging, Repository", "Tạo commit, nhánh (branch), gộp nhánh (merge)", "Giải quyết xung đột (Conflict resolution)"],
                "conceptIds": ["cpt_fnd_git_basics", "cpt_fnd_git_branching", "cpt_fnd_git_merge_conflict"],
            },
            {
                "weekNo": 3,
                "title": "Git Remote, Pull Request & Bash Scripting",
                "objectives": ["Làm việc với GitHub: push, pull, clone, fetch", "Quy trình tạo Pull Request và Review mã nguồn", "Viết script Bash tự động hóa công việc"],
                "conceptIds": ["cpt_fnd_git_remote", "cpt_fnd_git_pull_request", "cpt_fnd_linux_bash_script"],
            },
        ],
    },
    {
        "code": "FND-07",
        "title": "Hệ điều hành",
        "isShared": True,
        "description": "Cơ chế quản lý tiến trình, bộ nhớ, vào ra và đồng bộ trong các hệ điều hành hiện đại.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Tiến trình (Process) & Luồng (Thread)",
                "objectives": ["Cấu trúc tiến trình, PCB, trạng thái tiến trình", "Đa luồng (Multithreading) và chuyển ngữ cảnh", "Giao tiếp liên tiến trình (IPC)"],
                "conceptIds": ["cpt_fnd_os_process", "cpt_fnd_os_thread", "cpt_fnd_os_ipc"],
            },
            {
                "weekNo": 2,
                "title": "Lập lịch CPU & Điều độ tiến trình",
                "objectives": ["Thuật toán FCFS, SJF, Round Robin, Priority", "Thời gian chờ và thời gian hoàn thành", "Lập lịch đa lõi (Multicore scheduling)"],
                "conceptIds": ["cpt_fnd_os_scheduling", "cpt_fnd_os_round_robin", "cpt_fnd_os_multicore"],
            },
            {
                "weekNo": 3,
                "title": "Quản lý bộ nhớ: Phân đoạn, Phân trang & Ảo hóa",
                "objectives": ["Cơ chế phân đoạn (Segmentation) và phân trang (Paging)", "Bảng trang (Page Table) và bộ đệm TLB", "Bộ nhớ ảo (Virtual Memory) và thay thế trang LRU"],
                "conceptIds": ["cpt_fnd_os_memory_mgmt", "cpt_fnd_os_paging_tlb", "cpt_fnd_os_virtual_memory"],
            },
            {
                "weekNo": 4,
                "title": "Đồng bộ tiến trình, Deadlock & Hệ thống tệp",
                "objectives": ["Bài toán miền găng, Mutex và Semaphore", "Bốn điều kiện Deadlock và giải thuật Banker", "Cấu trúc hệ thống tệp và Inode"],
                "conceptIds": ["cpt_fnd_os_sync_mutex", "cpt_fnd_os_deadlock", "cpt_fnd_os_filesystem"],
            },
        ],
    },
    {
        "code": "FND-08",
        "title": "Mạng máy tính căn bản",
        "isShared": True,
        "description": "Các tầng mạng từ vật lý đến ứng dụng theo mô hình TCP/IP, định tuyến và giao thức Internet.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Mô hình mạng OSI 7 tầng & TCP/IP",
                "objectives": ["Các tầng OSI và chức năng đóng gói dữ liệu", "So sánh mô hình OSI và TCP/IP", "Băng thông, độ trễ và mất gói tin"],
                "conceptIds": ["cpt_fnd_net_osi_model", "cpt_fnd_net_tcp_ip_layers", "cpt_fnd_net_packet_switching"],
            },
            {
                "weekNo": 2,
                "title": "Tầng mạng: IP, Subnetting & Định tuyến",
                "objectives": ["Cấu trúc địa chỉ IPv4, mặt nạ mạng Subnet Mask", "Chia mạng con (CIDR và VLSM)", "Giao thức ICMP và lệnh ping/traceroute"],
                "conceptIds": ["cpt_fnd_net_ipv4_addressing", "cpt_fnd_net_subnetting", "cpt_fnd_net_icmp"],
            },
            {
                "weekNo": 3,
                "title": "Tầng giao vận: TCP & UDP",
                "objectives": ["Bắt tay 3 bước TCP (3-way handshake)", "Điều khiển luồng (Flow Control) và tắc nghẽn (Congestion Control)", "Giao thức UDP phi kết nối và ứng dụng"],
                "conceptIds": ["cpt_fnd_net_tcp_handshake", "cpt_fnd_net_tcp_flow_control", "cpt_fnd_net_udp_protocol"],
            },
            {
                "weekNo": 4,
                "title": "Tầng ứng dụng: DNS, HTTP/HTTPS & Bảo mật",
                "objectives": ["Cơ chế phân giải tên miền DNS", "Giao thức HTTP/1.1, HTTP/2 và HTTP/3", "Mã hóa TLS/SSL và bảo mật truyền thông"],
                "conceptIds": ["cpt_fnd_net_dns_resolution", "cpt_fnd_net_http_protocol", "cpt_fnd_net_tls_security"],
            },
        ],
    },
    {
        "code": "FND-09",
        "title": "Python cơ bản",
        "isShared": True,
        "description": "Ngôn ngữ lập trình Python đa năng: kiểu dữ liệu, hàm, cấu trúc dữ liệu và xử lý tệp.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Cú pháp Python & Kiểu dữ liệu động",
                "objectives": ["Biến, kiểu dữ liệu int, float, str, bool", "Nhập xuất input/print, định dạng chuỗi f-string", "Cấu trúc rẽ nhánh if-elif-else"],
                "conceptIds": ["cpt_fnd_py_syntax", "cpt_fnd_py_data_types", "cpt_fnd_py_control_flow"],
            },
            {
                "weekNo": 2,
                "title": "Cấu trúc dữ liệu có sẵn trong Python",
                "objectives": ["Thao tác List, Tuple, Set, Dictionary", "Kỹ thuật List/Dict Comprehension", "Các hàm tích hợp map, filter, zip, enumerate"],
                "conceptIds": ["cpt_fnd_py_collections", "cpt_fnd_py_comprehensions", "cpt_fnd_py_builtins"],
            },
            {
                "weekNo": 3,
                "title": "Hàm, Tham số, Module & Xử lý ngoại lệ",
                "objectives": ["Khai báo hàm def, *args và **kwargs", "Biểu thức Lambda và hàm bậc cao", "Xử lý ngoại lệ try-except-finally"],
                "conceptIds": ["cpt_fnd_py_functions", "cpt_fnd_py_lambda", "cpt_fnd_py_exceptions"],
            },
            {
                "weekNo": 4,
                "title": "OOP trong Python & Thao tác File",
                "objectives": ["Class, Object, Constructor __init__ và self", "Các phương thức đặc biệt (Dunder methods)", "Đọc ghi tệp văn bản và tệp JSON"],
                "conceptIds": ["cpt_fnd_py_oop", "cpt_fnd_py_dunder_methods", "cpt_fnd_py_file_io"],
            },
        ],
    },
    {
        "code": "FND-10",
        "title": "Kỹ nghệ phần mềm căn bản",
        "isShared": True,
        "description": "Quy trình phát triển phần mềm chuyên nghiệp, mô hình Agile/Scrum, thiết kế kiến trúc và kiểm thử.",
        "weeks": [
            {
                "weekNo": 1,
                "title": "Quy trình SDLC & Phương pháp Agile/Scrum",
                "objectives": ["Các pha của vòng đời phát triển phần mềm SDLC", "Nguyên lý Tuyên ngôn Agile và khung làm việc Scrum", "Quản lý User Story, Sprint, Backlog"],
                "conceptIds": ["cpt_fnd_se_sdlc", "cpt_fnd_se_agile_scrum", "cpt_fnd_se_user_stories"],
            },
            {
                "weekNo": 2,
                "title": "Phân tích yêu cầu & Thiết kế mô hình UML",
                "objectives": ["Thu thập và đặc tả yêu cầu chức năng/phi chức năng", "Vẽ sơ đồ Use Case và Activity Diagram", "Thiết kế Class Diagram và Sequence Diagram"],
                "conceptIds": ["cpt_fnd_se_requirements", "cpt_fnd_se_uml_usecase", "cpt_fnd_se_uml_class"],
            },
            {
                "weekNo": 3,
                "title": "Kiểm thử đơn vị, Code Review & CI/CD cơ bản",
                "objectives": ["Viết kiểm thử đơn vị (Unit Test) và đo độ bao phủ (Coverage)", "Văn hóa và quy trình Code Review hiệu quả", "Tự động hóa build và test với Continuous Integration"],
                "conceptIds": ["cpt_fnd_se_unit_testing", "cpt_fnd_se_code_review", "cpt_fnd_se_ci_intro"],
            },
        ],
    },
]

# Specialized modules helper
def make_spec_module(code, title, desc, week_specs):
    weeks = []
    for idx, (w_title, w_objs, w_cpts) in enumerate(week_specs, start=1):
        weeks.append({
            "weekNo": idx,
            "title": w_title,
            "objectives": w_objs,
            "conceptIds": w_cpts,
        })
    return {
        "code": code,
        "title": title,
        "isShared": False,
        "description": desc,
        "weeks": weeks,
    }

SPECIALIZED_MODULES = [
    # WEB modules
    make_spec_module("WEB-01", "HTML/CSS responsive", "Xây dựng giao diện web chuẩn ngữ nghĩa và tương thích đa thiết bị.", [
        ("HTML5 chuẩn ngữ nghĩa & Cấu trúc trang", ["Cấu trúc tài liệu HTML5", "Thẻ ngữ nghĩa (semantic tags)", "SEO onpage cơ bản"], ["cpt_web_html5_semantic", "cpt_web_html5_forms", "cpt_web_seo_basics"]),
        ("CSS3 Core, Box Model & Định dạng hiển thị", ["Box model: margin, border, padding, content", "Display: block, inline, inline-block", "Positioning: relative, absolute, fixed, sticky"], ["cpt_web_css_box_model", "cpt_web_css_positioning", "cpt_web_css_selectors"]),
        ("CSS Flexbox & CSS Grid bố cục hiện đại", ["Flexbox: trục chính, trục phụ, phân bổ khoảng cách", "CSS Grid: grid-template, gap, auto-fit, auto-fill", "Xây dựng dashboard layout"], ["cpt_web_css_flexbox", "cpt_web_css_grid", "cpt_web_css_layouts"]),
        ("Responsive Web Design & Tailwind CSS", ["Media queries cho Mobile, Tablet, Desktop", "Mobile-first approach", "Sử dụng utility-first CSS với Tailwind CSS"], ["cpt_web_responsive_design", "cpt_web_media_queries", "cpt_web_tailwind_css"]),
    ]),
    make_spec_module("WEB-02", "JavaScript hiện đại ES6+/DOM/async", "Ngôn ngữ JavaScript cho trình duyệt: ES6+, DOM manipulation, Event loop và xử lý bất đồng bộ.", [
        ("ES6+ cú pháp: let/const, Destructuring, Spread", ["Scope của let/const vs var", "Destructuring đối tượng và mảng", "Spread và Rest operators"], ["cpt_web_js_es6_syntax", "cpt_web_js_destructuring", "cpt_web_js_modules"]),
        ("DOM Manipulation & Xử lý sự kiện (Events)", ["Truy vấn phần tử DOM (querySelector)", "Thay đổi nội dung, thuộc tính và CSS qua JS", "Event listeners, Event bubbling và Event delegation"], ["cpt_web_js_dom_query", "cpt_web_js_event_handling", "cpt_web_js_event_delegation"]),
        ("Bất đồng bộ trong JavaScript: Callback & Promise", ["Cơ chế Event Loop, Call Stack và Task Queue", "Callback hell và giải pháp", "Khởi tạo và xâu chuỗi Promise"], ["cpt_web_js_event_loop", "cpt_web_js_promises", "cpt_web_js_promise_chain"]),
        ("Async/Await & Gọi API với Fetch API", ["Cú pháp async/await đồng bộ hóa mã bất đồng bộ", "Gửi yêu cầu HTTP GET/POST với Fetch API", "Xử lý lỗi với try-catch và kiểm tra HTTP status"], ["cpt_web_js_async_await", "cpt_web_js_fetch_api", "cpt_web_js_http_requests"]),
        ("Quản lý trạng thái cục bộ & Web Storage", ["Lưu trữ với localStorage và sessionStorage", "Mã hóa dữ liệu với JSON.stringify/parse", "Xây dựng ứng dụng Todo SPA hoàn chỉnh"], ["cpt_web_js_local_storage", "cpt_web_js_json_storage", "cpt_web_js_spa_architecture"]),
    ]),
    make_spec_module("WEB-03", "React + TypeScript", "Xây dựng ứng dụng Single Page hiện đại với React, TypeScript, Hooks và quản lý trạng thái.", [
        ("TypeScript nền tảng cho lập trình Web", ["Kiểu dữ liệu tĩnh trong TypeScript, Interface và Type", "Generics cơ bản", "Cấu hình tsconfig cho dự án Web"], ["cpt_web_ts_types_interfaces", "cpt_web_ts_generics", "cpt_web_ts_config"]),
        ("React Core: JSX, Components & Props", ["Cơ chế Virtual DOM của React", "Function Component và Props typed bằng TypeScript", "Render có điều kiện và lặp danh sách (Keys)"], ["cpt_web_react_jsx", "cpt_web_react_components_props", "cpt_web_react_virtual_dom"]),
        ("React Hooks: useState, useEffect & Custom Hooks", ["Quản lý state cục bộ với useState", "Xử lý side-effects và cleanup với useEffect", "Tách logic tái sử dụng thành Custom Hook"], ["cpt_web_react_use_state", "cpt_web_react_use_effect", "cpt_web_react_custom_hooks"]),
        ("Điều hướng trang & Quản lý Form", ["Định tuyến ứng dụng với React Router DOM", "Quản lý form có kiểm thực dữ liệu (React Hook Form + Zod)", "Bảo vệ route (Protected Routes)"], ["cpt_web_react_router", "cpt_web_react_hook_form", "cpt_web_react_zod_validation"]),
        ("Quản lý trạng thái toàn cục & Tối ưu hiệu năng", ["Context API cho dữ liệu dùng chung", "Sử dụng Zustand / Redux Toolkit gọn nhẹ", "Tối ưu hóa render với useMemo, useCallback, React.memo"], ["cpt_web_react_context_api", "cpt_web_react_zustand", "cpt_web_react_performance_opt"]),
    ]),
    make_spec_module("WEB-04", "Backend REST & xác thực", "Thiết kế Backend API với FastAPI/Node.js, xác thực JWT, ORM và phân quyền.", [
        ("Kiến trúc RESTful API & Thiết kế Endpoint chuẩn", ["Các nguyên lý kiến trúc REST", "Quy ước đặt tên URI và HTTP Status Codes", "Xây dựng CRUD endpoints"], ["cpt_web_rest_architecture", "cpt_web_rest_http_methods", "cpt_web_rest_crud_design"]),
        ("Validation dữ liệu & Middleware", ["Validate schema dữ liệu (Pydantic / Zod)", "Cơ chế Middleware: CORS, Logging, Error handling", "Chuẩn hóa lỗi trả về (Error envelope)"], ["cpt_web_api_validation", "cpt_web_api_middleware_cors", "cpt_web_api_error_handling"]),
        ("Tương tác CSDL qua ORM & Migration", ["Mô hình hóa dữ liệu với ORM (SQLAlchemy / Prisma)", "Quan hệ 1-N, N-N giữa các bảng", "Thực hiện migration cấu trúc DB"], ["cpt_web_orm_models", "cpt_web_orm_relationships", "cpt_web_db_migrations"]),
        ("Xác thực người dùng: Password Hash & JWT", ["Mã hóa mật khẩu an toàn với bcrypt/argon2", "Cơ chế JSON Web Token: Access Token & Refresh Token", "Bảo mật lưu trữ token trong HttpOnly Cookie"], ["cpt_web_auth_password_hashing", "cpt_web_auth_jwt_tokens", "cpt_web_auth_cookie_storage"]),
        ("Phân quyền người dùng & Tải lên tệp", ["Phân quyền dựa trên vai trò (RBAC)", "Bảo vệ endpoint theo quyền truy cập", "Xử lý tải lên tệp (File Upload) và lưu trữ"], ["cpt_web_auth_rbac", "cpt_web_api_file_upload", "cpt_web_api_security"]),
    ]),
    make_spec_module("WEB-05", "Triển khai, Docker cơ bản & dự án cuối khóa", "Đóng gói ứng dụng trong Docker container, cấu hình CI/CD và hoàn thiện dự án Web thực tế.", [
        ("Docker hóa ứng dụng Fullstack", ["Khái niệm Container vs Virtual Machine", "Viết Dockerfile tối ưu multi-stage build cho Frontend & Backend", "Quản lý đa dịch vụ với docker-compose"], ["cpt_web_docker_basics", "cpt_web_dockerfile_multi_stage", "cpt_web_docker_compose"]),
        ("CI/CD & Triển khai lên Cloud", ["Tự động hóa kiểm thử và build với GitHub Actions", "Triển khai Frontend lên Vercel/Netlify", "Triển khai Backend & CSDL lên Render/Fly.io/VPS"], ["cpt_web_cicd_github_actions", "cpt_web_deploy_cloud", "cpt_web_reverse_proxy_nginx"]),
        ("Tối ưu hóa, Giám sát & Bảo mật môi trường Prod", ["Cấu hình HTTPS với Let's Encrypt", "Tối ưu hóa tài nguyên tĩnh (gzip, cache header)", "Logging và giám sát lỗi ứng dụng"], ["cpt_web_https_ssl", "cpt_web_prod_performance", "cpt_web_monitoring_logs"]),
        ("Dự án Fullstack Capstone & Bảo vệ", ["Hoàn thiện tính năng dự án Fullstack hoàn chỉnh", "Kiểm thử end-to-end cho luồng người dùng chính", "Viết tài liệu README, API docs và chuẩn bị bảo vệ"], ["cpt_web_capstone_project", "cpt_web_e2e_testing", "cpt_web_project_documentation"]),
    ]),

    # MOB modules
    make_spec_module("MOB-01", "Dart/Kotlin nền tảng", "Ngôn ngữ cốt lõi cho phát triển ứng dụng di động đa nền tảng và native.", [
        ("Cú pháp Dart, Kiểu dữ liệu & Null Safety", ["Biến, Nullable types, Sound null safety", "Cấu trúc điều khiển và hàm", "Xử lý Collections"], ["cpt_mob_dart_syntax", "cpt_mob_dart_null_safety", "cpt_mob_dart_collections"]),
        ("OOP trong Dart: Class, Mixin & Interface", ["Constructor có tên, Factory constructor", "Tính kế thừa và Mixin composition", "Abstract class và Interface"], ["cpt_mob_dart_classes", "cpt_mob_dart_mixins", "cpt_mob_dart_interfaces"]),
        ("Bất đồng bộ trong Dart: Future & Stream", ["Future, async/await trong Dart", "Xử lý luồng dữ liệu liên tục với Stream", "StreamController và ứng dụng"], ["cpt_mob_dart_futures", "cpt_mob_dart_streams", "cpt_mob_dart_stream_controller"]),
        ("Kiến trúc ứng dụng di động & Vòng đời", ["Vòng đời ứng dụng Mobile", "Mô hình MVC/MVVM trong ứng dụng di động", "Thiết lập môi trường Flutter SDK và Android Emulator"], ["cpt_mob_app_lifecycle", "cpt_mob_mobile_mvvm", "cpt_mob_flutter_setup"]),
    ]),
    make_spec_module("MOB-02", "Flutter UI & widget", "Xây dựng giao diện ứng dụng di động mượt mà với thư viện widget phong phú của Flutter.", [
        ("Widget Tree, Stateless vs Stateful Widget", ["Cây widget và nguyên lý vẽ giao diện", "Phân biệt StatelessWidget và StatefulWidget", "Hàm setState và tái vẽ giao diện"], ["cpt_mob_flutter_widget_tree", "cpt_mob_flutter_stateful", "cpt_mob_flutter_set_state"]),
        ("Layout Widgets: Row, Column, Stack & Container", ["Căn chỉnh với Row, Column, Expanded, Flexible", "Xếp chồng giao diện với Stack và Positioned", "Trang trí với Container và BoxDecoration"], ["cpt_mob_flutter_layouts", "cpt_mob_flutter_stack", "cpt_mob_flutter_decorations"]),
        ("Danh sách cuộn mượt: ListView & GridView", ["Hiển thị danh sách động với ListView.builder", "Bố cục lưới GridView.builder", "Tối ưu hóa bộ nhớ khi cuộn danh sách lớn"], ["cpt_mob_flutter_listview", "cpt_mob_flutter_gridview", "cpt_mob_flutter_scroll_performance"]),
        ("Material Design & Cupertino UI Themes", ["Áp dụng Material Design 3 và bảng màu động", "Tạo giao diện phong cách iOS với Cupertino", "Dark Mode và Theme tùy biến"], ["cpt_mob_flutter_material3", "cpt_mob_flutter_cupertino", "cpt_mob_flutter_theming"]),
        ("Forms, Input Validation & Gestures", ["Form widget, TextFormField và Validator", "Bắt cử chỉ người dùng với GestureDetector, InkWell", "Hoạt ảnh cơ bản với AnimatedContainer"], ["cpt_mob_flutter_form_validation", "cpt_mob_flutter_gestures", "cpt_mob_flutter_animations"]),
    ]),
    make_spec_module("MOB-03", "State, điều hướng, gọi REST API", "Quản lý trạng thái chuyên nghiệp, điều hướng phân cấp và kết nối máy chủ.", [
        ("Điều hướng màn hình & Routing nâng cao", ["Navigator 1.0 và Navigator 2.0 (GoRouter)", "Truyền tham số giữa các màn hình", "Quản lý ngăn xếp màn hình (Back stack)"], ["cpt_mob_flutter_navigation", "cpt_mob_flutter_gorouter", "cpt_mob_flutter_route_guards"]),
        ("Quản lý trạng thái với Provider / Riverpod", ["Nhược điểm của setState cho dự án lớn", "Mô hình Provider và ChangeNotifier", "Quản lý Dependency Injection và State với Riverpod"], ["cpt_mob_flutter_provider", "cpt_mob_flutter_riverpod", "cpt_mob_flutter_state_separation"]),
        ("Mô hình BLoC / Cubit cho doanh nghiệp", ["Kiến trúc BLoC (Business Logic Component)", "Sự kiện (Event) và Trạng thái (State)", "Cài đặt BLoC với flutter_bloc"], ["cpt_mob_flutter_bloc_pattern", "cpt_mob_flutter_cubit", "cpt_mob_flutter_bloc_architecture"]),
        ("Kết nối REST API với Dio / Http", ["Gửi yêu cầu mạng GET, POST, PUT, DELETE", "Cấu hình Interceptors: logging, retry, auth header", "Serialize JSON thành Model tự động với json_serializable"], ["cpt_mob_flutter_dio_client", "cpt_mob_flutter_interceptors", "cpt_mob_flutter_json_serialization"]),
        ("Xử lý lỗi mạng, Timeout & Trạng thái tải", ["Quản lý các trạng thái: Loading, Success, Error, Empty", "Xử lý timeout và mất kết nối Internet", "Hiển thị SnackBar và Dialog thông báo lỗi thân thiện"], ["cpt_mob_flutter_network_errors", "cpt_mob_flutter_connectivity", "cpt_mob_flutter_user_feedback"]),
    ]),
    make_spec_module("MOB-04", "Lưu trữ cục bộ, Firebase, cảm biến", "Lưu dữ liệu offline, tích hợp dịch vụ đám mây Firebase và phần cứng di động.", [
        ("Lưu trữ cục bộ: Shared Preferences, SQLite, Hive", ["Lưu cấu hình nhẹ với SharedPreferences", "CSDL quan hệ nhúng với sqflite", "CSDL NoSQL tốc độ cao với Hive / Isar"], ["cpt_mob_storage_shared_prefs", "cpt_mob_storage_sqflite", "cpt_mob_storage_hive_nosql"]),
        ("Tích hợp Firebase Authentication & Cloud Firestore", ["Xác thực tài khoản Email/Password và Google Sign-In", "Đồng bộ dữ liệu thời gian thực với Cloud Firestore", "Quy tắc bảo mật Firestore Security Rules"], ["cpt_mob_firebase_auth", "cpt_mob_firebase_firestore", "cpt_mob_firebase_rules"]),
        ("Thông báo đẩy (Push Notifications) với FCM", ["Cơ chế Firebase Cloud Messaging (FCM)", "Xử lý thông báo khi app chạy nền và tiền cảnh", "Lên lịch thông báo cục bộ (Local Notifications)"], ["cpt_mob_firebase_fcm", "cpt_mob_notifications_background", "cpt_mob_local_notifications"]),
        ("Khai thác cảm biến & Thiết bị phần cứng", ["Định vị vị trí GPS và bản đồ (Geolocator, Google Maps)", "Sử dụng máy ảnh (Camera) và thư viện ảnh (Image Picker)", "Tối ưu hóa sử dụng pin và cấp quyền Runtime Permissions"], ["cpt_mob_hardware_gps_maps", "cpt_mob_hardware_camera", "cpt_mob_runtime_permissions"]),
    ]),
    make_spec_module("MOB-05", "Phát hành ứng dụng & dự án", "Đóng gói APK/AAB, tối ưu hóa hiệu năng, bảo mật và xuất bản lên kho ứng dụng.", [
        ("Tối ưu hóa hiệu năng & Kích thước ứng dụng", ["Phân tích kích thước file APK/IPA với DevTools", "Tối ưu hóa render jank và memory leaks", "Cơ chế Tree-shaking và ProGuard/R8"], ["cpt_mob_performance_profiling", "cpt_mob_memory_optimization", "cpt_mob_app_size_reduction"]),
        ("Bảo mật ứng dụng di động", ["Lưu trữ an toàn khóa mật với Flutter Secure Storage", "Chống tấn công Man-In-The-Middle với SSL Pinning", "Che giấu mã nguồn (Obfuscation)"], ["cpt_mob_secure_storage", "cpt_mob_ssl_pinning", "cpt_mob_code_obfuscation"]),
        ("Quy trình xuất bản Google Play & App Store", ["Ký ứng dụng với Keystore cho Android", "Tạo App Bundle (AAB) và tải lên Google Play Console", "Chuẩn bị ảnh chụp màn hình, chính sách quyền riêng tư và phát hành"], ["cpt_mob_android_keystore", "cpt_mob_play_console_release", "cpt_mob_store_guidelines"]),
        ("Dự án ứng dụng di động Capstone", ["Triển khai hoàn chỉnh ứng dụng di động thực tế", "Kiểm thử trên thiết bị thật đa dạng kích thước màn hình", "Bảo vệ dự án di động"], ["cpt_mob_capstone_project", "cpt_mob_real_device_testing", "cpt_mob_final_presentation"]),
    ]),

    # AIML modules
    make_spec_module("AIML-01", "Toán cho ML: đại số tuyến tính, giải tích, xác suất thống kê", "Cơ sở toán học nền tảng không thể thiếu của trí tuệ nhân tạo và học máy.", [
        ("Đại số tuyến tính: Vector, Ma trận & Phép toán", ["Không gian vector, độc lập tuyến tính, cơ sở", "Nhân ma trận, ma trận nghịch đảo, định thức", "Chuẩn vector (L1, L2 norm) và tích vô hướng"], ["cpt_aiml_math_vectors", "cpt_aiml_math_matrices", "cpt_aiml_math_norms"]),
        ("Phép biến đổi tuyến tính, Giá trị riêng & Vector riêng", ["Khái niệm phép biến đổi tuyến tính", "Giá trị riêng (Eigenvalues) và Vector riêng (Eigenvectors)", "Phân tích suy biến SVD và ứng dụng giảm chiều"], ["cpt_aiml_math_eigenvalues", "cpt_aiml_math_svd", "cpt_aiml_math_dim_reduction"]),
        ("Giải tích đa biến & Tối ưu hóa đạo hàm", ["Đạo hàm riêng và Gradient vector", "Ma trận Hessian và độ cong hàm số", "Thuật toán Gradient Descent và các biến thể"], ["cpt_aiml_math_partial_derivatives", "cpt_aiml_math_gradient_descent", "cpt_aiml_math_optimization"]),
        ("Xác suất thống kê cho Machine Learning", ["Biến ngẫu nhiên, phân phối chuẩn (Gaussian distribution)", "Kỳ vọng, phương sai, hiệp phương sai", "Ước lượng hợp lý cực đại (MLE) và MAP"], ["cpt_aiml_math_probability_distributions", "cpt_aiml_math_covariance", "cpt_aiml_math_mle"]),
        ("Kiểm định giả thuyết & Thống kê suy diễn", ["Kiểm định t-test, p-value và khoảng tin cậy", "Định lý giới hạn trung tâm", "Khoảng cách Kullback-Leibler (KL Divergence)"], ["cpt_aiml_math_hypothesis_testing", "cpt_aiml_math_central_limit", "cpt_aiml_math_kl_divergence"]),
    ]),
    make_spec_module("AIML-02", "NumPy/Pandas/Matplotlib", "Bộ ba thư viện cốt lõi cho tính toán khoa học và khám phá dữ liệu trong Python.", [
        ("NumPy: Mảng đa chiều & Tính toán Vector hóa", ["Cấu trúc ndarray, kiểu dữ liệu và indexing/slicing", "Broadcasting và tính toán không dùng vòng lặp", "Các phép toán đại số tuyến tính với numpy.linalg"], ["cpt_aiml_np_ndarray", "cpt_aiml_np_broadcasting", "cpt_aiml_np_vectorization"]),
        ("Pandas: Xử lý và Biến đổi dữ liệu có cấu trúc", ["Series và DataFrame, đọc ghi file CSV/Parquet", "Lọc, gom nhóm (groupby) và nối dữ liệu (merge/join)", "Xử lý dữ liệu khuyết thiếu (NaN) và chuyển đổi kiểu"], ["cpt_aiml_pd_dataframe", "cpt_aiml_pd_groupby_aggregations", "cpt_aiml_pd_missing_data"]),
        ("Trực quan hóa dữ liệu với Matplotlib & Seaborn", ["Vẽ biểu đồ đường, phân tán, cột, biểu đồ nhiệt (Heatmap)", "Tùy biến subplot, nhãn trục, chú giải và màu sắc", "Phân tích khám phá dữ liệu (EDA) thực hành trên tập dữ liệu thực"], ["cpt_aiml_viz_matplotlib", "cpt_aiml_viz_seaborn", "cpt_aiml_eda_workflow"]),
    ]),
    make_spec_module("AIML-03", "Machine Learning cổ điển (scikit-learn)", "Các giải thuật học có giám sát và không giám sát kinh điển.", [
        ("Hồi quy tuyến tính (Linear Regression)", ["Hàm mất mát MSE, phương pháp bình phương tối thiểu", "Hồi quy chính quy hóa: Ridge (L2) và Lasso (L1)", "Đánh giá mô hình hồi quy: R2-score, MAE, RMSE"], ["cpt_aiml_ml_linear_regression", "cpt_aiml_ml_regularization", "cpt_aiml_ml_regression_metrics"]),
        ("Hồi quy Logistic & Phân loại nhị phân/đa lớp", ["Hàm Sigmoid, Softmax và hàm mất mát Cross-Entropy", "Đánh giá phân loại: Confusion Matrix, Precision, Recall, F1-score", "Đường cong ROC và chỉ số AUC-ROC"], ["cpt_aiml_ml_logistic_regression", "cpt_aiml_ml_classification_metrics", "cpt_aiml_ml_roc_auc"]),
        ("Cây quyết định (Decision Tree) & Thuật toán láng giềng k-NN", ["Chỉ số Gini impurity và Information Gain (Entropy)", "Cắt tỉa cây tránh quá khớp (Overfitting)", "Thuật toán k-Nearest Neighbors và chuẩn hóa khoảng cách"], ["cpt_aiml_ml_decision_trees", "cpt_aiml_ml_knn", "cpt_aiml_ml_overfitting_underfitting"]),
        ("Mô hình tập hợp: Random Forest & Gradient Boosting", ["Kỹ thuật Bagging và mô hình Random Forest", "Kỹ thuật Boosting: AdaBoost và Gradient Boosting", "Sử dụng thư viện hiệu năng cao XGBoost và LightGBM"], ["cpt_aiml_ml_random_forest", "cpt_aiml_ml_gradient_boosting", "cpt_aiml_ml_xgboost_lightgbm"]),
        ("Học không giám sát: Phân cụm & Giảm chiều", ["Thuật toán phân cụm K-Means và chọn số cụm bằng Elbow method", "Phân cụm phân cấp (Hierarchical Clustering)", "Giảm chiều dữ liệu với Principal Component Analysis (PCA)"], ["cpt_aiml_ml_kmeans", "cpt_aiml_ml_hierarchical_clustering", "cpt_aiml_ml_pca"]),
        ("Quy trình tiền xử lý, Pipeline & Tinh chỉnh tham số", ["Chuẩn hóa Standard/MinMax Scaler, mã hóa One-Hot Encoding", "Xây dựng Pipeline tự động hóa luồng dữ liệu", "Tìm kiếm siêu tham số với GridSearchCV và RandomizedSearchCV"], ["cpt_aiml_ml_preprocessing_pipeline", "cpt_aiml_ml_hyperparameter_tuning", "cpt_aiml_ml_cross_validation"]),
    ]),
    make_spec_module("AIML-04", "Deep Learning cơ bản (PyTorch)", "Mạng nơ-ron nhân tạo, cơ chế lan truyền ngược và framework PyTorch.", [
        ("Mạng nơ-ron truyền thẳng (MLP) & PyTorch Tensors", ["Cấu trúc Perceptron, hàm kích hoạt (ReLU, Sigmoid, Tanh)", "Cơ chế tính toán tự động đạo hàm Autograd trong PyTorch", "Xây dựng mạng nhiều lớp với torch.nn.Module"], ["cpt_aiml_dl_mlp", "cpt_aiml_dl_pytorch_tensors", "cpt_aiml_dl_autograd"]),
        ("Quy trình huấn luyện mạng nơ-ron & Hàm tối ưu", ["Vòng lặp huấn luyện: Forward pass, Loss calculation, Backward pass, Optimizer step", "Các bộ tối ưu phổ biến: SGD, Momentum, Adam, AdamW", "Kỹ thuật chống Overfitting: Dropout, Batch Normalization"], ["cpt_aiml_dl_training_loop", "cpt_aiml_dl_optimizers", "cpt_aiml_dl_dropout_batchnorm"]),
        ("Mạng nơ-ron tích chập (CNN) cho xử lý ảnh", ["Lớp tích chập (Convolution layer), Kernel, Stride, Padding", "Lớp gộp (Pooling layer: MaxPooling, AvgPooling)", "Kiến trúc CNN kinh điển: LeNet, AlexNet, VGG"], ["cpt_aiml_dl_cnn_convolution", "cpt_aiml_dl_cnn_pooling", "cpt_aiml_dl_cnn_architectures"]),
        ("Học chuyển giao (Transfer Learning) với ResNet", ["Khái niệm Residual Connection giải quyết triệt tiêu đạo hàm", "Tận dụng mô hình tiền huấn luyện (Pretrained Models)", "Đóng băng trọng số (Freezing) và tinh chỉnh (Fine-tuning)"], ["cpt_aiml_dl_resnet", "cpt_aiml_dl_transfer_learning", "cpt_aiml_dl_fine_tuning"]),
        ("Mạng nơ-ron hồi quy (RNN, LSTM, GRU) cho chuỗi", ["Hạn chế của mạng truyền thẳng với dữ liệu tuần tự", "Kiến trúc RNN và vấn đề triệt tiêu đạo hàm theo thời gian", "Cấu trúc cổng trong LSTM và GRU"], ["cpt_aiml_dl_rnn_basics", "cpt_aiml_dl_lstm", "cpt_aiml_dl_gru"]),
        ("Cơ chế chú ý (Attention Mechanism) nhập môn", ["Hạn chế của mô hình Seq2Seq với thông điệp dài", "Cơ chế Bahdanau và Luong Attention", "Ý tưởng nền tảng dẫn đến kiến trúc Transformer"], ["cpt_aiml_dl_seq2seq", "cpt_aiml_dl_attention_mechanism", "cpt_aiml_dl_attention_weights"]),
    ]),
    make_spec_module("AIML-05", "NLP & LLM: embedding, RAG, prompt, Hugging Face", "Xử lý ngôn ngữ tự nhiên hiện đại, mô hình ngôn ngữ lớn và ứng dụng thực tiễn.", [
        ("Kiến trúc Transformer: Self-Attention & Multi-Head", ["Scaled Dot-Product Attention và Multi-Head Attention", "Positional Encoding và cấu trúc Encoder-Decoder", "Mô hình BERT (Encoder-only) vs GPT (Decoder-only)"], ["cpt_aiml_nlp_transformer_architecture", "cpt_aiml_nlp_self_attention", "cpt_aiml_nlp_bert_gpt"]),
        ("Tokenization & Vector Embedding", ["Giải thuật tách từ Byte-Pair Encoding (BPE), WordPiece", "Không gian vector nhúng từ Word2Vec đến Dense Embeddings", "Sử dụng thư viện Hugging Face Transformers"], ["cpt_aiml_nlp_tokenization", "cpt_aiml_nlp_embeddings", "cpt_aiml_nlp_huggingface"]),
        ("Kỹ nghệ Prompt (Prompt Engineering)", ["Nguyên lý thiết kế System Prompt và User Prompt", "Kỹ thuật Zero-shot, Few-shot và Chain-of-Thought (CoT)", "Định dạng đầu ra có cấu trúc (JSON mode, Structured Outputs)"], ["cpt_aiml_nlp_prompt_engineering", "cpt_aiml_nlp_chain_of_thought", "cpt_aiml_nlp_structured_outputs"]),
        ("Retrieval-Augmented Generation (RAG) toàn diện", ["Quy trình RAG: Chunking, Embedding, Vector Search, Synthesis", "CSDL Vector: pgvector, Chroma, FAISS", "Đánh giá RAG với độ chân thực và phù hợp (Relevance)"], ["cpt_aiml_nlp_rag_pipeline", "cpt_aiml_nlp_vector_databases", "cpt_aiml_nlp_rag_evaluation"]),
        ("Fine-tuning mô hình ngôn ngữ nhỏ (PEFT/LoRA)", ["Khái niệm Parameter-Efficient Fine-Tuning (PEFT)", "Cơ chế Low-Rank Adaptation (LoRA / QLoRA)", "Huấn luyện mô hình phân loại văn bản tiếng Việt"], ["cpt_aiml_nlp_peft_lora", "cpt_aiml_nlp_quantization", "cpt_aiml_nlp_vietnamese_nlp"]),
    ]),
    make_spec_module("AIML-06", "Thị giác máy tính", "Xử lý ảnh kỹ thuật số, phát hiện đối tượng và phân đoạn ảnh.", [
        ("Xử lý ảnh số cơ bản với OpenCV", ["Không gian màu BGR, RGB, Grayscale, HSV", "Bộ lọc làm mịn ảnh, phát hiện biên Canny Edge", "Biến đổi hình thái học Morphology"], ["cpt_aiml_cv_opencv_basics", "cpt_aiml_cv_color_spaces", "cpt_aiml_cv_edge_detection"]),
        ("Phát hiện đối tượng (Object Detection) với YOLO", ["Ý tưởng phân loại kết hợp định vị tọa độ Bounding Box", "Kiến trúc mô hình YOLO và cơ chế Anchor box", "Huấn luyện YOLOv8 trên tập dữ liệu tùy biến"], ["cpt_aiml_cv_object_detection", "cpt_aiml_cv_yolo_architecture", "cpt_aiml_cv_yolo_custom_dataset"]),
        ("Phân đoạn ảnh (Image Segmentation) & Keypoint Detection", ["Phân đoạn ngữ nghĩa (Semantic Segmentation) với U-Net", "Phân đoạn cá thể (Instance Segmentation)", "Nhận diện điểm mốc khuôn mặt và tư thế người (Pose Estimation)"], ["cpt_aiml_cv_unet_segmentation", "cpt_aiml_cv_instance_segmentation", "cpt_aiml_cv_pose_estimation"]),
        ("Triển khai mô hình thị giác thời gian thực", ["Tối ưu hóa suy luận thời gian thực trên Video Stream", "Đánh giá tốc độ khung hình (FPS) và chỉ số mAP", "Xây dựng ứng dụng giám sát đếm đối tượng"], ["cpt_aiml_cv_realtime_inference", "cpt_aiml_cv_map_metrics", "cpt_aiml_cv_practical_application"]),
    ]),
    make_spec_module("AIML-07", "MLOps cơ bản & dự án", "Đưa mô hình AI từ môi trường nghiên cứu vào sản phẩm hoạt động ổn định.", [
        ("Đóng gói mô hình phục vụ suy luận (Model Serving)", ["Xây dựng REST API suy luận với FastAPI", "Tối ưu hóa mô hình với ONNX Runtime và TensorRT", "Đóng gói container Docker cho dịch vụ AI"], ["cpt_aiml_mlops_fastapi_serving", "cpt_aiml_mlops_onnx_runtime", "cpt_aiml_mlops_docker_inference"]),
        ("Theo dõi thí nghiệm & Quản lý phiên bản dữ liệu", ["Theo dõi siêu tham số và số liệu với MLflow", "Quản lý phiên bản tập dữ liệu với DVC", "Cấu hình Model Registry"], ["cpt_aiml_mlops_mlflow_tracking", "cpt_aiml_mlops_dvc_versioning", "cpt_aiml_mlops_model_registry"]),
        ("Giám sát mô hình trong sản xuất & Data Drift", ["Nhận diện sự trôi dạt dữ liệu (Data Drift) và khái niệm (Concept Drift)", "Giám sát độ trễ và tài nguyên GPU/CPU", "Chiến lược cập nhật mô hình tự động (Retraining pipeline)"], ["cpt_aiml_mlops_data_drift", "cpt_aiml_mlops_monitoring", "cpt_aiml_mlops_retraining_pipeline"]),
        ("Dự án AI/ML Capstone & Bảo vệ", ["Xây dựng giải pháp AI hoàn chỉnh từ dữ liệu đến triển khai ứng dụng", "Đánh giá toàn diện trên tập test độc lập", "Bảo vệ dự án AI trước hội đồng"], ["cpt_aiml_mlops_capstone_project", "cpt_aiml_mlops_final_evaluation", "cpt_aiml_mlops_defense"]),
    ]),

    # DATA modules
    make_spec_module("DATA-01", "Thống kê ứng dụng", "Các phương pháp thống kê mô tả, suy diễn và phân tích xác suất trong phân tích dữ liệu.", [
        ("Thống kê mô tả & Phân phối dữ liệu", ["Đo lường xu hướng trung tâm: Mean, Median, Mode", "Đo lường độ phân tán: Variance, Standard Deviation, IQR", "Phát hiện ngoại lai (Outliers)"], ["cpt_data_stat_central_tendency", "cpt_data_stat_dispersion", "cpt_data_stat_outlier_detection"]),
        ("Phân phối xác suất & Phân tích tương quan", ["Phân phối nhị thức, Poisson, chuẩn (Normal)", "Hệ số tương quan Pearson và Spearman", "Phân biệt tương quan và quan hệ nhân quả"], ["cpt_data_stat_distributions", "cpt_data_stat_correlation", "cpt_data_stat_causality"]),
        ("Khoảng tin cậy & Kiểm định giả thuyết", ["Sai số chuẩn và định lý giới hạn trung tâm", "Khoảng tin cậy cho giá trị trung bình", "Kiểm định t-test cho 1 mẫu và 2 mẫu"], ["cpt_data_stat_confidence_intervals", "cpt_data_stat_ttest", "cpt_data_stat_error_types"]),
        ("Kiểm định phi tham số & Phân tích phương sai (ANOVA)", ["Kiểm định Chi-square độc lập", "Phân tích phương sai 1 yếu tố ANOVA", "Thiết kế và đánh giá thí nghiệm A/B Testing"], ["cpt_data_stat_chisquare", "cpt_data_stat_anova", "cpt_data_stat_ab_testing"]),
    ]),
    make_spec_module("DATA-02", "Phân tích dữ liệu Pandas & trực quan hóa", "Làm sạch, định hình và biến đổi dữ liệu lớn với hệ sinh thái Python.", [
        ("Nạp và chuẩn hóa dữ liệu đa định dạng", ["Đọc ghi CSV, Excel, Parquet, JSON, SQL", "Xử lý lỗi mã hóa ký tự (Encoding UTF-8)", "Định dạng chuẩn dữ liệu kiểu ngày tháng (Datetime parsing)"], ["cpt_data_pd_io_formats", "cpt_data_pd_encoding_issues", "cpt_data_pd_datetime_processing"]),
        ("Kỹ thuật làm sạch & Tiền xử lý dữ liệu", ["Xử lý giá trị trống: điền khuyết (Imputation) hoặc xóa", "Chuẩn hóa chuỗi văn bản và loại bỏ trùng lặp", "Biến đổi bảng: Pivot, Melt, Stack, Unstack"], ["cpt_data_pd_data_cleaning", "cpt_data_pd_text_normalization", "cpt_data_pd_pivoting"]),
        ("Phân tích chuỗi thời gian (Time Series Analysis)", ["Tạo chỉ mục thời gian DatetimeIndex", "Tái lấy mẫu (Resampling: Upsampling, Downsampling)", "Tính toán giá trị trung bình trượt (Rolling windows)"], ["cpt_data_pd_time_series", "cpt_data_pd_resampling", "cpt_data_pd_rolling_windows"]),
        ("Trực quan hóa nâng cao & Kể chuyện bằng dữ liệu", ["Tạo biểu đồ tương tác với Plotly", "Thiết kế Dashboard báo cáo trực quan", "Kỹ năng kể chuyện dữ liệu (Data Storytelling)"], ["cpt_data_viz_plotly", "cpt_data_viz_interactive_charts", "cpt_data_storytelling"]),
    ]),
    make_spec_module("DATA-03", "BI & dashboard", "Xây dựng báo cáo Business Intelligence chuyên nghiệp với Power BI / Tableau và thiết kế mô hình dữ liệu.", [
        ("Mô hình hóa dữ liệu BI & Star/Snowflake Schema", ["Bảng sự kiện (Fact table) và bảng chiều (Dimension table)", "Thiết kế mô hình hình sao (Star Schema)", "Xử lý quan hệ 1-N và N-N trong BI"], ["cpt_data_bi_dimensional_modeling", "cpt_data_bi_star_schema", "cpt_data_bi_fact_dimension"]),
        ("Biểu thức DAX & Tính toán nâng cao", ["Phân biệt Calculated Column và Measure", "Các hàm DAX cốt lõi: CALCULATE, FILTER, RELATED", "Tính toán thời gian thông minh (Time Intelligence DAX)"], ["cpt_data_bi_dax_measures", "cpt_data_bi_dax_calculate", "cpt_data_bi_time_intelligence"]),
        ("Thiết kế Dashboard tương tác & Xuất bản báo cáo", ["Lựa chọn loại biểu đồ phù hợp mục tiêu kinh doanh", "Thiết lập bộ lọc (Slicers), Drill-down và Bookmarks", "Phân quyền và chia sẻ báo cáo cho người dùng nghiệp vụ"], ["cpt_data_bi_dashboard_design", "cpt_data_bi_interactive_filters", "cpt_data_bi_report_publishing"]),
    ]),
    make_spec_module("DATA-04", "SQL nâng cao & kho dữ liệu", "Kỹ năng SQL cấp cao phân tích dữ liệu, Window Functions và kiến trúc Data Warehouse.", [
        ("Window Functions trong SQL", ["Cú pháp OVER (PARTITION BY ... ORDER BY ...)", "Các hàm xếp hạng: ROW_NUMBER, RANK, DENSE_RANK", "Các hàm giá trị: LAG, LEAD, FIRST_VALUE, LAST_VALUE"], ["cpt_data_sql_window_functions", "cpt_data_sql_ranking_functions", "cpt_data_sql_lag_lead"]),
        ("Kỹ thuật SQL phân tích phức tạp", ["Common Table Expressions (CTE) đệ quy", "Toán tử tập hợp: UNION ALL, INTERSECT, EXCEPT", "Pivot và Unpivot dữ liệu bằng SQL"], ["cpt_data_sql_recursive_cte", "cpt_data_sql_set_operators", "cpt_data_sql_pivot_queries"]),
        ("Kiến trúc kho dữ liệu (Data Warehouse Architecture)", ["Khái niệm OLTP vs OLAP", "Kiến trúc Data Warehouse, Data Mart và Data Lake", "Chiến lược phân vùng bảng (Partitioning) và Sharding"], ["cpt_data_dwh_oltp_vs_olap", "cpt_data_dwh_data_lake", "cpt_data_dwh_partitioning"]),
        ("Quản lý thay đổi dữ liệu theo thời gian (SCD)", ["Khái niệm Slowly Changing Dimensions (SCD)", "Cài đặt SCD Type 1, Type 2 và Type 3", "Kiểm soát chất lượng dữ liệu kho dữ liệu"], ["cpt_data_dwh_scd_types", "cpt_data_dwh_scd_type2_impl", "cpt_data_dwh_quality_control"]),
    ]),
    make_spec_module("DATA-05", "Data Engineering: ETL, Airflow, Spark cơ bản", "Kỹ thuật xây dựng đường ống dữ liệu quy mô lớn với Python, Airflow và Apache Spark.", [
        ("Quy trình ETL/ELT & Thiết kế Pipeline dữ liệu", ["Phân biệt quy trình ETL truyền thống và ELT hiện đại", "Xây dựng script trích xuất dữ liệu tự động từ API và DB", "Biến đổi và nạp dữ liệu vào kho lưu trữ"], ["cpt_data_de_etl_elt_concepts", "cpt_data_de_extract_transform", "cpt_data_de_data_loading"]),
        ("Điều phối đường ống dữ liệu với Apache Airflow", ["Khái niệm DAG (Directed Acyclic Graph) trong Airflow", "Xây dựng các Task với PythonOperator, BashOperator", "Lập lịch, xử lý retry và thông báo lỗi"], ["cpt_data_de_airflow_dag", "cpt_data_de_airflow_operators", "cpt_data_de_airflow_scheduling"]),
        ("Xử lý dữ liệu phân tán với Apache Spark cơ bản", ["Kiến trúc Apache Spark: Driver, Executor, Cluster Manager", "Làm việc với PySpark DataFrame và Spark SQL", "Thao tác Transformation (lười biếng) và Action"], ["cpt_data_de_spark_architecture", "cpt_data_de_pyspark_dataframes", "cpt_data_de_spark_transformations"]),
        ("Tối ưu hóa hiệu năng PySpark & Phân vùng dữ liệu", ["Chiến lược phân vùng dữ liệu repartition vs coalesce", "Cơ chế Caching và Persisting trong Spark", "Xử lý xáo trộn dữ liệu (Shuffle optimization)"], ["cpt_data_de_spark_partitioning", "cpt_data_de_spark_caching", "cpt_data_de_spark_shuffle_tuning"]),
        ("Truyền dữ liệu sự kiện (Streaming) căn bản", ["Khái niệm Batch Processing vs Stream Processing", "Tổng quan về Message Broker Apache Kafka", "Đọc dữ liệu luồng với Spark Structured Streaming"], ["cpt_data_de_batch_vs_stream", "cpt_data_de_kafka_concepts", "cpt_data_de_structured_streaming"]),
        ("Bảo mật dữ liệu, Governance & Lineage", ["Quản trị nguồn gốc dữ liệu (Data Lineage)", "Quyền riêng tư dữ liệu và tuân thủ GDPR", "Kiểm thử tự động pipeline dữ liệu"], ["cpt_data_de_data_governance", "cpt_data_de_data_lineage", "cpt_data_de_pipeline_testing"]),
    ]),
    make_spec_module("DATA-06", "Dự án dữ liệu cuối khóa", "Triển khai một giải pháp kỹ thuật dữ liệu hoặc phân tích dữ liệu đầu-cuối hoàn chỉnh.", [
        ("Thu thập & Xây dựng kho lưu trữ dữ liệu tập trung", ["Xây dựng pipeline thu thập từ đa nguồn dữ liệu", "Tổ chức lưu trữ dạng Medallion (Bronze, Silver, Gold)", "Kiểm định tính toàn vẹn dữ liệu"], ["cpt_data_capstone_ingestion", "cpt_data_capstone_medallion", "cpt_data_capstone_integrity"]),
        ("Xây dựng pipeline tự động hóa & Kiểm thử chất lượng", ["Tự động hóa toàn bộ đường ống với Airflow DAG", "Cài đặt bộ kiểm tra chất lượng dữ liệu (Great Expectations)", "Ghi log và cảnh báo vận hành"], ["cpt_data_capstone_automation", "cpt_data_capstone_quality_tests", "cpt_data_capstone_alerts"]),
        ("Phân tích nâng cao & Báo cáo Dashboard chuyên nghiệp", ["Tính toán các chỉ số kinh doanh then chốt (KPIs)", "Thiết kế Dashboard tương tác cho ban điều hành", "Đưa ra khuyến nghị từ phân tích"], ["cpt_data_capstone_kpis", "cpt_data_capstone_dashboard", "cpt_data_capstone_insights"]),
        ("Hoàn thiện tài liệu kiến trúc & Báo cáo nghiệm thu", ["Viết tài liệu kiến trúc kỹ thuật hệ thống dữ liệu", "Trình bày giải pháp kỹ thuật và kết quả đạt được", "Đánh giá khả năng mở rộng quy mô"], ["cpt_data_capstone_docs", "cpt_data_capstone_presentation", "cpt_data_capstone_scalability"]),
    ]),
]

# We will generate standard module definitions for remaining specialized modules (DEVOPS, SEC, NET, QA, GAME, IOT, SE, CP)
# using structured domain knowledge
OTHER_MODULE_CONFIGS = [
    # DEVOPS
    ("DEVOPS-01", "Bash scripting", 3, "Lập trình kịch bản Shell, tự động hóa tác vụ hệ thống và xử lý chuỗi trên Linux.", "cpt_devops_bash"),
    ("DEVOPS-02", "Docker & container", 4, "Công nghệ ảo hóa container, Docker engine, tối ưu Dockerfile và lưu trữ volume.", "cpt_devops_docker"),
    ("DEVOPS-03", "CI/CD với GitHub Actions", 3, "Tự động hóa kiểm thử, build và tích hợp liên tục với GitHub Actions.", "cpt_devops_cicd"),
    ("DEVOPS-04", "Cloud căn bản (AWS/GCP) & Terraform", 5, "Điện toán đám mây, dịch vụ cốt lõi Compute/Storage/Network và Infrastructure as Code.", "cpt_devops_cloud_iac"),
    ("DEVOPS-05", "Kubernetes", 5, "Điều phối container quy mô lớn: Pod, Deployment, Service, Ingress và ConfigMap.", "cpt_devops_k8s"),
    ("DEVOPS-06", "Giám sát, logging & SRE cơ bản", 3, "Giám sát hệ thống với Prometheus, Grafana, quản lý log ELK và nguyên lý SRE.", "cpt_devops_sre"),
    ("DEVOPS-07", "Dự án", 3, "Thiết kế và triển khai hạ tầng đám mây tự động hóa hoàn chỉnh cho ứng dụng microservices.", "cpt_devops_project"),

    # SEC
    ("SEC-01", "Mật mã học ứng dụng", 4, "Mã hóa đối xứng, bất đối xứng, hàm băm mật mã và chữ ký số.", "cpt_sec_crypto"),
    ("SEC-02", "An toàn ứng dụng web (OWASP)", 5, "Các lỗ hổng web hàng đầu theo OWASP Top 10 và kỹ thuật phòng thủ.", "cpt_sec_owasp"),
    ("SEC-03", "Kiểm thử xâm nhập căn bản & công cụ", 5, "Quy trình kiểm thử xâm nhập (Penetration Testing), thu thập thông tin và khai thác.", "cpt_sec_pentest"),
    ("SEC-04", "An toàn mạng & hệ thống", 4, "Tường lửa (Firewall), hệ thống phát hiện xâm nhập IDS/IPS và bảo vệ hạ tầng.", "cpt_sec_netsec"),
    ("SEC-05", "Phân tích mã độc & forensics căn bản", 4, "Kỹ thuật dịch ngược mã nguồn, phân tích tĩnh/động mã độc và điều tra số.", "cpt_sec_forensics"),
    ("SEC-06", "CTF & dự án", 3, "Luyện tập các thử thách Capture The Flag thực chiến và hoàn thành dự án bảo mật.", "cpt_sec_project"),

    # NET
    ("NET-01", "Định tuyến & chuyển mạch (mức CCNA 1)", 5, "Cơ bản về thiết bị chuyển mạch Switch, cấu hình VLAN và định tuyến cơ bản.", "cpt_net_routing_switch"),
    ("NET-02", "VLAN, OSPF, ACL, NAT (mức CCNA 2)", 6, "Giao thức định tuyến động OSPF, danh sách kiểm soát truy cập ACL và chuyển đổi địa chỉ NAT.", "cpt_net_ospf_nat"),
    ("NET-03", "Quản trị Linux server & dịch vụ DNS/DHCP/web", 5, "Cài đặt và cấu hình các dịch vụ máy chủ mạng cốt lõi trên môi trường Linux.", "cpt_net_linux_services"),
    ("NET-04", "Windows Server & Active Directory cơ bản", 3, "Quản trị miền Active Directory, Group Policy và định danh người dùng.", "cpt_net_windows_ad"),
    ("NET-05", "Ảo hóa & mạng cloud", 4, "Ảo hóa hạ tầng KVM/VMware, mạng ảo SDN và kết nối đám mây lai.", "cpt_net_cloud_virtualization"),
    ("NET-06", "Giám sát & dự án", 3, "Giám sát lưu lượng mạng SNMP, Wireshark và triển khai hệ thống mạng doanh nghiệp.", "cpt_net_project"),

    # QA
    ("QA-01", "Nguyên lý kiểm thử & ISTQB Foundation", 4, "Các cấp độ và loại kiểm thử theo tiêu chuẩn quốc tế ISTQB.", "cpt_qa_istqb"),
    ("QA-02", "Thiết kế test case", 3, "Kỹ thuật thiết kế ca kiểm thử hộp đen và hộp trắng chuyên nghiệp.", "cpt_qa_testcase_design"),
    ("QA-03", "Kiểm thử tự động web (Selenium/Playwright)", 5, "Xây dựng khung kiểm thử tự động giao diện web với Playwright.", "cpt_qa_automation_web"),
    ("QA-04", "Kiểm thử API (Postman/REST)", 3, "Kiểm thử tự động các giao diện lập trình ứng dụng RESTful API.", "cpt_qa_api_testing"),
    ("QA-05", "Kiểm thử hiệu năng & bảo mật cơ bản", 3, "Kiểm thử tải với JMeter / k6 và quét lỗ hổng ứng dụng tự động.", "cpt_qa_performance_sec"),
    ("QA-06", "CI cho kiểm thử & dự án", 3, "Tích hợp bộ kiểm thử tự động vào quy trình CI/CD và dự án kiểm thử hoàn chỉnh.", "cpt_qa_project"),

    # GAME
    ("GAME-01", "Toán & vật lý cho game", 4, "Toán học vector, ma trận biến đổi và mô phỏng vật lý va chạm trong trò chơi.", "cpt_game_math_physics"),
    ("GAME-02", "Unity & C# cơ bản", 5, "Làm quen với Unity Editor, ngôn ngữ C# và lập trình vòng đời GameObject.", "cpt_game_unity_csharp"),
    ("GAME-03", "Game 2D", 5, "Thiết kế trò chơi 2D: Tilemap, Sprite Animation, Vật lý 2D và âm thanh.", "cpt_game_2d_dev"),
    ("GAME-04", "Game 3D, hoạt ảnh, AI nhân vật", 5, "Mô hình 3D, hệ thống chiếu sáng, NavMesh AI và máy trạng thái nhân vật.", "cpt_game_3d_ai"),
    ("GAME-05", "Đồ họa/shader cơ bản & tối ưu", 3, "Nguyên lý Shader, vật liệu Material và tối ưu hóa số khung hình game.", "cpt_game_shader_opt"),
    ("GAME-06", "Dự án game", 4, "Phát triển và xuất bản một sản phẩm trò chơi hoàn chỉnh đa màn hình.", "cpt_game_project"),

    # IOT
    ("IOT-01", "Điện tử số/analog căn bản", 4, "Mạch điện cơ bản, định luật Ohm, linh kiện thụ động và tích cực.", "cpt_iot_electronics"),
    ("IOT-02", "Arduino & vi điều khiển", 5, "Lập trình vi điều khiển AVR với Arduino: GPIO, ADC, PWM và ngắt ngoài.", "cpt_iot_arduino"),
    ("IOT-03", "ESP32/Raspberry Pi, cảm biến, UART/I2C/SPI", 5, "Vi điều khiển kết nối không dây ESP32, chuẩn truyền thông nối tiếp và đọc cảm biến.", "cpt_iot_esp32_sensors"),
    ("IOT-04", "Giao thức IoT (MQTT/HTTP/BLE) & cloud", 4, "Giao thức truyền thông nhẹ MQTT, Bluetooth Low Energy và tích hợp IoT Cloud.", "cpt_iot_protocols_cloud"),
    ("IOT-05", "RTOS & nhúng nâng cao", 3, "Hệ điều hành thời gian thực FreeRTOS, lập lịch tác vụ và đồng bộ ngắt.", "cpt_iot_rtos"),
    ("IOT-06", "Dự án IoT", 3, "Hệ thống nhà thông minh hoặc trạm quan trắc IoT hoàn chỉnh từ phần cứng tới cloud.", "cpt_iot_project"),

    # SE
    ("SE-01", "Java nâng cao: collections, streams, đồng thời", 5, "Ngôn ngữ Java hiện đại: Generics, Collections Framework, Stream API và Concurrency.", "cpt_se_java_advanced"),
    ("SE-02", "Spring Boot & REST", 5, "Xây dựng dịch vụ Backend mạnh mẽ với Spring Boot, Spring Data JPA và Spring Security.", "cpt_se_spring_boot"),
    ("SE-03", "Design pattern & Clean code", 3, "Các mẫu thiết kế phần mềm Gang of Four (GoF) và nguyên tắc Clean Code.", "cpt_se_design_patterns"),
    ("SE-04", "Microservices & thiết kế hệ thống", 4, "Kiến trúc vi dịch vụ, API Gateway, Service Discovery và thiết kế chịu tải cao.", "cpt_se_microservices"),
    ("SE-05", "Dự án", 3, "Xây dựng hệ thống phần mềm doanh nghiệp đa dịch vụ với Spring Boot và Kafka.", "cpt_se_project"),

    # CP
    ("CP-01", "Thuật toán nâng cao: DP, đồ thị, segment tree, chuỗi", 6, "Kỹ thuật giải thuật nâng cao: Quy hoạch động trạng thái, Cây phân đoạn, KMP.", "cpt_cp_advanced_algo"),
    ("CP-02", "Luyện đề & chiến thuật thi", 4, "Giải các bài toán kỳ thi ICPC, rèn luyện kỹ năng phân tích và xử lý thời gian giới hạn.", "cpt_cp_contest_prep"),
]

for code, title, weeks_cnt, desc, cpt_prefix in OTHER_MODULE_CONFIGS:
    w_specs = []
    for w in range(1, weeks_cnt + 1):
        w_title = f"{title} - Phần {w}: Kỹ năng & Thực hành chuyên sâu"
        w_objs = [
            f"Làm chủ kiến thức trọng tâm tuần {w} của học phần {code}",
            f"Áp dụng nguyên lý vào các bài tập mô phỏng thực tế",
            f"Tự kiểm tra và củng cố kiến thức chuẩn bị cho dự án",
        ]
        w_cpts = [f"{cpt_prefix}_w{w}_c1", f"{cpt_prefix}_w{w}_c2", f"{cpt_prefix}_w{w}_c3"]
        w_specs.append((w_title, w_objs, w_cpts))
    SPECIALIZED_MODULES.append(make_spec_module(code, title, desc, w_specs))

ALL_MODULES = FOUNDATION_MODULES + SPECIALIZED_MODULES

# 12 Tracks definition
TRACKS = [
    {
        "code": "WEB",
        "title": "Phát triển Web Fullstack",
        "description": "Lộ trình đào tạo lập trình viên Web Fullstack toàn diện từ nền tảng ngôn ngữ C/C++ và tư duy lập trình đến các công nghệ web hiện đại như HTML5/CSS3, JavaScript ES6+, TypeScript, React.js cho phía giao diện (Frontend) và Node.js/FastAPI kết hợp PostgreSQL cho phía máy chủ (Backend). Sinh viên được trang bị kiến thức chuyên sâu về quản lý phiên bản với Git, đóng gói container với Docker, triển khai ứng dụng lên môi trường đám mây và tối ưu hóa hiệu năng, bảo mật ứng dụng web theo chuẩn quốc tế.",
        "difficulty": 3,
        "standardWeeks": 42,
        "roles": ["Frontend Developer", "Backend Developer", "Fullstack Web Engineer", "Web Application Architect"],
        "learningOutcomes": [
            "Xây dựng giao diện web Responsive tương thích đa thiết bị bằng HTML5, CSS3, Tailwind CSS",
            "Lập trình ứng dụng Single Page tương tác cao với React, TypeScript và quản lý trạng thái",
            "Thiết kế và triển khai RESTful API hiệu năng cao với xác thực JWT và phân quyền RBAC",
            "Thao tác, thiết kế và tối ưu hóa cơ sở dữ liệu quan hệ PostgreSQL với ORM",
            "Đóng gói ứng dụng với Docker và thiết lập quy trình tự động hóa CI/CD lên nền tảng đám mây",
        ],
        "prerequisites": "Không yêu cầu kiến thức lập trình trước, chỉ cần tư duy logic cơ bản và sử dụng máy tính thành thạo.",
        "modules": [
            {"code": "FND-01", "orderIndex": 1, "isRequired": True},
            {"code": "FND-02", "orderIndex": 2, "isRequired": True},
            {"code": "FND-06", "orderIndex": 3, "isRequired": True},
            {"code": "WEB-01", "orderIndex": 4, "isRequired": True},
            {"code": "WEB-02", "orderIndex": 5, "isRequired": True},
            {"code": "FND-05", "orderIndex": 6, "isRequired": True},
            {"code": "WEB-03", "orderIndex": 7, "isRequired": True},
            {"code": "WEB-04", "orderIndex": 8, "isRequired": True},
            {"code": "WEB-05", "orderIndex": 9, "isRequired": True},
        ],
        "finalProject": {
            "title": "Hệ thống Nền tảng Học tập Trực tuyến Đa người dùng Fullstack",
            "description": "Xây dựng ứng dụng Web hoàn chỉnh bao gồm cổng học tập, diễn đàn trao đổi câu hỏi, hệ thống nộp bài tập và bảng phân tích tiến độ thời gian thực.",
            "rubric": [
                {"criteria": "Kiến trúc hệ thống, cấu trúc mã nguồn và tính an toàn bảo mật (xác thực, mã hóa, phân quyền)", "weight": 25},
                {"criteria": "Giao diện người dùng: độ nhạy (responsive), trải nghiệm tương tác mượt mà và khả năng tiếp cận (a11y)", "weight": 25},
                {"criteria": "Chất lượng API backend, thiết kế cơ sở dữ liệu chuẩn hóa và tối ưu hóa truy vấn", "weight": 25},
                {"criteria": "Quy trình triển khai tự động CI/CD, đóng gói Docker và chất lượng tài liệu kỹ thuật", "weight": 25},
            ],
        },
    },
    {
        "code": "MOB",
        "title": "Phát triển Mobile",
        "description": "Lộ trình đào tạo kỹ sư phát triển ứng dụng di động đa nền tảng chất lượng cao sử dụng Flutter và Dart. Khóa học dẫn dắt học viên từ tư duy lập trình C/C++, hướng đối tượng đến các kiến thức chuyên sâu về Widget tree, quản lý trạng thái phức tạp với BLoC/Riverpod, kết nối dịch vụ mạng, lưu trữ cục bộ offline-first và khai thác phần cứng điện thoại như GPS, camera, thông báo đẩy. Dự án thực hành trang bị đầy đủ kỹ năng để phát hành ứng dụng lên Google Play và Apple App Store.",
        "difficulty": 3,
        "standardWeeks": 36,
        "roles": ["Mobile Developer", "Flutter Engineer", "Cross-Platform App Developer", "Mobile Solutions Architect"],
        "learningOutcomes": [
            "Làm chủ ngôn ngữ Dart với Sound Null Safety và lập trình bất đồng bộ",
            "Xây dựng giao diện ứng dụng di động đẹp mắt, đạt chuẩn Material 3 và Cupertino",
            "Quản lý trạng thái ứng dụng quy mô lớn với kiến trúc BLoC hoặc Riverpod",
            "Tích hợp các dịch vụ đám mây Firebase (Auth, Firestore, Cloud Messaging)",
            "Đóng gói, ký số và phát hành ứng dụng lên các kho ứng dụng di động",
        ],
        "prerequisites": "Kiến thức tin học cơ bản, khả năng tư duy logic giải thuật.",
        "modules": [
            {"code": "FND-01", "orderIndex": 1, "isRequired": True},
            {"code": "FND-02", "orderIndex": 2, "isRequired": True},
            {"code": "FND-06", "orderIndex": 3, "isRequired": True},
            {"code": "MOB-01", "orderIndex": 4, "isRequired": True},
            {"code": "MOB-02", "orderIndex": 5, "isRequired": True},
            {"code": "MOB-03", "orderIndex": 6, "isRequired": True},
            {"code": "MOB-04", "orderIndex": 7, "isRequired": True},
            {"code": "MOB-05", "orderIndex": 8, "isRequired": True},
        ],
        "finalProject": {
            "title": "Ứng dụng Di động Quản lý Chi tiêu và Tài chính Cá nhân Thông minh",
            "description": "Ứng dụng Flutter hỗ trợ theo dõi thu chi, lập biểu đồ ngân sách, đồng bộ đám mây và hoạt động ngoại tuyến mượt mà.",
            "rubric": [
                {"criteria": "Chất lượng giao diện và trải nghiệm tương tác trên thiết bị di động", "weight": 30},
                {"criteria": "Kiến trúc quản lý trạng thái và tính ổn định khi xử lý lỗi mạng", "weight": 25},
                {"criteria": "Tính năng ngoại tuyến (offline-first) và đồng bộ dữ liệu thời gian thực", "weight": 25},
                {"criteria": "Hiệu năng ứng dụng (FPS, mức tiêu thụ pin, kích thước gói cài đặt)", "weight": 20},
            ],
        },
    },
    {
        "code": "AIML",
        "title": "Trí tuệ nhân tạo & Machine Learning",
        "description": "Chương trình đào tạo chuyên sâu về Trí tuệ nhân tạo và Học máy hiện đại. Bắt đầu từ nền tảng toán học ứng dụng (Đại số tuyến tính, Giải tích đa biến, Xác suất thống kê), học viên đi qua các thuật toán học máy cổ điển với scikit-learn, mạng nơ-ron học sâu (Deep Learning) với PyTorch, mạng tích chập thị giác máy tính và tiến tới các công nghệ tiên phong như Transformer, Mô hình ngôn ngữ lớn (LLM), kỹ thuật Retrieval-Augmented Generation (RAG) và quy trình MLOps thực chiến.",
        "difficulty": 5,
        "standardWeeks": 41,
        "roles": ["Machine Learning Engineer", "AI Research Assistant", "Computer Vision Specialist", "NLP/LLM Engineer"],
        "learningOutcomes": [
            "Hiểu bản chất toán học của các giải thuật tối ưu hóa và máy học",
            "Thực hiện thành thạo phân tích dữ liệu khám phá (EDA) với NumPy, Pandas, Matplotlib",
            "Huấn luyện và đánh giá các mô hình Machine Learning kinh điển và Deep Learning (PyTorch)",
            "Xây dựng ứng dụng Generative AI với kỹ thuật Prompt Engineering, Vector DB và RAG",
            "Đóng gói và triển khai mô hình học máy thành dịch vụ suy luận thời gian thực với MLOps",
        ],
        "prerequisites": "Kiến thức toán phổ thông vững chắc (giải tích, ma trận), tư duy logic tốt.",
        "modules": [
            {"code": "FND-09", "orderIndex": 1, "isRequired": True},
            {"code": "FND-04", "orderIndex": 2, "isRequired": True},
            {"code": "AIML-01", "orderIndex": 3, "isRequired": True},
            {"code": "AIML-02", "orderIndex": 4, "isRequired": True},
            {"code": "AIML-03", "orderIndex": 5, "isRequired": True},
            {"code": "AIML-04", "orderIndex": 6, "isRequired": True},
            {"code": "AIML-05", "orderIndex": 7, "isRequired": True},
            {"code": "AIML-06", "orderIndex": 8, "isRequired": True},
            {"code": "AIML-07", "orderIndex": 9, "isRequired": True},
        ],
        "finalProject": {
            "title": "Hệ thống Trợ lý AI Hỏi đáp Tài liệu Chuyên ngành bằng RAG và Thị giác",
            "description": "Giải pháp AI tích hợp mô hình ngôn ngữ lớn với cơ sở dữ liệu vector để trả lời câu hỏi trích dẫn nguồn từ tài liệu PDF kết hợp nhận diện hình ảnh.",
            "rubric": [
                {"criteria": "Độ chính xác của mô hình và tính đúng đắn của phương pháp đánh giá định lượng", "weight": 30},
                {"criteria": "Kiến trúc hệ thống RAG và hiệu quả truy xuất thông tin (Retrieval Precision/Recall)", "weight": 25},
                {"criteria": "Tối ưu hóa suy luận (độ trễ, sử dụng tài nguyên bộ nhớ GPU/CPU)", "weight": 25},
                {"criteria": "Quy trình MLOps, đóng gói Docker API và tài liệu hướng dẫn tái lập kết quả", "weight": 20},
            ],
        },
    },
    {
        "code": "DATA",
        "title": "Phân tích & Kỹ thuật dữ liệu",
        "description": "Lộ trình đào tạo toàn diện kết hợp giữa Phân tích dữ liệu kinh doanh (Data Analytics) và Kỹ thuật hạ tầng dữ liệu (Data Engineering). Sinh viên nắm vững ngôn ngữ SQL nâng cao, thành thạo lập trình phân tích dữ liệu với Python và Pandas, thiết kế các báo cáo điều hành chuyên nghiệp với Power BI, đồng thời làm chủ các công nghệ xây dựng đường ống dữ liệu quy mô lớn (Data Pipeline) với Apache Airflow, Apache Spark và mô hình hóa kho dữ liệu hiện đại.",
        "difficulty": 4,
        "standardWeeks": 34,
        "roles": ["Data Analyst", "Data Engineer", "BI Developer", "Data Warehouse Specialist"],
        "learningOutcomes": [
            "Phân tích dữ liệu định lượng và kiểm định thống kê ứng dụng cho bài toán kinh doanh",
            "Truy vấn SQL phức tạp với Window Functions, CTE và tối ưu hóa hiệu năng",
            "Xây dựng mô hình dữ liệu Star/Snowflake Schema và Dashboard chỉ số kinh doanh",
            "Thiết kế và tự động hóa đường ống dữ liệu ETL/ELT với Apache Airflow",
            "Xử lý dữ liệu phân tán quy mô lớn với framework Apache Spark / PySpark",
        ],
        "prerequisites": "Kỹ năng tư duy số liệu, làm việc cẩn thận với bảng biểu và logic đại số.",
        "modules": [
            {"code": "FND-09", "orderIndex": 1, "isRequired": True},
            {"code": "FND-05", "orderIndex": 2, "isRequired": True},
            {"code": "DATA-01", "orderIndex": 3, "isRequired": True},
            {"code": "DATA-02", "orderIndex": 4, "isRequired": True},
            {"code": "DATA-03", "orderIndex": 5, "isRequired": True},
            {"code": "DATA-04", "orderIndex": 6, "isRequired": True},
            {"code": "DATA-05", "orderIndex": 7, "isRequired": True},
            {"code": "DATA-06", "orderIndex": 8, "isRequired": True},
        ],
        "finalProject": {
            "title": "Nền tảng Kho Dữ liệu Thương mại Điện tử và Báo cáo Phân tích Khách hàng",
            "description": "Xây dựng toàn bộ pipeline thu thập dữ liệu giao dịch, chuyển đổi bằng Spark/Airflow vào kho dữ liệu và hiển thị phân khúc khách hàng trên Dashboard.",
            "rubric": [
                {"criteria": "Thiết kế mô hình kho dữ liệu (Fact, Dimension, SCD) và chất lượng dữ liệu", "weight": 30},
                {"criteria": "Tính ổn định và hiệu năng của đường ống dữ liệu ETL tự động", "weight": 25},
                {"criteria": "Giá trị phân tích kinh doanh và độ trực quan của Dashboard", "weight": 25},
                {"criteria": "Tài liệu kỹ thuật Data Dictionary, sơ đồ Lineage và báo cáo tổng kết", "weight": 20},
            ],
        },
    },
    {
        "code": "DEVOPS",
        "title": "DevOps & Cloud",
        "description": "Lộ trình đào tạo kỹ sư DevOps và Điện toán đám mây hiện đại. Học viên được trang bị kiến thức chuyên sâu về quản trị hệ thống Linux, tự động hóa với kịch bản Bash/Python, đóng gói ứng dụng với Docker, thiết lập quy trình tích hợp và phân phối liên tục (CI/CD) với GitHub Actions, quản lý hạ tầng đám mây dạng mã (Infrastructure as Code) bằng Terraform, điều phối cụm container với Kubernetes cùng các kỹ năng giám sát, ghi log và duy trì độ tin cậy hệ thống (SRE).",
        "difficulty": 4,
        "standardWeeks": 41,
        "roles": ["DevOps Engineer", "Cloud Engineer", "Site Reliability Engineer (SRE)", "Platform Engineer"],
        "learningOutcomes": [
            "Tự động hóa quản trị hệ thống Linux và hạ tầng mạng máy tính",
            "Đóng gói và tối ưu hóa ứng dụng đa dịch vụ bằng Docker",
            "Thiết lập đường ống CI/CD tự động kiểm thử và triển khai không gián đoạn (Zero-downtime)",
            "Quản lý hạ tầng đám mây (AWS/GCP) bằng mã với Terraform",
            "Vận hành, mở rộng quy mô và điều phối cụm container với Kubernetes",
        ],
        "prerequisites": "Kiến thức cơ bản về hệ điều hành, dòng lệnh và mạng máy tính.",
        "modules": [
            {"code": "FND-06", "orderIndex": 1, "isRequired": True},
            {"code": "FND-07", "orderIndex": 2, "isRequired": True},
            {"code": "FND-08", "orderIndex": 3, "isRequired": True},
            {"code": "FND-09", "orderIndex": 4, "isRequired": True},
            {"code": "DEVOPS-01", "orderIndex": 5, "isRequired": True},
            {"code": "DEVOPS-02", "orderIndex": 6, "isRequired": True},
            {"code": "DEVOPS-03", "orderIndex": 7, "isRequired": True},
            {"code": "DEVOPS-04", "orderIndex": 8, "isRequired": True},
            {"code": "DEVOPS-05", "orderIndex": 9, "isRequired": True},
            {"code": "DEVOPS-06", "orderIndex": 10, "isRequired": True},
            {"code": "DEVOPS-07", "orderIndex": 11, "isRequired": True},
        ],
        "finalProject": {
            "title": "Hạ tầng Đám mây Tự động Hóa Hoàn chỉnh Triển khai Cụm Microservices trên Kubernetes",
            "description": "Xây dựng hạ tầng AWS bằng Terraform, triển khai cụm ứng dụng microservices qua GitOps, tích hợp hệ thống giám sát Prometheus và Grafana cảnh báo tự động.",
            "rubric": [
                {"criteria": "Tính mô-đun và chuẩn mực của mã nguồn Terraform (IaC)", "weight": 25},
                {"criteria": "Độ hoàn thiện của đường ống CI/CD và chiến lược triển khai (Rolling/Canary)", "weight": 25},
                {"criteria": "Cấu hình Kubernetes (Ingress, HPA, NetworkPolicy, Resource limits)", "weight": 25},
                {"criteria": "Hệ thống giám sát, nhật ký (Observability) và cơ chế cảnh báo sự cố", "weight": 25},
            ],
        },
    },
    {
        "code": "SEC",
        "title": "An toàn thông tin",
        "description": "Lộ trình đào tạo chuyên gia An toàn thông tin và An ninh mạng thực chiến. Chương trình đi sâu từ nền tảng mật mã học ứng dụng, rà quét và phòng thủ các lỗ hổng ứng dụng web theo chuẩn OWASP Top 10, thực hành kiểm thử xâm nhập (Penetration Testing) trên môi trường mô phỏng, bảo vệ an toàn hạ tầng mạng máy tính và hệ điều hành, đến phân tích mã độc và kỹ thuật điều tra số kỹ thuật số (Digital Forensics).",
        "difficulty": 5,
        "standardWeeks": 42,
        "roles": ["Information Security Analyst", "Penetration Tester (Ethical Hacker)", "SOC Analyst", "Security Engineer"],
        "learningOutcomes": [
            "Hiểu và áp dụng các cơ chế mã hóa, hàm băm và chữ ký số an toàn",
            "Phát hiện và đề xuất biện pháp khắc phục các lỗ hổng bảo mật web theo chuẩn OWASP",
            "Thực hiện quy trình kiểm thử xâm nhập có phương pháp và tuân thủ pháp luật",
            "Cấu hình hệ thống phòng thủ mạng: tường lửa, phát hiện xâm nhập IDS/IPS",
            "Thu thập bằng chứng số và phân tích tĩnh/động hành vi mã độc cơ bản",
        ],
        "prerequisites": "Kiến thức vững về hệ điều hành Linux, mạng máy tính và lập trình C/Python.",
        "modules": [
            {"code": "FND-01", "orderIndex": 1, "isRequired": True},
            {"code": "FND-06", "orderIndex": 2, "isRequired": True},
            {"code": "FND-07", "orderIndex": 3, "isRequired": True},
            {"code": "FND-08", "orderIndex": 4, "isRequired": True},
            {"code": "SEC-01", "orderIndex": 5, "isRequired": True},
            {"code": "SEC-02", "orderIndex": 6, "isRequired": True},
            {"code": "SEC-03", "orderIndex": 7, "isRequired": True},
            {"code": "SEC-04", "orderIndex": 8, "isRequired": True},
            {"code": "SEC-05", "orderIndex": 9, "isRequired": True},
            {"code": "SEC-06", "orderIndex": 10, "isRequired": True},
        ],
        "finalProject": {
            "title": "Báo cáo Đánh giá An toàn Thông tin và Kiểm thử Xâm nhập Hệ thống Doanh nghiệp Giả định",
            "description": "Thực hiện kiểm thử xâm nhập toàn diện trên hệ thống web và mạng mô phỏng, khai thác lỗ hổng có bằng chứng và lập báo cáo khắc phục chi tiết.",
            "rubric": [
                {"criteria": "Phương pháp luận thu thập thông tin và độ bao phủ đánh giá lỗ hổng", "weight": 30},
                {"criteria": "Bằng chứng khai thác chứng minh tác động (Proof of Concept) chuẩn xác", "weight": 25},
                {"criteria": "Chất lượng đề xuất giải pháp vá lỗi và khắc phục rủi ro chi tiết", "weight": 25},
                {"criteria": "Tính chuyên nghiệp của báo cáo kỹ thuật và báo cáo tóm tắt cho lãnh đạo", "weight": 20},
            ],
        },
    },
    {
        "code": "NET",
        "title": "Mạng & Hệ thống",
        "description": "Chương trình chuyên sâu về Quản trị mạng và Hệ thống máy chủ doanh nghiệp. Học viên được đào tạo bài bản các kiến thức tương đương chuẩn CCNA về định tuyến và chuyển mạch (VLAN, OSPF, ACL, NAT), quản trị hệ điều hành máy chủ Linux và Windows Server với Active Directory, thiết lập hạ tầng ảo hóa và mạng trên môi trường đám mây kết hợp giám sát lưu lượng mạng bằng các công cụ chuyên dụng.",
        "difficulty": 3,
        "standardWeeks": 37,
        "roles": ["Network Administrator", "System Administrator (SysAdmin)", "Network Engineer", "IT Infrastructure Specialist"],
        "learningOutcomes": [
            "Cấu hình và khắc phục sự cố trên thiết bị chuyển mạch Switch và định tuyến Router",
            "Thiết kế và triển khai mô hình mạng phân chia VLAN, OSPF và quy tắc bảo mật ACL",
            "Quản trị hệ thống máy chủ Linux cung cấp dịch vụ mạng DNS, DHCP, Web, Mail",
            "Cài đặt và cấu hình dịch vụ miền Active Directory trên Windows Server",
            "Triển khai hạ tầng mạng ảo hóa và giám sát trạng thái hệ thống mạng 24/7",
        ],
        "prerequisites": "Kiến thức căn bản về phần cứng máy tính và kiến trúc mạng Internet.",
        "modules": [
            {"code": "FND-06", "orderIndex": 1, "isRequired": True},
            {"code": "FND-07", "orderIndex": 2, "isRequired": True},
            {"code": "FND-08", "orderIndex": 3, "isRequired": True},
            {"code": "NET-01", "orderIndex": 4, "isRequired": True},
            {"code": "NET-02", "orderIndex": 5, "isRequired": True},
            {"code": "NET-03", "orderIndex": 6, "isRequired": True},
            {"code": "NET-04", "orderIndex": 7, "isRequired": True},
            {"code": "NET-05", "orderIndex": 8, "isRequired": True},
            {"code": "NET-06", "orderIndex": 9, "isRequired": True},
        ],
        "finalProject": {
            "title": "Thiết kế và Triển khai Hạ tầng Mạng Doanh nghiệp Đa chi nhánh An toàn",
            "description": "Mô phỏng hạ tầng mạng cho công ty đa chi nhánh với định tuyến OSPF, kết nối VPN bảo mật, hệ thống dịch vụ Linux/Windows và giải pháp giám sát tập trung.",
            "rubric": [
                {"criteria": "Tính tối ưu của sơ đồ thiết kế mạng và phân bổ dải địa chỉ IP", "weight": 25},
                {"criteria": "Cấu hình chính xác các giao thức mạng (VLAN, OSPF, NAT, ACL, VPN)", "weight": 30},
                {"criteria": "Khả năng vận hành ổn định của các dịch vụ máy chủ và phân quyền", "weight": 25},
                {"criteria": "Tài liệu sơ đồ mạng (Network Topology) và quy trình ứng cứu sự cố", "weight": 20},
            ],
        },
    },
    {
        "code": "QA",
        "title": "Kiểm thử phần mềm",
        "description": "Lộ trình đào tạo chuyên nghiệp cho kỹ sư Kiểm thử phần mềm (Software Quality Assurance). Chương trình bao phủ toàn diện từ lý thuyết kiểm thử theo tiêu chuẩn quốc tế ISTQB Foundation, kỹ thuật thiết kế ca kiểm thử tối ưu, đến kiểm thử tự động (Automation Testing) giao diện web với Playwright/Selenium, kiểm thử API với Postman/REST, kiểm thử hiệu năng với JMeter và tích hợp kiểm thử tự động vào đường ống CI/CD.",
        "difficulty": 2,
        "standardWeeks": 30,
        "roles": ["Manual QA Tester", "Automation QA Engineer", "Software Test Analyst", "QA Lead"],
        "learningOutcomes": [
            "Nắm vững các thuật ngữ, cấp độ và kỹ thuật kiểm thử theo chuẩn ISTQB",
            "Thiết kế tài liệu Test Plan, Test Cases và quản lý lỗi trên Jira/Bugzilla",
            "Xây dựng khung kiểm thử tự động (Automation Framework) cho giao diện Web với Playwright",
            "Tự động hóa kiểm thử API và xác thực dữ liệu phản hồi JSON",
            "Đo lường hiệu năng chịu tải của hệ thống và tích hợp kiểm thử vào CI/CD",
        ],
        "prerequisites": "Khả năng quan sát chi tiết, tính tỉ mỉ và tư duy logic căn bản.",
        "modules": [
            {"code": "FND-01", "orderIndex": 1, "isRequired": True},
            {"code": "FND-10", "orderIndex": 2, "isRequired": True},
            {"code": "QA-01", "orderIndex": 3, "isRequired": True},
            {"code": "QA-02", "orderIndex": 4, "isRequired": True},
            {"code": "QA-03", "orderIndex": 5, "isRequired": True},
            {"code": "QA-04", "orderIndex": 6, "isRequired": True},
            {"code": "QA-05", "orderIndex": 7, "isRequired": True},
            {"code": "QA-06", "orderIndex": 8, "isRequired": True},
        ],
        "finalProject": {
            "title": "Bộ Khung Kiểm thử Tự động Toàn diện (E2E & API) cho Nền tảng Ứng dụng Web",
            "description": "Xây dựng khung kiểm thử tự động hóa hoàn chỉnh bao gồm kiểm thử giao diện bằng Playwright, kiểm thử API, báo cáo kiểm thử Allure Report và tích hợp GitHub Actions.",
            "rubric": [
                {"criteria": "Độ bao phủ của ca kiểm thử (Test Coverage) và tính đại diện của kịch bản", "weight": 30},
                {"criteria": "Chất lượng mã nguồn framework tự động (mô hình Page Object Model, tính tái sử dụng)", "weight": 25},
                {"criteria": "Tự động hóa kiểm thử API và độ chịu lỗi khi chạy song song", "weight": 25},
                {"criteria": "Báo cáo kiểm định kết quả trực quan và tích hợp đường ống CI/CD", "weight": 20},
            ],
        },
    },
    {
        "code": "GAME",
        "title": "Lập trình Game",
        "description": "Lộ trình đào tạo lập trình viên phát triển trò chơi điện tử đa nền tảng với engine Unity và ngôn ngữ C#. Chương trình trang bị nền tảng toán học và vật lý mô phỏng chuyển động, thiết kế cơ chế trò chơi 2D, phát triển môi trường game 3D với hệ thống ánh sáng, hoạt ảnh nhân vật và trí tuệ nhân tạo (Game AI), làm quen với lập trình đổ bóng (Shader) và tối ưu hóa hiệu năng để phát hành game mượt mà.",
        "difficulty": 4,
        "standardWeeks": 37,
        "roles": ["Game Developer", "Unity Programmer", "Gameplay Engineer", "Technical Artist"],
        "learningOutcomes": [
            "Làm chủ ngôn ngữ lập trình C# hướng đối tượng trong engine Unity",
            "Ứng dụng toán học vector và hệ thống vật lý (Physics 2D/3D) điều khiển chuyển động",
            "Xây dựng cơ chế Gameplay, hệ thống điểm số, túi đồ và giao diện UI trò chơi",
            "Lập trình trí tuệ nhân tạo cho nhân vật không người chơi (NPC AI, NavMesh, State Machine)",
            "Tối ưu hóa tài nguyên đồ họa và đóng gói trò chơi xuất bản đa nền tảng",
        ],
        "prerequisites": "Tư duy toán hình học không gian, đam mê trò chơi điện tử và lập trình.",
        "modules": [
            {"code": "FND-01", "orderIndex": 1, "isRequired": True},
            {"code": "FND-02", "orderIndex": 2, "isRequired": True},
            {"code": "GAME-01", "orderIndex": 3, "isRequired": True},
            {"code": "GAME-02", "orderIndex": 4, "isRequired": True},
            {"code": "GAME-03", "orderIndex": 5, "isRequired": True},
            {"code": "GAME-04", "orderIndex": 6, "isRequired": True},
            {"code": "GAME-05", "orderIndex": 7, "isRequired": True},
            {"code": "GAME-06", "orderIndex": 8, "isRequired": True},
        ],
        "finalProject": {
            "title": "Trò chơi Hành động Phiêu lưu 3D Hoàn chỉnh với Hệ thống Nhiệm vụ và AI",
            "description": "Phát triển một trò chơi 3D hoàn chỉnh có cơ chế chiến đấu, cây kỹ năng nhân vật, kẻ thù AI tuần tra/truy đuổi, âm thanh sống động và tối ưu hiệu năng ổn định 60 FPS.",
            "rubric": [
                {"criteria": "Độ mượt mà và cảm giác điều khiển gameplay (Game Feel & Mechanics)", "weight": 30},
                {"criteria": "Thiết kế kiến trúc mã nguồn C# sạch và quản lý trạng thái trò chơi", "weight": 25},
                {"criteria": "Hệ thống AI nhân vật, điều hướng đường đi và tương tác môi trường", "weight": 25},
                {"criteria": "Tối ưu hóa hiệu năng render (Draw calls, Batches, FPS)", "weight": 20},
            ],
        },
    },
    {
        "code": "IOT",
        "title": "Hệ thống nhúng & IoT",
        "description": "Lộ trình đào tạo kỹ sư Hệ thống nhúng và Internet of Things (IoT). Học viên được trang bị kiến thức từ mạch điện tử số và tương tự, lập trình vi điều khiển AVR/Arduino và vi xử lý 32-bit ESP32, kết nối và đọc dữ liệu từ các cảm biến qua các giao thức nối tiếp (UART, I2C, SPI), truyền thông không dây với Wi-Fi/Bluetooth/MQTT lên nền tảng đám mây, đến lập trình hệ điều hành thời gian thực (FreeRTOS).",
        "difficulty": 4,
        "standardWeeks": 35,
        "roles": ["Embedded Software Engineer", "IoT Firmware Developer", "Hardware Integration Specialist", "IoT Solutions Engineer"],
        "learningOutcomes": [
            "Hiểu nguyên lý hoạt động của mạch điện tử, đọc sơ đồ nguyên lý phần cứng",
            "Lập trình điều khiển thanh ghi, ngắt và ngoại vi vi điều khiển với C/C++",
            "Giao tiếp thành thạo các chuẩn truyền thông công nghiệp UART, I2C, SPI",
            "Kết nối thiết bị IoT với máy chủ đám mây qua giao thức mạng nhẹ MQTT và HTTP",
            "Lập trình đa nhiệm thời gian thực với hệ điều hành nhúng FreeRTOS",
        ],
        "prerequisites": "Kiến thức vật lý điện tử cơ bản, kỹ năng lập trình C/C++ nền tảng.",
        "modules": [
            {"code": "FND-01", "orderIndex": 1, "isRequired": True},
            {"code": "FND-02", "orderIndex": 2, "isRequired": True},
            {"code": "IOT-01", "orderIndex": 3, "isRequired": True},
            {"code": "IOT-02", "orderIndex": 4, "isRequired": True},
            {"code": "IOT-03", "orderIndex": 5, "isRequired": True},
            {"code": "IOT-04", "orderIndex": 6, "isRequired": True},
            {"code": "IOT-05", "orderIndex": 7, "isRequired": True},
            {"code": "IOT-06", "orderIndex": 8, "isRequired": True},
        ],
        "finalProject": {
            "title": "Hệ thống Trạm Giám sát Môi trường Nông nghiệp Thông minh Kết nối Đám mây",
            "description": "Thiết kế phần cứng và firmware thu thập nhiệt độ, độ ẩm, chất lượng không khí qua cảm biến, hiển thị OLED, truyền dữ liệu qua MQTT về Dashboard quản trị.",
            "rubric": [
                {"criteria": "Thiết kế phần cứng an toàn, độ chính xác của mạch đọc cảm biến", "weight": 25},
                {"criteria": "Chất lượng firmware C/C++ nhúng, quản lý tác vụ RTOS và chống treo (Watchdog)", "weight": 30},
                {"criteria": "Độ tin cậy của giao thức truyền thông MQTT và bảo mật kết nối", "weight": 25},
                {"criteria": "Khả năng tiết kiệm năng lượng (Sleep modes) và tài liệu hướng dẫn kỹ thuật", "weight": 20},
            ],
        },
    },
    {
        "code": "SE",
        "title": "Backend Java & Kiến trúc phần mềm",
        "description": "Lộ trình đào tạo kỹ sư phần mềm chuyên sâu về kiến trúc hệ thống lớn và phát triển ứng dụng Backend với hệ sinh thái Java doanh nghiệp. Khóa học bao phủ toàn diện từ lập trình C++ nâng cao, cấu trúc dữ liệu và giải thuật phức tạp, cơ sở dữ liệu quan hệ, kỹ năng Java hiện đại (Streams, Concurrency, JVM), xây dựng dịch vụ web mạnh mẽ với Spring Boot, áp dụng các mẫu thiết kế (Design Patterns), thiết kế kiến trúc vi dịch vụ (Microservices) đến kỹ thuật xử lý dữ liệu chịu tải cao.",
        "difficulty": 5,
        "standardWeeks": 47,
        "roles": ["Backend Java Developer", "Software Engineer", "Systems Architect", "Enterprise Solutions Specialist"],
        "learningOutcomes": [
            "Nắm vững lập trình Java nâng cao, kiến trúc máy ảo JVM và xử lý đa luồng",
            "Xây dựng dịch vụ Backend quy mô doanh nghiệp với Spring Boot, Spring Security và JPA",
            "Áp dụng thành thạo các mẫu thiết kế hướng đối tượng (GoF Design Patterns)",
            "Thiết kế kiến trúc hệ thống phân tán chịu tải cao (High Concurrency & Scalability)",
            "Triển khai kiến trúc Microservices với giao tiếp bất đồng bộ qua hàng đợi thông điệp",
        ],
        "prerequisites": "Nền tảng lập trình hướng đối tượng vững chắc, tư duy cấu trúc dữ liệu tốt.",
        "modules": [
            {"code": "FND-01", "orderIndex": 1, "isRequired": True},
            {"code": "FND-02", "orderIndex": 2, "isRequired": True},
            {"code": "FND-03", "orderIndex": 3, "isRequired": True},
            {"code": "FND-05", "orderIndex": 4, "isRequired": True},
            {"code": "FND-10", "orderIndex": 5, "isRequired": True},
            {"code": "SE-01", "orderIndex": 6, "isRequired": True},
            {"code": "SE-02", "orderIndex": 7, "isRequired": True},
            {"code": "SE-03", "orderIndex": 8, "isRequired": True},
            {"code": "SE-04", "orderIndex": 9, "isRequired": True},
            {"code": "SE-05", "orderIndex": 10, "isRequired": True},
        ],
        "finalProject": {
            "title": "Hệ thống Cổng Thanh toán Điện tử và Ví Tiền Kỹ thuật số Chịu tải Cao",
            "description": "Xây dựng hệ thống tài chính xử lý giao dịch đồng thời với Spring Boot, PostgreSQL phân vùng, Redis bộ nhớ đệm và đảm bảo tính nhất quán dữ liệu ACID.",
            "rubric": [
                {"criteria": "Thiết kế kiến trúc hệ thống và đảm bảo tính toàn vẹn giao dịch tài chính", "weight": 30},
                {"criteria": "Khả năng xử lý đồng thời (Concurrency control, Optimistic/Pessimistic locking)", "weight": 25},
                {"criteria": "Hiệu năng chịu tải cao và chiến lược bộ đệm đa tầng (Caching strategy)", "weight": 25},
                {"criteria": "Độ bao phủ của kiểm thử đơn vị, kiểm thử tích hợp và tài liệu thiết kế", "weight": 20},
            ],
        },
    },
    {
        "code": "CP",
        "title": "Thuật toán nâng cao & lập trình thi đấu",
        "description": "Lộ trình đào tạo chuyên sâu dành cho sinh viên đam mê giải thuật đỉnh cao và định hướng thi đấu lập trình các kỳ thi Olympic Tin học, ICPC hoặc phỏng vấn kỹ thuật vào các tập đoàn công nghệ lớn. Khóa học đào sâu các cấu trúc dữ liệu nâng cao (Segment Tree, Fenwick Tree, Trie), quy hoạch động nâng cao, giải thuật hình học tính toán, luồng cực đại trên đồ thị và rèn luyện tư duy tối ưu hóa tốc độ thực thi đến từng mili-giây.",
        "difficulty": 5,
        "standardWeeks": 33,
        "roles": ["Competitive Programmer", "Algorithm Engineer", "Core Infrastructure Developer", "Quantitative Developer"],
        "learningOutcomes": [
            "Làm chủ các cấu trúc dữ liệu chuyên biệt: Segment Tree, Fenwick Tree, Disjoint Set",
            "Cài đặt thành thạo các thuật toán đồ thị nâng cao: Luồng cực đại, Cặp ghép cực đại, Khớp và cầu",
            "Giải quyết các bài toán quy hoạch động phức tạp kết hợp cấu trúc dữ liệu tối ưu hóa",
            "Phân tích và chứng minh tính đúng đắn, giới hạn thời gian/không gian của giải thuật",
            "Rèn luyện kỹ năng giải quyết vấn đề nhanh dưới áp lực thời gian trong các kỳ thi",
        ],
        "prerequisites": "Kiến thức vững vàng về C++ STL và cấu trúc dữ liệu giải thuật cơ bản.",
        "modules": [
            {"code": "FND-01", "orderIndex": 1, "isRequired": True},
            {"code": "FND-02", "orderIndex": 2, "isRequired": True},
            {"code": "FND-03", "orderIndex": 3, "isRequired": True},
            {"code": "FND-04", "orderIndex": 4, "isRequired": True},
            {"code": "CP-01", "orderIndex": 5, "isRequired": True},
            {"code": "CP-02", "orderIndex": 6, "isRequired": True},
        ],
        "finalProject": {
            "title": "Hệ thống Nền tảng Chấm Bài Tự động và Đấu trường Giải thuật Trực tuyến",
            "description": "Xây dựng hệ thống đấu trường giải thuật hỗ trợ nộp bài, chấm điểm tự động trong sandbox an toàn và đánh giá xếp hạng ELO người chơi.",
            "rubric": [
                {"criteria": "Độ bảo mật và tính chính xác của môi trường sandbox chấm mã nguồn tự động", "weight": 30},
                {"criteria": "Khả năng xử lý hàng đợi nộp bài đồng thời chịu tải cao", "weight": 25},
                {"criteria": "Ngân hàng bài tập giải thuật mẫu đạt chuẩn ICPC với bộ test phong phú", "weight": 25},
                {"criteria": "Giao diện bảng xếp hạng thời gian thực và trải nghiệm thi đấu", "weight": 20},
            ],
        },
    },
]

def main():
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": "1.0",
        "description": "Chương trình đào tạo chuẩn 12 lĩnh vực CNTT tại AI Learning Hub",
        "modules": ALL_MODULES,
        "tracks": TRACKS,
    }
    with OUT_PATH.open("w", encoding="utf-8") as f:
        yaml.dump(payload, f, allow_unicode=True, sort_keys=False)
    print(f"Generated tracks.yaml successfully at {OUT_PATH}")
    print(f"Total modules: {len(ALL_MODULES)}")
    print(f"Total tracks: {len(TRACKS)}")

if __name__ == "__main__":
    main()
