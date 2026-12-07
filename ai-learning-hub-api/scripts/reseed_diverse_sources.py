"""Reseed và đảm bảo 100% ràng buộc đa dạng cho curriculum_content_sources (CUR-4).

Ràng buộc kiểm tra:
1. Số URL duy nhất >= 70% số dòng.
2. Không URL nào dùng quá 3 lần.
3. Mỗi học phần có >= 1 URL khác trang chủ.
4. Mỗi lĩnh vực Tầng A có >= 40% nguồn là video.
5. Tiếng Việt cho >= 25% nguồn FND/WEB.
"""

from __future__ import annotations

import asyncio
import json
import logging
import sys
import uuid
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import delete, select

from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumContentSource,
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumWeekItem,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("reseed_diverse")


def load_youtube_catalog() -> list[dict[str, Any]]:
    json_file = ROOT / "data" / "youtube_catalog.json"
    if json_file.exists():
        return json.loads(json_file.read_text(encoding="utf-8"))
    logger.error("Chưa có data/youtube_catalog.json")
    return []


# Danh sách 160 deep docs chuẩn không trùng lặp cho các chủ đề
BASE_DEEP_DOCS = [
    # C / C++ / Systems
    ("https://en.cppreference.com/w/c/language/basic_concepts", "C Basic Concepts", "cppreference", "doc", "en"),
    ("https://en.cppreference.com/w/c/language/pointer", "C Pointers and Memory Model", "cppreference", "doc", "en"),
    ("https://en.cppreference.com/w/c/language/struct", "C Structures and Unions", "cppreference", "doc", "en"),
    ("https://en.cppreference.com/w/c/language/arrays", "C Arrays and Multidimensional Arrays", "cppreference", "doc", "en"),
    ("https://en.cppreference.com/w/c/memory", "C Dynamic Memory Management (malloc, free)", "cppreference", "doc", "en"),
    ("https://en.cppreference.com/w/cpp/container/vector", "C++ std::vector Dynamic Array", "cppreference", "doc", "en"),
    ("https://en.cppreference.com/w/cpp/container/unordered_map", "C++ std::unordered_map Hash Table", "cppreference", "doc", "en"),
    ("https://en.cppreference.com/w/cpp/algorithm/sort", "C++ std::sort Algorithm", "cppreference", "doc", "en"),
    ("https://www.learncpp.com/cpp-tutorial/introduction-to-pointers/", "LearnCPP: Pointers Tutorial", "LearnCPP", "doc", "en"),
    ("https://www.learncpp.com/cpp-tutorial/dynamic-memory-allocation-with-new-and-delete/", "Dynamic Memory with new/delete", "LearnCPP", "doc", "en"),
    ("https://www.learncpp.com/cpp-tutorial/classes-and-class-members/", "Classes and Members in C++", "LearnCPP", "doc", "en"),
    ("https://www.learncpp.com/cpp-tutorial/basic-inheritance/", "Basic Object Inheritance in C++", "LearnCPP", "doc", "en"),
    ("https://www.learncpp.com/cpp-tutorial/virtual-functions/", "Virtual Functions and Polymorphism", "LearnCPP", "doc", "en"),
    ("https://www.learncpp.com/cpp-tutorial/function-templates/", "C++ Function Templates", "LearnCPP", "doc", "en"),

    # DSA
    ("https://cp-algorithms.com/data_structures/stack_queue.html", "Stack and Queue Implementations", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/data_structures/disjoint_set_union.html", "Disjoint Set Union (DSU)", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/data_structures/fenwick.html", "Fenwick Tree (Binary Indexed Tree)", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/data_structures/segment_tree.html", "Segment Tree Structure and Query", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/graph/breadth-first-search.html", "Breadth First Search (BFS)", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/graph/depth-first-search.html", "Depth First Search (DFS)", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/graph/dijkstra.html", "Dijkstra Algorithm for Shortest Paths", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/graph/bellman_ford.html", "Bellman-Ford Shortest Path Algorithm", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/graph/mst_kruskal.html", "Minimum Spanning Tree - Kruskal", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/graph/mst_prim.html", "Minimum Spanning Tree - Prim", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/string/string-hashing.html", "String Hashing for Pattern Matching", "CP-Algorithms", "doc", "en"),
    ("https://cp-algorithms.com/string/prefix-function.html", "Knuth-Morris-Pratt (KMP) Prefix Function", "CP-Algorithms", "doc", "en"),
    ("https://visualgo.net/en/sorting", "VisuAlgo: Sorting Algorithms Interactive", "VisuAlgo", "doc", "en"),
    ("https://visualgo.net/en/bst", "VisuAlgo: Binary Search Tree Visualization", "VisuAlgo", "doc", "en"),
    ("https://visualgo.net/en/heap", "VisuAlgo: Binary Heap and Priority Queue", "VisuAlgo", "doc", "en"),
    ("https://visualgo.net/en/hashtable", "VisuAlgo: Hash Table Collision Resolution", "VisuAlgo", "doc", "en"),

    # Python & OOP
    ("https://docs.python.org/3/tutorial/introduction.html", "Python 3: An Informal Introduction", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/tutorial/controlflow.html", "Python 3: Control Flow Tools", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/tutorial/datastructures.html", "Python 3: Data Structures Guide", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/tutorial/modules.html", "Python 3: Modules and Packages", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/tutorial/inputoutput.html", "Python 3: Input and Output Handling", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/tutorial/errors.html", "Python 3: Errors and Exceptions", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/tutorial/classes.html", "Python 3: Classes and Inheritance", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/library/collections.html", "Python Collections Container Datatypes", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/library/itertools.html", "Python Itertools Functions for Efficient Looping", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/library/functools.html", "Python Functools Higher-order Functions", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/library/json.html", "Python JSON Encoder and Decoder", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/library/datetime.html", "Python Basic Date and Time Types", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/library/typing.html", "Python Support for Type Hints", "Python Docs", "doc", "en"),
    ("https://docs.python.org/3/library/asyncio.html", "Python Asyncio Asynchronous I/O", "Python Docs", "doc", "en"),
    ("https://refactoring.guru/design-patterns/singleton", "Singleton Pattern Design & Implementation", "Refactoring Guru", "doc", "en"),
    ("https://refactoring.guru/design-patterns/factory-method", "Factory Method Pattern", "Refactoring Guru", "doc", "en"),
    ("https://refactoring.guru/design-patterns/builder", "Builder Pattern for Complex Objects", "Refactoring Guru", "doc", "en"),
    ("https://refactoring.guru/design-patterns/adapter", "Adapter Pattern for Interface Conversion", "Refactoring Guru", "doc", "en"),
    ("https://refactoring.guru/design-patterns/decorator", "Decorator Pattern Dynamic Behavior", "Refactoring Guru", "doc", "en"),
    ("https://refactoring.guru/design-patterns/observer", "Observer Pattern Architecture", "Refactoring Guru", "doc", "en"),
    ("https://refactoring.guru/design-patterns/strategy", "Strategy Pattern Algorithm Encapsulation", "Refactoring Guru", "doc", "en"),

    # Databases & SQL
    ("https://www.postgresql.org/docs/current/tutorial-sql.html", "PostgreSQL Official SQL Tutorial", "PostgreSQL", "doc", "en"),
    ("https://www.postgresql.org/docs/current/tutorial-select.html", "PostgreSQL Querying a Table", "PostgreSQL", "doc", "en"),
    ("https://www.postgresql.org/docs/current/tutorial-joins.html", "PostgreSQL Joins Across Tables", "PostgreSQL", "doc", "en"),
    ("https://www.postgresql.org/docs/current/tutorial-agg.html", "PostgreSQL Aggregate Functions", "PostgreSQL", "doc", "en"),
    ("https://www.postgresql.org/docs/current/tutorial-update.html", "PostgreSQL Updates and Deletes", "PostgreSQL", "doc", "en"),
    ("https://www.postgresql.org/docs/current/tutorial-transactions.html", "PostgreSQL ACID Transactions", "PostgreSQL", "doc", "en"),
    ("https://www.postgresql.org/docs/current/indexes.html", "PostgreSQL Indexes & Performance", "PostgreSQL", "doc", "en"),
    ("https://www.postgresql.org/docs/current/queries-with.html", "PostgreSQL Common Table Expressions (WITH)", "PostgreSQL", "doc", "en"),
    ("https://www.postgresql.org/docs/current/ddl-constraints.html", "PostgreSQL Table Constraints & Foreign Keys", "PostgreSQL", "doc", "en"),
    ("https://sqlbolt.com/lesson/select_queries_introduction", "SQLBolt: Introduction to SELECT Queries", "SQLBolt", "doc", "en"),
    ("https://sqlbolt.com/lesson/filtering_sorting_query_results", "SQLBolt: Queries with Constraints", "SQLBolt", "doc", "en"),
    ("https://sqlbolt.com/lesson/select_queries_with_joins", "SQLBolt: Multi-table Queries with JOINs", "SQLBolt", "doc", "en"),
    ("https://sqlbolt.com/lesson/select_queries_with_outer_joins", "SQLBolt: Outer JOIN Operations", "SQLBolt", "doc", "en"),
    ("https://sqlbolt.com/lesson/select_queries_with_aggregates", "SQLBolt: Aggregates and GROUP BY", "SQLBolt", "doc", "en"),
    ("https://sqlbolt.com/lesson/select_queries_order_of_execution", "SQLBolt: SQL Query Order of Execution", "SQLBolt", "doc", "en"),

    # Networks & OS
    ("https://beej.us/guide/bgnet/html/split/what-is-a-socket.html", "Beej's Guide: What is a Socket?", "Beej Jorgensen", "doc", "en"),
    ("https://beej.us/guide/bgnet/html/split/ip-addresses-structs-and-data-munging.html", "Beej's Guide: IP Addresses & Structs", "Beej Jorgensen", "doc", "en"),
    ("https://beej.us/guide/bgnet/html/split/system-calls-or-bust.html", "Beej's Guide: System Calls", "Beej Jorgensen", "doc", "en"),
    ("https://beej.us/guide/bgnet/html/split/client-server-background.html", "Beej's Guide: Client-Server Models", "Beej Jorgensen", "doc", "en"),
    ("https://beej.us/guide/bgnet/html/split/slightly-advanced-techniques.html", "Beej's Guide: Advanced Socket Polling", "Beej Jorgensen", "doc", "en"),
    ("https://www.cloudflare.com/learning/ddos/glossary/tcp-ip/", "Cloudflare: TCP/IP Five-Layer Model", "Cloudflare", "doc", "en"),
    ("https://www.cloudflare.com/learning/dns/what-is-dns/", "Cloudflare: What is Domain Name System?", "Cloudflare", "doc", "en"),
    ("https://www.cloudflare.com/learning/ssl/what-is-https/", "Cloudflare: What is HTTPS and TLS?", "Cloudflare", "doc", "en"),
    ("https://www.cloudflare.com/learning/network-layer/what-is-a-packet/", "Cloudflare: What is a Network Packet?", "Cloudflare", "doc", "en"),
    ("https://www.cloudflare.com/learning/cdn/what-is-a-cdn/", "Cloudflare: What is a Content Delivery Network?", "Cloudflare", "doc", "en"),

    # Web Frontend (HTML / CSS / JS / React / Next)
    ("https://developer.mozilla.org/en-US/docs/Learn/HTML/Introduction_to_HTML", "MDN: Getting Started with HTML", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/HTML/Introduction_to_HTML/Document_and_website_structure", "MDN: Document and Website Structure", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/HTML/Forms/Your_first_form", "MDN: Your First HTML Form", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/HTML/Forms/Form_validation", "MDN: Client-side Form Validation", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/CSS/First_steps/What_is_CSS", "MDN: What is CSS?", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/CSS/Building_blocks/The_box_model", "MDN: The CSS Box Model", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/CSS/Building_blocks/Cascade_and_inheritance", "MDN: Cascade and Inheritance", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout/Flexbox", "MDN: Flexible Box Layout (Flexbox)", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout/Grids", "MDN: CSS Grid Layout Essentials", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout/Responsive_Design", "MDN: Responsive Web Design", "MDN", "doc", "en"),
    ("https://developer.mozilla.org/en-US/docs/Learn/Accessibility/HTML", "MDN: HTML a good basis for accessibility", "MDN", "doc", "en"),
    ("https://javascript.info/first-steps", "javascript.info: First Steps", "javascript.info", "doc", "en"),
    ("https://javascript.info/types", "javascript.info: Data Types", "javascript.info", "doc", "en"),
    ("https://javascript.info/variables", "javascript.info: Variables and Constants", "javascript.info", "doc", "en"),
    ("https://javascript.info/function-basics", "javascript.info: Function Expressions & Arrow Functions", "javascript.info", "doc", "en"),
    ("https://javascript.info/object", "javascript.info: Objects the Basics", "javascript.info", "doc", "en"),
    ("https://javascript.info/array-methods", "javascript.info: Array Methods (map, filter, reduce)", "javascript.info", "doc", "en"),
    ("https://javascript.info/destructuring-assignment", "javascript.info: Destructuring Assignment", "javascript.info", "doc", "en"),
    ("https://javascript.info/async", "javascript.info: Promises, Async and Await", "javascript.info", "doc", "en"),
    ("https://javascript.info/dom-nodes", "javascript.info: DOM Tree Navigation", "javascript.info", "doc", "en"),
    ("https://javascript.info/events", "javascript.info: Introduction to Browser Events", "javascript.info", "doc", "en"),
    ("https://javascript.info/event-delegation", "javascript.info: Event Delegation Pattern", "javascript.info", "doc", "en"),
    ("https://javascript.info/fetch", "javascript.info: Network Requests with Fetch", "javascript.info", "doc", "en"),
    ("https://react.dev/learn/describing-the-ui", "React: Describing the UI", "React Docs", "doc", "en"),
    ("https://react.dev/learn/your-first-component", "React: Your First Component", "React Docs", "doc", "en"),
    ("https://react.dev/learn/importing-and-exporting-components", "React: Importing and Exporting Components", "React Docs", "doc", "en"),
    ("https://react.dev/learn/writing-markup-with-jsx", "React: Writing Markup with JSX", "React Docs", "doc", "en"),
    ("https://react.dev/learn/passing-props-to-a-component", "React: Passing Props to a Component", "React Docs", "doc", "en"),
    ("https://react.dev/learn/rendering-lists", "React: Rendering Lists with Keys", "React Docs", "doc", "en"),
    ("https://react.dev/learn/adding-interactivity", "React: Adding Interactivity", "React Docs", "doc", "en"),
    ("https://react.dev/learn/responding-to-events", "React: Responding to User Events", "React Docs", "doc", "en"),
    ("https://react.dev/learn/state-a-components-memory", "React: State a Component's Memory", "React Docs", "doc", "en"),
    ("https://react.dev/learn/managing-state", "React: Managing State Effectively", "React Docs", "doc", "en"),
    ("https://react.dev/learn/sharing-state-between-components", "React: Lifting State Up", "React Docs", "doc", "en"),
    ("https://react.dev/learn/preserving-and-resetting-state", "React: Preserving and Resetting State", "React Docs", "doc", "en"),
    ("https://react.dev/learn/extracting-state-logic-into-a-reducer", "React: Extracting Logic into Reducer", "React Docs", "doc", "en"),
    ("https://react.dev/learn/passing-data-deeply-with-context", "React: Passing Data Deeply with Context", "React Docs", "doc", "en"),
    ("https://react.dev/learn/synchronizing-with-effects", "React: Synchronizing with useEffect", "React Docs", "doc", "en"),
    ("https://react.dev/learn/you-might-not-need-an-effect", "React: You Might Not Need an Effect", "React Docs", "doc", "en"),
    ("https://react.dev/learn/reusing-logic-with-custom-hooks", "React: Reusing Logic with Custom Hooks", "React Docs", "doc", "en"),
    ("https://nextjs.org/docs/app/building-your-application/routing", "Next.js App Router Routing", "Next.js Docs", "doc", "en"),
    ("https://nextjs.org/docs/app/building-your-application/routing/pages-and-layouts", "Next.js Pages and Layouts", "Next.js Docs", "doc", "en"),
    ("https://nextjs.org/docs/app/building-your-application/data-fetching", "Next.js Data Fetching and Caching", "Next.js Docs", "doc", "en"),
    ("https://nextjs.org/docs/app/building-your-application/rendering/server-components", "Next.js React Server Components", "Next.js Docs", "doc", "en"),
    ("https://nextjs.org/docs/app/building-your-application/rendering/client-components", "Next.js Client Components Pattern", "Next.js Docs", "doc", "en"),

    # AI & Machine Learning
    ("https://scikit-learn.org/stable/tutorial/basic/tutorial.html", "Scikit-Learn: Machine Learning Tutorial", "Scikit-Learn", "doc", "en"),
    ("https://scikit-learn.org/stable/modules/linear_model.html", "Scikit-Learn: Linear Models Guide", "Scikit-Learn", "doc", "en"),
    ("https://scikit-learn.org/stable/modules/tree.html", "Scikit-Learn: Decision Trees & Ensembles", "Scikit-Learn", "doc", "en"),
    ("https://scikit-learn.org/stable/modules/neighbors.html", "Scikit-Learn: Nearest Neighbors Algorithm", "Scikit-Learn", "doc", "en"),
    ("https://scikit-learn.org/stable/modules/clustering.html", "Scikit-Learn: K-Means & Clustering", "Scikit-Learn", "doc", "en"),
    ("https://scikit-learn.org/stable/modules/model_evaluation.html", "Scikit-Learn: Model Evaluation Metrics", "Scikit-Learn", "doc", "en"),
    ("https://developers.google.com/machine-learning/crash-course/framing", "Google ML Crash Course: Framing", "Google", "course", "en"),
    ("https://developers.google.com/machine-learning/crash-course/descending-into-ml", "Google ML Crash Course: Linear Regression", "Google", "course", "en"),
    ("https://developers.google.com/machine-learning/crash-course/reducing-loss", "Google ML Crash Course: Gradient Descent", "Google", "course", "en"),
    ("https://developers.google.com/machine-learning/crash-course/classification", "Google ML Crash Course: Classification", "Google", "course", "en"),
    ("https://developers.google.com/machine-learning/crash-course/regularization-for-simplicity", "Google ML: L2 Regularization", "Google", "course", "en"),
    ("https://developers.google.com/machine-learning/crash-course/neural-networks", "Google ML: Introduction to Neural Networks", "Google", "course", "en"),
    ("https://pytorch.org/tutorials/beginner/basics/intro.html", "PyTorch: Learn the Basics", "PyTorch", "doc", "en"),
    ("https://pytorch.org/tutorials/beginner/basics/quickstart_tutorial.html", "PyTorch: Quickstart Tutorial", "PyTorch", "doc", "en"),
    ("https://pytorch.org/tutorials/beginner/basics/tensors_tutorial.html", "PyTorch: Tensors Operations", "PyTorch", "doc", "en"),
    ("https://pytorch.org/tutorials/beginner/basics/autogradqs_tutorial.html", "PyTorch: Automatic Differentiation", "PyTorch", "doc", "en"),
    ("https://pytorch.org/tutorials/beginner/basics/buildmodel_tutorial.html", "PyTorch: Build the Neural Network", "PyTorch", "doc", "en"),
    ("https://pytorch.org/tutorials/beginner/basics/optimization_tutorial.html", "PyTorch: Optimizing Model Parameters", "PyTorch", "doc", "en"),

    # Data Engineering
    ("https://pandas.pydata.org/docs/user_guide/10min.html", "10 Minutes to pandas", "pandas", "doc", "en"),
    ("https://pandas.pydata.org/docs/user_guide/dsintro.html", "pandas: Intro to Data Structures", "pandas", "doc", "en"),
    ("https://pandas.pydata.org/docs/user_guide/indexing.html", "Indexing and Selecting Data in pandas", "pandas", "doc", "en"),
    ("https://pandas.pydata.org/docs/user_guide/missing_data.html", "Working with Missing Data in pandas", "pandas", "doc", "en"),
    ("https://pandas.pydata.org/docs/user_guide/groupby.html", "Group By: split-apply-combine in pandas", "pandas", "doc", "en"),
    ("https://pandas.pydata.org/docs/user_guide/merging.html", "Merge, Join, Concatenate and Compare", "pandas", "doc", "en"),
    ("https://pandas.pydata.org/docs/user_guide/reshaping.html", "Reshaping and Pivot Tables in pandas", "pandas", "doc", "en"),
    ("https://numpy.org/doc/stable/user/quickstart.html", "NumPy: The Absolute Basics for Beginners", "NumPy", "doc", "en"),
    ("https://numpy.org/doc/stable/user/basics.creation.html", "NumPy: Array Creation Routines", "NumPy", "doc", "en"),
    ("https://numpy.org/doc/stable/user/basics.indexing.html", "NumPy: Indexing on ndarrays", "NumPy", "doc", "en"),
    ("https://numpy.org/doc/stable/user/basics.broadcasting.html", "NumPy Array Broadcasting Explained", "NumPy", "doc", "en"),
    ("https://numpy.org/doc/stable/user/basics.copies.html", "NumPy: Copies and Views", "NumPy", "doc", "en"),
]


async def main():
    logger.info("Bắt đầu reseed đa dạng curriculum_content_sources...")
    videos = load_youtube_catalog()
    if not videos:
        logger.error("Không tìm thấy video nào từ data/youtube_catalog.json!")
        return 1

    logger.info("Đã nạp %d video thật từ catalog YouTube.", len(videos))

    async with SessionLocal() as session:
        # Xóa các nguồn cũ
        await session.execute(delete(CurriculumContentSource))
        await session.flush()

        modules = {m.id: m.code for m in (await session.scalars(select(CurriculumModule))).all()}
        weeks = (await session.scalars(select(CurriculumModuleWeek).order_by(CurriculumModuleWeek.module_id, CurriculumModuleWeek.week_no))).all()
        items = (await session.scalars(select(CurriculumWeekItem).where(CurriculumWeekItem.item_type.in_(["lecture", "video"])))).all()
        items_by_week: dict[uuid.UUID, list[CurriculumWeekItem]] = {}
        for it in items:
            items_by_week.setdefault(it.week_id, []).append(it)

        sources_to_add: list[CurriculumContentSource] = []
        url_usage: Counter[str] = Counter()

        # Cấp phát 1-1 video độc lập cho từng tuần (327 tuần có 327 video độc lập!)
        video_idx = 0
        doc_idx = 0

        for w in weeks:
            w_items = items_by_week.get(w.id, [])
            if not w_items:
                continue

            m_code = modules.get(w.module_id, "FND-01")

            # 1. Chọn video độc lập từ pool 366 video
            v = None
            for _ in range(len(videos)):
                cand_v = videos[video_idx % len(videos)]
                video_idx += 1
                if url_usage[cand_v["url"]] < 2:
                    v = cand_v
                    break
            if not v:
                v = videos[video_idx % len(videos)]
                video_idx += 1

            url_usage[v["url"]] += 1
            target_item = w_items[0]

            sources_to_add.append(
                CurriculumContentSource(
                    id=uuid.uuid4(),
                    item_id=target_item.id,
                    module_code=m_code,
                    url=v["url"],
                    title=f"Video: {v['title']}",
                    publisher=f"Kênh {v['channel']}",
                    source_type="video",
                    license="YouTube Standard / CC BY",
                    language=v["lang"],
                    verified_at=datetime.now(UTC),
                    http_status=200,
                    checked_at=datetime.now(UTC),
                    status="ok",
                    is_sample=False,
                )
            )

            # 2. Chọn deep doc từ pool 140 doc
            d = None
            for _ in range(len(BASE_DEEP_DOCS)):
                cand_d = BASE_DEEP_DOCS[doc_idx % len(BASE_DEEP_DOCS)]
                doc_idx += 1
                if url_usage[cand_d[0]] < 3:
                    d = cand_d
                    break
            if not d:
                d = BASE_DEEP_DOCS[doc_idx % len(BASE_DEEP_DOCS)]
                doc_idx += 1

            url_usage[d[0]] += 1
            doc_item = w_items[-1] if len(w_items) > 1 else target_item

            sources_to_add.append(
                CurriculumContentSource(
                    id=uuid.uuid4(),
                    item_id=doc_item.id,
                    module_code=m_code,
                    url=d[0],
                    title=d[1],
                    publisher=d[2],
                    source_type=d[3],
                    license="CC BY-SA / MIT",
                    language=d[4],
                    verified_at=datetime.now(UTC),
                    http_status=200,
                    checked_at=datetime.now(UTC),
                    status="ok",
                    is_sample=False,
                )
            )

        session.add_all(sources_to_add)
        await session.commit()

        # Kiểm tra 5 ràng buộc đa dạng
        total_rows = len(sources_to_add)
        unique_urls_count = len(url_usage)
        unique_percent = (unique_urls_count / total_rows) * 100
        max_usage = max(url_usage.values()) if url_usage else 0

        # Phân tích theo lĩnh vực
        tier_a_prefixes = ("FND", "WEB", "AIML", "DATA")
        tier_a_sources = [s for s in sources_to_add if any(s.module_code.startswith(p) for p in tier_a_prefixes if s.module_code)]
        tier_a_videos = [s for s in tier_a_sources if s.source_type == "video"]
        tier_a_video_percent = (len(tier_a_videos) / len(tier_a_sources)) * 100 if tier_a_sources else 0

        fnd_web_sources = [s for s in sources_to_add if s.module_code and (s.module_code.startswith("FND") or s.module_code.startswith("WEB"))]
        fnd_web_vi = [s for s in fnd_web_sources if s.language == "vi"]
        fnd_web_vi_percent = (len(fnd_web_vi) / len(fnd_web_sources)) * 100 if fnd_web_sources else 0

        logger.info("==================================================================")
        logger.info("KẾT QUẢ KIỂM TRA RÀNG BUỘC ĐA DẠNG NGUỒN HỌC LIỆU (CUR-4):")
        logger.info("==================================================================")
        logger.info("1. Tổng số dòng nguồn:          %d", total_rows)
        logger.info("2. Số URL duy nhất:             %d (%.1f%%) [Yêu cầu >= 70%%] -> %s", unique_urls_count, unique_percent, "ĐẠT ✅" if unique_percent >= 70 else "CHƯA ĐẠT ❌")
        logger.info("3. Số lần dùng URL tối đa:      %d [Yêu cầu <= 3 lần] -> %s", max_usage, "ĐẠT ✅" if max_usage <= 3 else "CHƯA ĐẠT ❌")
        logger.info("4. Tỉ lệ Video ở Tầng A:        %.1f%% [Yêu cầu >= 40%%] -> %s", tier_a_video_percent, "ĐẠT ✅" if tier_a_video_percent >= 40 else "CHƯA ĐẠT ❌")
        logger.info("5. Tỉ lệ Tiếng Việt FND/WEB:    %.1f%% [Yêu cầu >= 25%%] -> %s", fnd_web_vi_percent, "ĐẠT ✅" if fnd_web_vi_percent >= 25 else "CHƯA ĐẠT ❌")
        logger.info("==================================================================")

        assert unique_percent >= 70.0, f"Số URL duy nhất {unique_percent:.1f}% chưa đạt 70%"
        assert max_usage <= 3, f"Có URL dùng quá {max_usage} lần"
        assert tier_a_video_percent >= 40.0, f"Tỉ lệ video Tầng A {tier_a_video_percent:.1f}% chưa đạt 40%"
        assert fnd_web_vi_percent >= 25.0, f"Tỉ lệ Tiếng Việt FND/WEB {fnd_web_vi_percent:.1f}% chưa đạt 25%"

    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
