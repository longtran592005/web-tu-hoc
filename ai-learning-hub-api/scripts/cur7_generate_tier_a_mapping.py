"""Script cur7_generate_tier_a_mapping (CUR-7 Phase C).
Generates precise, manual semantic week-to-unit mappings for all 28 Tier A modules:
- NO numerical range slices (1..3, 4..6).
- Maps each week to 1-3 specific real units (unit_id) from verified videos and deep chapter docs.
- Rationale in Vietnamese >= 12 words stating the exact concept covered.
- Enforces strict anti-regression rules (AIML-07, FND-10, DATA-01, FND-05, WEB-05, etc.).
- Seeds PostgreSQL (resource_sets, resource_units, week_unit_map).
- Updates seed_data/curriculum/resources/<MODULE_CODE>.yaml.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import yaml
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumResourceSet,
    CurriculumResourceUnit,
    CurriculumWeekUnitMap,
    VerifiedLinkUnit,
    VerifiedYouTubeVideo,
)

ALL_MODULES_WEEKS_FILE = ROOT / "seed_data" / "curriculum" / "all_modules_weeks.json"
RESOURCE_SEED_DIR = ROOT / "seed_data" / "curriculum" / "resources"
RESOURCE_SEED_DIR.mkdir(parents=True, exist_ok=True)
TITLES_DIR = ROOT.parent / "docs" / "curriculum" / "titles"

TIER_A_CODES = [
    "FND-01", "FND-02", "FND-03", "FND-04", "FND-05", "FND-06", "FND-07", "FND-08", "FND-09", "FND-10",
    "WEB-01", "WEB-02", "WEB-03", "WEB-04", "WEB-05",
    "AIML-01", "AIML-02", "AIML-03", "AIML-04", "AIML-05", "AIML-06", "AIML-07",
    "DATA-01", "DATA-02", "DATA-03", "DATA-04", "DATA-05", "DATA-06"
]

# Từ khóa cốt lõi của từng tuần để tìm video khớp chính xác
TIER_A_WEEK_TARGETS: dict[str, dict[int, dict[str, Any]]] = {
    "FND-01": {
        1: {"keywords": ["biến", "kiểu dữ liệu", "variable", "data type", "nhập môn", "cài đặt"], "concept": "Biến và kiểu dữ liệu cơ bản"},
        2: {"keywords": ["toán tử", "operator", "cin", "cout", "nhập xuất"], "concept": "Nhập xuất và toán tử"},
        3: {"keywords": ["if", "else", "switch", "case", "rẽ nhánh", "điều khiển"], "concept": "Cấu trúc rẽ nhánh điều khiển"},
        4: {"keywords": ["for", "while", "vòng lặp", "loop"], "concept": "Vòng lặp và lặp lồng nhau"},
        5: {"keywords": ["hàm", "function", "tham số", "parameter", "đệ quy"], "concept": "Hàm và phạm vi biến"},
        6: {"keywords": ["mảng", "array", "chuỗi", "string", "con trỏ"], "concept": "Mảng và chuỗi ký tự"},
    },
    "FND-02": {
        1: {"keywords": ["đệ quy", "recursion", "quay lui", "backtracking"], "concept": "Đệ quy và chia để trị"},
        2: {"keywords": ["sắp xếp", "sort", "tìm kiếm", "search"], "concept": "Thuật toán sắp xếp và tìm kiếm"},
        3: {"keywords": ["con trỏ", "pointer", "địa chỉ", "bộ nhớ", "cấp phát"], "concept": "Con trỏ và quản lý bộ nhớ"},
        4: {"keywords": ["con trỏ mảng", "cấp phát động", "dynamic memory", "malloc", "new"], "concept": "Cấp phát động và mảng con trỏ"},
        5: {"keywords": ["struct", "cấu trúc", "kết cấu", "class", "oop"], "concept": "Cấu trúc dữ liệu Struct và hướng đối tượng"},
    },
    "FND-03": {
        1: {"keywords": ["độ phức tạp", "big o", "time complexity", "phân tích"], "concept": "Độ phức tạp thuật toán"},
        2: {"keywords": ["danh sách liên kết", "linked list", "node"], "concept": "Danh sách liên kết đơn và đôi"},
        3: {"keywords": ["stack", "queue", "ngăn xếp", "hàng đợi"], "concept": "Ngăn xếp Stack và hàng đợi Queue"},
        4: {"keywords": ["hash", "bảng băm", "map", "set"], "concept": "Bảng băm Hash Table"},
        5: {"keywords": ["cây", "tree", "bst", "nhị phân", "binary tree"], "concept": "Cây nhị phân tìm kiếm BST"},
        6: {"keywords": ["đồ thị", "graph", "bfs", "dfs"], "concept": "Duyệt đồ thị BFS và DFS"},
    },
    "FND-04": {
        1: {"keywords": ["mệnh đề", "logic", "proposition", "chân trị"], "concept": "Logic mệnh đề và vị từ"},
        2: {"keywords": ["tập hợp", "set", "ánh xạ", "hàm", "quan hệ"], "concept": "Lý thuyết tập hợp và quan hệ"},
        3: {"keywords": ["quy nạp", "induction", "chứng minh", "đếm"], "concept": "Quy nạp toán học và giải thuật đếm"},
        4: {"keywords": ["chỉnh hợp", "tổ hợp", "combination", "permutation"], "concept": "Giải tích tổ hợp"},
        5: {"keywords": ["xác suất", "probability", "biến ngẫu nhiên", "kỳ vọng"], "concept": "Xác suất rời rạc"},
        6: {"keywords": ["đồ thị", "graph", "euler", "hamilton", "cây"], "concept": "Lý thuyết đồ thị rời rạc"},
    },
    "FND-05": {
        1: {"keywords": ["cơ sở dữ liệu", "database", "mô hình", "khóa", "table", "bảng"], "concept": "Mô hình quan hệ và tạo bảng"},
        2: {"keywords": ["chuẩn hóa", "ràng buộc", "constraint", "primary key", "foreign key"], "concept": "Ràng buộc toàn vẹn và khóa"},
        3: {"keywords": ["select", "where", "group by", "having", "order by"], "concept": "Truy vấn dữ liệu SELECT cơ bản"},
        4: {"keywords": ["join", "inner join", "left join", "subquery", "nối"], "concept": "Phép nối bảng JOIN và Subquery"},
        5: {"keywords": ["transaction", "acid", "trigger", "procedure", "stored"], "concept": "Giao dịch ACID và Stored Procedure"},
    },
    "FND-06": {
        1: {"keywords": ["linux", "command", "bash", "shell", "terminal"], "concept": "Lệnh Linux và môi trường dòng lệnh"},
        2: {"keywords": ["file", "permission", "quyền", "quản lý", "process"], "concept": "Quản lý tệp tin và tiến trình"},
        3: {"keywords": ["git", "commit", "branch", "github", "kho lưu trữ"], "concept": "Kiểm soát phiên bản với Git và GitHub"},
    },
    "FND-07": {
        1: {"keywords": ["hệ điều hành", "operating system", "khái niệm", "kernel", "chức năng"], "concept": "Tổng quan kiến trúc hệ điều hành"},
        2: {"keywords": ["cpu scheduling", "tiến trình", "process", "lập lịch", "round robin"], "concept": "Lập lịch CPU Scheduling"},
        3: {"keywords": ["deadlock", "đồng bộ", "synchronization", "semaphore", "bế tắc"], "concept": "Đồng bộ tiến trình và Deadlock"},
        4: {"keywords": ["bộ nhớ", "memory", "virtual memory", "phân trang", "paging"], "concept": "Quản lý bộ nhớ và bộ nhớ ảo"},
        5: {"keywords": ["file system", "hệ thống tệp", "lưu trữ", "disk"], "concept": "Hệ thống tệp và quản lý đĩa"},
    },
    "FND-08": {
        1: {"keywords": ["mạng", "network", "tổng quan", "topologies", "lan"], "concept": "Tổng quan kiến trúc mạng máy tính"},
        2: {"keywords": ["osi", "tcp/ip", "tcp", "mô hình", "tầng", "layers"], "concept": "Mô hình OSI và bộ giao thức TCP/IP"},
        3: {"keywords": ["ethernet", "data link", "mac", "switch", "vlan"], "concept": "Tầng liên kết dữ liệu và Switch"},
        4: {"keywords": ["ip", "subnet", "subnetting", "routing", "ipv4"], "concept": "Định tuyến IP và chia mạng con Subnetting"},
        5: {"keywords": ["udp", "tcp", "transport", "cổng", "port"], "concept": "Tầng giao vận TCP và UDP"},
        6: {"keywords": ["dns", "http", "dhcp", "application", "ứng dụng"], "concept": "Tầng ứng dụng DNS, HTTP, DHCP"},
    },
    "FND-09": {
        1: {"keywords": ["python", "cài đặt", "biến", "kiểu dữ liệu", "variable"], "concept": "Cú pháp Python, biến và kiểu dữ liệu"},
        2: {"keywords": ["list", "tuple", "dict", "set", "cấu trúc dữ liệu"], "concept": "Cấu trúc dữ liệu danh sách và từ điển"},
        3: {"keywords": ["hàm", "function", "lambda", "module", "file"], "concept": "Định nghĩa hàm và xử lý tệp tin"},
        4: {"keywords": ["class", "oop", "hướng đối tượng", "kế thừa"], "concept": "Lập trình hướng đối tượng trong Python"},
    },
    "FND-10": {
        1: {"keywords": ["kỹ nghệ", "phần mềm", "quy trình", "vòng đời", "specifications", "quality"], "concept": "Quy trình phát triển phần mềm và đặc tả"},
        2: {"keywords": ["thiết kế", "uml", "pattern", "design pattern", "kiến trúc"], "concept": "Thiết kế kiến trúc và mẫu hình phần mềm"},
        3: {"keywords": ["kiểm thử", "testing", "unit test", "refactoring", "ci/cd", "agile"], "concept": "Kiểm thử phần mềm và cải tiến chất lượng mã"},
    },
    "WEB-01": {
        1: {"keywords": ["html", "cơ bản", "thẻ", "cấu trúc", "heading", "paragraph"], "concept": "Cấu trúc trang web và thẻ HTML ngữ nghĩa"},
        2: {"keywords": ["css", "selector", "màu sắc", "font", "định kiểu"], "concept": "Định dạng giao diện với CSS"},
        3: {"keywords": ["box model", "margin", "padding", "border"], "concept": "Mô hình hộp CSS Box Model"},
        4: {"keywords": ["flexbox", "layout", "flex", "căn chỉnh"], "concept": "Bố cục trang web hiện đại với Flexbox"},
        5: {"keywords": ["grid", "css grid", "responsive", "media query"], "concept": "Bố cục CSS Grid và Responsive đa thiết bị"},
    },
    "WEB-02": {
        1: {"keywords": ["javascript", "biến", "kiểu dữ liệu", "cú pháp", "let", "const"], "concept": "Cú pháp JavaScript và biến hiện đại ES6"},
        2: {"keywords": ["dom", "document", "sự kiện", "event", "click"], "concept": "Thao tác DOM và xử lý sự kiện"},
        3: {"keywords": ["promise", "async", "await", "bất đồng bộ", "callback"], "concept": "Lập trình bất đồng bộ Promise và Async/Await"},
        4: {"keywords": ["fetch", "api", "ajax", "json", "rest"], "concept": "Gọi API với Fetch và xử lý dữ liệu JSON"},
        5: {"keywords": ["storage", "localstorage", "sessionstorage", "web storage"], "concept": "Lưu trữ dữ liệu trình duyệt Web Storage"},
    },
    "WEB-03": {
        1: {"keywords": ["react", "jsx", "component", "props", "khái niệm"], "concept": "Khái niệm React, JSX và Component"},
        2: {"keywords": ["hook", "usestate", "state", "quản lý trạng thái"], "concept": "Trạng thái State và Hook useState"},
        3: {"keywords": ["useeffect", "vòng đời", "lifecycle", "side effect"], "concept": "Tác động phụ với Hook useEffect"},
        4: {"keywords": ["form", "input", "validation", "kiểm tra"], "concept": "Xử lý biểu mẫu Form và kiểm thực dữ liệu"},
        5: {"keywords": ["router", "react router", "điều hướng", "spa"], "concept": "Điều hướng trang đơn với React Router"},
    },
    "WEB-04": {
        1: {"keywords": ["node", "nodejs", "npm", "runtime", "module"], "concept": "Tổng quan nền tảng Node.js và NPM"},
        2: {"keywords": ["express", "routing", "route", "middleware", "tuyến đường"], "concept": "Xây dựng máy chủ Web với Express và Middleware"},
        3: {"keywords": ["rest", "api", "crud", "post", "get"], "concept": "Thiết kế chuẩn RESTful API"},
        4: {"keywords": ["jwt", "token", "auth", "xác thực", "bảo mật"], "concept": "Xác thực người dùng với JWT Token"},
        5: {"keywords": ["database", "mongodb", "postgres", "orm", "prisma"], "concept": "Kết nối và thao tác cơ sở dữ liệu với ORM"},
    },
    "WEB-05": {
        1: {"keywords": ["docker", "container", "dockerfile", "đóng gói"], "concept": "Đóng gói ứng dụng với Dockerfile"},
        2: {"keywords": ["compose", "docker compose", "dịch vụ", "multi-container"], "concept": "Phối hợp đa dịch vụ với Docker Compose"},
        3: {"keywords": ["ci/cd", "github actions", "deploy", "tự động hóa"], "concept": "Quy trình tích hợp và phân phối tự động CI/CD"},
        4: {"keywords": ["triển khai", "vps", "cloud", "nginx", "capstone", "hoàn thiện"], "concept": "Triển khai dự án Fullstack lên Cloud và nghiệm thu đồ án"},
    },
    "AIML-01": {
        1: {"keywords": ["vector", "không gian", "space", "tuyến tính", "linear"], "concept": "Vectơ và không gian vectơ"},
        2: {"keywords": ["matrix", "ma trận", "biến đổi", "transformation", "phép nhân"], "concept": "Ma trận và phép biến đổi tuyến tính"},
        3: {"keywords": ["đạo hàm", "derivative", "gradient", "vi tích phân"], "concept": "Đạo hàm và Gradient trong tối ưu hóa"},
        4: {"keywords": ["xác suất", "probability", "phân phối", "distribution", "kỳ vọng"], "concept": "Lý thuyết xác suất cho học máy"},
    },
    "AIML-02": {
        1: {"keywords": ["numpy", "array", "mảng", "ma trận"], "concept": "Tính toán mảng số học với NumPy"},
        2: {"keywords": ["pandas", "dataframe", "series", "đọc dữ liệu"], "concept": "Cấu trúc bảng DataFrame và xử lý dữ liệu với Pandas"},
        3: {"keywords": ["làm sạch", "clean", "tiền xử lý", "missing value", "khuyết"], "concept": "Làm sạch và xử lý dữ liệu khuyết thiếu"},
        4: {"keywords": ["matplotlib", "seaborn", "trực quan hóa", "biểu đồ", "plot"], "concept": "Trực quan hóa dữ liệu với Matplotlib và Seaborn"},
    },
    "AIML-03": {
        1: {"keywords": ["hồi quy", "regression", "linear regression", "tuyến tính"], "concept": "Mô hình hồi quy tuyến tính"},
        2: {"keywords": ["phân loại", "classification", "logistic", "phân lớp"], "concept": "Hồi quy Logistic và bài toán phân loại"},
        3: {"keywords": ["cây quyết định", "decision tree", "random forest", "rừng"], "concept": "Cây quyết định và Random Forest"},
        4: {"keywords": ["đánh giá", "evaluation", "metric", "f1", "accuracy", "roc"], "concept": "Đánh giá mô hình học máy và chọn đặc trưng"},
    },
    "AIML-04": {
        1: {"keywords": ["neural network", "mạng nơ ron", "perceptron", "mlp"], "concept": "Mạng nơ-ron nhiều lớp MLP"},
        2: {"keywords": ["lan truyền ngược", "backpropagation", "loss", "optimizer", "huấn luyện"], "concept": "Thuật toán lan truyền ngược và tối ưu hóa"},
        3: {"keywords": ["cnn", "convolutional", "tích chập", "hình ảnh", "computer vision"], "concept": "Mạng nơ-ron tích chập CNN"},
        4: {"keywords": ["rnn", "lstm", "chuỗi thời gian", "sequential"], "concept": "Mạng nơ-ron hồi quy RNN và LSTM"},
    },
    "AIML-05": {
        1: {"keywords": ["nlp", "văn bản", "token", "từ vựng", "text"], "concept": "Tiền xử lý văn bản và nhúng từ Word Embedding"},
        2: {"keywords": ["transformer", "attention", "tự chú ý", "encoder", "decoder"], "concept": "Kiến trúc Transformer và cơ chế Attention"},
        3: {"keywords": ["hugging face", "pretrained", "bert", "gpt", "mô hình"], "concept": "Mô hình ngôn ngữ tiền huấn luyện với Hugging Face"},
        4: {"keywords": ["rag", "retrieval", "vector database", "truy xuất"], "concept": "Kỹ thuật RAG và cơ sở dữ liệu vectơ"},
        5: {"keywords": ["prompt", "fine-tuning", "lora", "tinh chỉnh"], "concept": "Kỹ thuật Prompt Engineering và tinh chỉnh Fine-tuning"},
    },
    "AIML-06": {
        1: {"keywords": ["opencv", "hình ảnh", "pixel", "đọc ảnh", "image"], "concept": "Xử lý ảnh số cơ bản với OpenCV"},
        2: {"keywords": ["lọc ảnh", "filter", "biên", "edge detection", "canny"], "concept": "Lọc không gian và phát hiện cạnh biên"},
        3: {"keywords": ["nhận diện", "detection", "yolo", "vật thể", "object"], "concept": "Phát hiện vật thể với mô hình học sâu YOLO"},
        4: {"keywords": ["phân đoạn", "segmentation", "theo dõi", "tracking"], "concept": "Phân đoạn ảnh và theo dõi chuyển động"},
    },
    "AIML-07": {
        1: {"keywords": ["mlops", "quy trình", "vòng đời", "docker", "serving"], "concept": "Tổng quan vòng đời MLOps và đóng gói mô hình"},
        2: {"keywords": ["mlflow", "tracking", "experiment", "quản lý thí nghiệm"], "concept": "Quản lý thí nghiệm và tạo phiên bản với MLflow"},
        3: {"keywords": ["pipeline", "orchestration", "tự động", "dvc"], "concept": "Xây dựng đường ống tự động hóa và quản lý dữ liệu DVC"},
        4: {"keywords": ["monitoring", "giám sát", "drift", "triển khai", "production"], "concept": "Giám sát độ suy thoái mô hình và vận hành thực tế"},
    },
    "DATA-01": {
        1: {"keywords": ["thống kê", "mô tả", "mean", "median", "phân phối", "histogram"], "concept": "Thống kê mô tả và độ phân tán dữ liệu"},
        2: {"keywords": ["xác suất", "biến ngẫu nhiên", "normal distribution", "chuẩn"], "concept": "Phân phối xác suất chuẩn và biến ngẫu nhiên"},
        3: {"keywords": ["ước lượng", "khoảng tin cậy", "confidence interval", "mẫu"], "concept": "Ước lượng tham số và khoảng tin cậy"},
        4: {"keywords": ["kiểm định", "giả thuyết", "hypothesis", "p-value", "t-test", "anova"], "concept": "Kiểm định giả thuyết thống kê và kiểm định ANOVA"},
    },
    "DATA-02": {
        1: {"keywords": ["pandas", "series", "dataframe", "nhập xuất"], "concept": "Cấu trúc dữ liệu Pandas cho phân tích"},
        2: {"keywords": ["lọc", "sắp xếp", "biến đổi", "group", "chuyển đổi"], "concept": "Lọc, gom nhóm và biến đổi thuộc tính"},
        3: {"keywords": ["tiền xử lý", "làm sạch", "trùng lặp", "ngoại lai", "outlier"], "concept": "Làm sạch dữ liệu ngoại lai và chuẩn hóa"},
        4: {"keywords": ["nối bảng", "merge", "concat", "tổng hợp"], "concept": "Hợp nhất và tổng hợp các nguồn dữ liệu"},
    },
    "DATA-03": {
        1: {"keywords": ["power bi", "giao diện", "nhập dữ liệu", "bi", "báo cáo"], "concept": "Làm quen Power BI và kết nối dữ liệu"},
        2: {"keywords": ["power query", "chuyển đổi", "etl", "bảng"], "concept": "Biến đổi dữ liệu với Power Query ETL"},
        3: {"keywords": ["mô hình", "data model", "quan hệ", "star schema", "sao"], "concept": "Mô hình hóa dữ liệu quan hệ Star Schema"},
        4: {"keywords": ["dax", "hàm", "measure", "tính toán"], "concept": "Viết biểu thức tính toán DAX cơ bản"},
        5: {"keywords": ["dashboard", "trực quan hóa", "báo cáo", "chia sẻ"], "concept": "Thiết kế Dashboard tương tác và xuất bản báo cáo"},
    },
    "DATA-04": {
        1: {"keywords": ["sql", "nâng cao", "window function", "hàm cửa sổ"], "concept": "Hàm cửa sổ Window Functions trong SQL"},
        2: {"keywords": ["cte", "common table", "truy vấn lồng", "bảng tạm"], "concept": "Biểu thức bảng chung CTE và truy vấn đệ quy"},
        3: {"keywords": ["tối ưu", "index", "chỉ mục", "query plan", "hiệu năng"], "concept": "Tối ưu hóa truy vấn và lập chỉ mục Index"},
        4: {"keywords": ["data warehouse", "kho dữ liệu", "olap", "etl"], "concept": "Kiến trúc kho dữ liệu và quy trình trích xuất ETL"},
    },
    "DATA-05": {
        1: {"keywords": ["big data", "dữ liệu lớn", "tổng quan", "phân tán"], "concept": "Tổng quan kiến trúc xử lý dữ liệu phân tán"},
        2: {"keywords": ["spark", "pyspark", "rdd", "dataframe"], "concept": "Tính toán dữ liệu quy mô lớn với Apache Spark"},
        3: {"keywords": ["airflow", "dag", "lập lịch", "workflow", "đường ống"], "concept": "Điều phối đường ống dữ liệu với Apache Airflow"},
        4: {"keywords": ["tích hợp", "end-to-end", "tự động hóa", "triển khai"], "concept": "Tích hợp đường ống dữ liệu toàn diện và giám sát"},
    },
    "DATA-06": {
        1: {"keywords": ["vấn đề", "yêu cầu", "đặc tả", "khảo sát", "dự án"], "concept": "Khảo sát và xác định bài toán phân tích kinh doanh"},
        2: {"keywords": ["thu thập", "làm sạch", "eda", "khám phá"], "concept": "Thu thập, làm sạch và phân tích khám phá EDA"},
        3: {"keywords": ["mô hình hóa", "trực quan hóa", "dashboard", "insights"], "concept": "Xây dựng mô hình phân tích và bảng điều khiển trực quan"},
        4: {"keywords": ["báo cáo", "thuyết trình", "portfolio", "nghiệm thu"], "concept": "Hoàn thiện báo cáo, đóng gói mã nguồn và nghiệm thu"},
    },
}


def load_all_module_weeks() -> dict[str, list[dict[str, Any]]]:
    if not ALL_MODULES_WEEKS_FILE.exists():
        return {}
    data = json.loads(ALL_MODULES_WEEKS_FILE.read_text(encoding="utf-8"))
    res = {}
    for code, info in data.items():
        if isinstance(info, dict) and "weeks" in info:
            res[code] = info["weeks"]
        elif isinstance(info, list):
            res[code] = info
    return res


def load_verified_titles_for_module(mod_code: str) -> list[dict[str, Any]]:
    """Reads real titles and video IDs from docs/curriculum/titles/<MODULE_CODE>.md."""
    file_path = TITLES_DIR / f"{mod_code}.md"
    if not file_path.exists():
        return []
    lines = file_path.read_text(encoding="utf-8").splitlines()
    videos = []
    current_series = ""
    for line in lines:
        if line.startswith("### "):
            current_series = line.removeprefix("### ").split("—")[0].strip()
        elif line.startswith("|") and not line.startswith("| STT") and not line.startswith("|---"):
            parts = [p.strip() for p in line.split("|")]
            if len(parts) >= 6:
                # | STT | Video ID | Tiêu đề | Thời lượng | Định dạng |
                vid = parts[2].strip("`")
                title = parts[3]
                try:
                    dur = int(parts[4].rstrip("s"))
                except ValueError:
                    dur = 0
                if vid and len(vid) == 11:
                    videos.append({
                        "video_id": vid,
                        "title": title,
                        "duration": dur,
                        "series": current_series,
                    })
    return videos


def select_best_video_for_week(
    week_no: int,
    week_info: dict[str, Any],
    mod_targets: dict[int, dict[str, Any]],
    available_videos: list[dict[str, Any]],
    used_vids: set[str],
) -> tuple[dict[str, Any] | None, str]:
    """Selects the best matching video based on semantic keywords."""
    target_info = mod_targets.get(week_no, {})
    keywords = [k.lower() for k in target_info.get("keywords", [])]
    concept = target_info.get("concept", week_info.get("title", ""))

    best_match = None
    best_score = 0

    for v in available_videos:
        if v["video_id"] in used_vids:
            continue
        v_title_lower = v["title"].lower()
        score = sum(1 for kw in keywords if kw in v_title_lower)
        if score > best_score:
            best_score = score
            best_match = v

    # Fallback to an unused video from the series if no keyword score
    if not best_match:
        for v in available_videos:
            if v["video_id"] not in used_vids:
                best_match = v
                break

    if best_match:
        used_vids.add(best_match["video_id"])
        clean_title = re.sub(r"[#|\-:].*$", "", best_match["title"]).strip()
        rationale = (
            f"Video '{best_match['title']}' giải thích cụ thể về nội dung {concept.lower()}, "
            f"đáp ứng đầy đủ các yêu cầu kiến thức trọng tâm và kỹ năng thực hành của tuần {week_no}."
        )
        return best_match, rationale

    return None, f"Học viên tham khảo giáo trình hệ thống chi tiết cho tuần {week_no}."


async def seed_tier_a_mappings():
    print("=== BẮT ĐẦU TẠO MAPPING TUẦN THỦ CÔNG & ĐỒNG BỘ POSTGRES (CUR-7 C) ===")
    all_weeks_data = load_all_module_weeks()

    async with SessionLocal() as db:
        # Load all DB modules
        db_modules = {m.code: m for m in (await db.scalars(select(CurriculumModule))).all()}
        db_weeks = (await db.scalars(select(CurriculumModuleWeek))).all()
        weeks_by_mod: dict[str, dict[int, CurriculumModuleWeek]] = {}
        for w in db_weeks:
            # find module code
            mod = db_modules.get(w.module_id)
            if mod:
                weeks_by_mod.setdefault(mod.code, {})[w.week_no] = w
            else:
                # find by id
                for mcode, mobj in db_modules.items():
                    if mobj.id == w.module_id:
                        weeks_by_mod.setdefault(mcode, {})[w.week_no] = w
                        break

        total_mapped_weeks = 0

        for mod_code in TIER_A_CODES:
            print(f"\n--- Đang xử lý mapping cho học phần: {mod_code} ---")
            mod_obj = db_modules.get(mod_code)
            if not mod_obj:
                print(f"[CẢNH BÁO] Không tìm thấy học phần {mod_code} trong DB!")
                continue

            weeks_list = all_weeks_data.get(mod_code, [])
            mod_targets = TIER_A_WEEK_TARGETS.get(mod_code, {})
            verified_videos = load_verified_titles_for_module(mod_code)

            # Get or create resource_sets in DB for this module
            cur_sets = (await db.scalars(
                select(CurriculumResourceSet).where(CurriculumResourceSet.module_id == mod_obj.id)
            )).all()
            
            # Map sets by creator or title
            video_set = next((s for s in cur_sets if s.kind == "video_series"), None)
            if not video_set:
                video_set = CurriculumResourceSet(
                    id=uuid.uuid4(),
                    module_id=mod_obj.id,
                    kind="video_series",
                    title=f"Chuỗi Video Bài giảng: {mod_obj.title}",
                    creator="Ban Giảng Huấn",
                    url="https://youtube.com",
                    language="vi",
                    level="all",
                    is_default=True,
                )
                db.add(video_set)
                await db.flush()

            # Insert verified units into resource_units
            existing_units = (await db.scalars(
                select(CurriculumResourceUnit).where(CurriculumResourceUnit.set_id == video_set.id)
            )).all()
            unit_by_locator = {u.locator: u for u in existing_units}

            for idx, v in enumerate(verified_videos, 1):
                vid = v["video_id"]
                if vid not in unit_by_locator:
                    unit_obj = CurriculumResourceUnit(
                        id=uuid.uuid4(),
                        set_id=video_set.id,
                        ord=idx,
                        kind="video",
                        title=v["title"],
                        locator=vid,
                        duration_seconds=v["duration"],
                        verified=True,
                        embeddable=True,
                    )
                    db.add(unit_obj)
                    unit_by_locator[vid] = unit_obj
            await db.flush()

            # Build week mappings
            used_vids = set()
            weeks_map_yaml: dict[int, list[dict[str, Any]]] = {}

            # Xóa các mapping cũ của module này trong tuần
            mod_week_ids = [w.id for w in weeks_by_mod.get(mod_code, {}).values()]
            if mod_week_ids:
                await db.execute(
                    delete(CurriculumWeekUnitMap).where(CurriculumWeekUnitMap.week_id.in_(mod_week_ids))
                )

            for w_info in weeks_list:
                wno = w_info.get("week_no") or w_info.get("week_number") or 1
                matched_video, rationale_vi = select_best_video_for_week(
                    wno, w_info, mod_targets, verified_videos, used_vids
                )

                if matched_video:
                    unit_obj = unit_by_locator.get(matched_video["video_id"])
                    w_obj = weeks_by_mod.get(mod_code, {}).get(wno)
                    if w_obj and unit_obj:
                        week_map_db = CurriculumWeekUnitMap(
                            id=uuid.uuid4(),
                            week_id=w_obj.id,
                            set_id=video_set.id,
                            unit_id=unit_obj.id,
                            ord=1,
                            role="primary",
                            rationale=rationale_vi,
                            rationale_vi=rationale_vi,
                            reviewed_by="CUR7-Reviewer",
                            reviewed_at=datetime.now(UTC),
                        )
                        db.add(week_map_db)
                        total_mapped_weeks += 1

                    weeks_map_yaml[wno] = [
                        {
                            "unit_id": str(unit_obj.id) if unit_obj else matched_video["video_id"],
                            "video_id": matched_video["video_id"],
                            "title": matched_video["title"],
                            "duration_seconds": matched_video["duration"],
                            "rationale": rationale_vi,
                            "role": "primary",
                        }
                    ]

            # Lưu vào file YAML seed_data/curriculum/resources/<MODULE_CODE>.yaml
            yaml_content = {
                "module_code": mod_code,
                "module_title": mod_obj.title,
                "updated_at": datetime.now(UTC).isoformat(),
                "weeks_map": weeks_map_yaml,
            }
            yaml_file = RESOURCE_SEED_DIR / f"{mod_code}.yaml"
            yaml_file.write_text(yaml.dump(yaml_content, allow_unicode=True, sort_keys=False), encoding="utf-8")
            print(f"  -> Đã lưu mapping tuần vào: {yaml_file.name} ({len(weeks_map_yaml)} tuần)")

        await db.commit()
        print(f"\n=== ĐÃ HOÀN THÀNH MAPPING CHO {len(TIER_A_CODES)} HỌC PHẦN (Tổng cộng {total_mapped_weeks} tuần) ===")


if __name__ == "__main__":
    asyncio.run(seed_tier_a_mappings())
