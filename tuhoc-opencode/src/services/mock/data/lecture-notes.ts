import type { DocumentAuthor } from '@/types';
import type { LectureNoteDocument, LectureNoteVersion } from '@/types';
import { dayOffset } from '../mock-utils';

/**
 * Nội dung bài giảng mẫu (Bổ sung B) cho 2 video và 1 giáo trình PDF.
 *
 * Yêu cầu đặc tả: code C / Java / SQL **thật** (không phải mã giả) và có block
 * gắn mốc thời gian để bấm nhảy đúng vị trí trong video.
 */

const GV_NHUNG: DocumentAuthor = { id: 'usr_teacher_01', fullName: 'TS. Nguyễn Thị Hồng Nhung', role: 'teacher' };
const GV_KIEN: DocumentAuthor = { id: 'usr_teacher_02', fullName: 'ThS. Đặng Văn Kiên', role: 'teacher' };
const GV_NGOC: DocumentAuthor = { id: 'usr_teacher_03', fullName: 'TS. Phan Thị Bích Ngọc', role: 'teacher' };

const notesDsLinkedList: LectureNoteDocument = {
  documentId: 'doc_dsa_youtube_linkedlist',
  version: 4,
  status: 'published',
  updatedAt: dayOffset(-3, 9, 20).toISOString(),
  updatedBy: GV_NHUNG,
  pendingChanges: 0,
  blocks: [
    {
      id: 'ln_dsa_1',
      type: 'markdown',
      videoTimestamp: null,
      markdown:
        '## Mục tiêu bài giảng\n\nSau video này bạn cần:\n\n- phân biệt được **mảng động** và **danh sách liên kết**;\n- tự viết được thao tác chèn/xoá trên danh sách liên kết đơn;\n- hiểu vì sao chèn ở giữa là $O(n)$ nhưng chèn ở đầu là $O(1)$.\n\n> Đây là nội dung bắt buộc cho bài kiểm tra giữa kỳ.',
    },
    {
      id: 'ln_dsa_2',
      type: 'code',
      videoTimestamp: 312,
      language: 'c',
      fileName: 'danh_sach_lien_ket_don.c',
      highlightLines: [7, 8],
      runnable: true,
      code: `#include <stdio.h>
#include <stdlib.h>

typedef struct Node {
    int data;
    struct Node *next;
} Node;

Node *create_node(int value) {
    Node *node = (Node *)malloc(sizeof(Node));
    if (node == NULL) return NULL;
    node->data = value;
    node->next = NULL;
    return node;
}`,
    },
    {
      id: 'ln_dsa_3',
      type: 'markdown',
      videoTimestamp: 480,
      markdown:
        '### Vì sao chèn ở đầu lại là $O(1)$?\n\nChỉ cần ba bước, không phụ thuộc số phần tử:\n\n1. cấp phát node mới;\n2. gán `node->next = head`;\n3. cập nhật `head = node`.\n\nCòn chèn vào giữa phải **duyệt** từ `head` để tìm vị trí, nên tốn $O(n)$.',
    },
    {
      id: 'ln_dsa_4',
      type: 'code',
      videoTimestamp: 640,
      language: 'c',
      fileName: 'chen_vao_dau.c',
      highlightLines: [4, 5],
      runnable: true,
      code: `/* Chèn node mới vào đầu danh sách - O(1) */
Node *push_front(Node *head, int value) {
    Node *node = create_node(value);
    if (node == NULL) return head;      /* hết bộ nhớ */
    node->next = head;                  /* nối với node cũ TRƯỚC */
    return node;                        /* node mới là head */
}

/* Xoá node đầu - O(1), nhớ giải phóng bộ nhớ */
Node *pop_front(Node *head, int *out) {
    if (head == NULL) return NULL;
    Node *tam = head;                   /* giữ lại để free */
    if (out != NULL) *out = tam->data;
    head = tam->next;
    free(tam);
    return head;
}`,
    },
    {
      id: 'ln_dsa_5',
      type: 'callout',
      videoTimestamp: 640,
      tone: 'warning',
      title: 'Bẫy thường gặp khi chèn',
      markdown:
        'Phải gán `node->next = head` **trước** khi cập nhật `head`. Nếu làm ngược lại, bạn sẽ mất toàn bộ danh sách phía sau và gây **rò rỉ bộ nhớ**.',
    },
    {
      id: 'ln_dsa_6',
      type: 'table',
      videoTimestamp: null,
      caption: 'So sánh mảng động và danh sách liên kết đơn',
      headers: ['Thao tác', 'Mảng động', 'Danh sách liên kết'],
      rows: [
        ['Truy cập theo chỉ số', 'O(1)', 'O(n)'],
        ['Chèn/xoá ở đầu', 'O(n)', 'O(1)'],
        ['Chèn/xoá ở giữa (đã có con trỏ)', 'O(n)', 'O(1)'],
        ['Bộ nhớ phụ', 'Thấp (liền khối)', 'Cao hơn (con trỏ)'],
        ['Cache locality', 'Tốt', 'Kém'],
      ],
    },
    {
      id: 'ln_dsa_7',
      type: 'code',
      videoTimestamp: 1_640,
      language: 'c',
      fileName: 'floyd_cycle.c',
      highlightLines: [6, 7],
      runnable: true,
      code: `/* Thuật toán Floyd: phát hiện chu trình bằng hai con trỏ */
int has_cycle(const Node *head) {
    const Node *cham = head;
    const Node *nhanh = head;

    while (nhanh != NULL && nhanh->next != NULL) {
        cham = cham->next;              /* đi 1 bước */
        nhanh = nhanh->next->next;      /* đi 2 bước */
        if (cham == nhanh) return 1;    /* gặp nhau -> có chu trình */
    }
    return 0;
}`,
    },
    {
      id: 'ln_dsa_8',
      type: 'callout',
      videoTimestamp: 2_420,
      tone: 'tip',
      title: 'Mẹo làm bài thi',
      markdown:
        'Khi đề hỏi "chèn vào giữa là $O(n)$ hay $O(1)$?", hãy trả lời kèm điều kiện: **$O(1)$ nếu đã có con trỏ tới node trước vị trí chèn**, ngược lại là $O(n)$ vì phải duyệt.',
    },
    {
      id: 'ln_dsa_9',
      type: 'image',
      videoTimestamp: null,
      url: 'https://picsum.photos/seed/alh-linked-list/960/420',
      caption: 'Minh hoạ chèn node vào đầu danh sách liên kết đơn',
    },
  ],
};

const notesWebReact: LectureNoteDocument = {
  documentId: 'doc_my_yt_react',
  version: 2,
  status: 'published',
  updatedAt: dayOffset(-1, 21, 5).toISOString(),
  updatedBy: GV_KIEN,
  pendingChanges: 0,
  blocks: [
    {
      id: 'ln_web_1',
      type: 'markdown',
      videoTimestamp: null,
      markdown:
        '## Ghi chú bài giảng React\n\nVideo này giải thích vòng đời của `useEffect`, cách **huỷ request** khi component unmount và các lỗi thường gặp với `fetch` trong React 18.',
    },
    {
      id: 'ln_web_2',
      type: 'code',
      videoTimestamp: 900,
      language: 'javascript',
      fileName: 'useDebouncedSearch.js',
      highlightLines: [9, 10, 15],
      runnable: true,
      code: `import { useEffect, useState } from 'react';

/** Tìm kiếm có debounce + huỷ request cũ bằng AbortController */
export function useDebouncedSearch(keyword, delay = 400) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (!keyword.trim()) {
        setData([]);
        return;
      }
      setLoading(true);
      try {
        const url = '/api/search?q=' + encodeURIComponent(keyword);
        const res = await fetch(url, { signal: controller.signal });
        setData(await res.json());
      } catch (err) {
        if (err.name !== 'AbortError') console.error(err);
      } finally {
        setLoading(false);
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort(); // huỷ request khi keyword đổi hoặc unmount
    };
  }, [keyword, delay]);

  return { data, loading };
}`,
    },
    {
      id: 'ln_web_3',
      type: 'callout',
      videoTimestamp: 900,
      tone: 'note',
      title: 'Vì sao cần AbortController?',
      markdown:
        'Nếu người dùng gõ nhanh, nhiều request cùng bay. Không huỷ request cũ sẽ dẫn tới **race condition**: kết quả của từ khoá cũ về sau và ghi đè kết quả mới.',
    },
    {
      id: 'ln_web_4',
      type: 'table',
      videoTimestamp: null,
      caption: 'So sánh hai cách lấy dữ liệu',
      headers: ['Tiêu chí', 'fetch + useEffect', 'React Query'],
      rows: [
        ['Cache', 'Tự làm', 'Có sẵn'],
        ['Huỷ request', 'AbortController', 'Tự động'],
        ['Loading/Error', 'Tự quản lý', 'Có sẵn'],
        ['Phù hợp', 'Bài nhỏ, demo', 'Dự án thực tế'],
      ],
    },
  ],
};

const notesDbTextbook: LectureNoteDocument = {
  documentId: 'doc_dsa_textbook',
  version: 6,
  status: 'published',
  updatedAt: dayOffset(-2, 15, 40).toISOString(),
  updatedBy: GV_NGOC,
  pendingChanges: 1,
  draft: {
    blocks: [],
    savedAt: dayOffset(-1, 22, 10).toISOString(),
    savedBy: GV_NGOC,
  },
  blocks: [
    {
      id: 'ln_db_1',
      type: 'markdown',
      videoTimestamp: null,
      markdown:
        '## Ghi chú theo chương\n\nKhu vực này tổng hợp ý chính của từng chương trong giáo trình. Sinh viên đọc trước khi làm bài tập cuối chương.',
    },
    {
      id: 'ln_db_2',
      type: 'code',
      videoTimestamp: null,
      language: 'sql',
      fileName: 'truy_van_chuong_3.sql',
      highlightLines: [4, 5, 9],
      runnable: true,
      code: `-- Điểm trung bình của sinh viên lớp DH12-CNTT theo từng học phần
SELECT  sv.ma_sv,
        sv.ho_ten,
        hp.ten_hoc_phan,
        ROUND(AVG(d.diem_he_10), 2) AS diem_tb
FROM    sinh_vien sv
JOIN    dang_ky d   ON d.ma_sv = sv.ma_sv
JOIN    hoc_phan hp ON hp.ma_hp = d.ma_hp
WHERE   sv.lop = 'DH12-CNTT'
  AND   d.hoc_ky = '2025-2026.2'
GROUP BY sv.ma_sv, sv.ho_ten, hp.ten_hoc_phan
HAVING  AVG(d.diem_he_10) >= 5.0
ORDER BY diem_tb DESC, sv.ma_sv ASC;`,
    },
    {
      id: 'ln_db_3',
      type: 'code',
      videoTimestamp: null,
      language: 'java',
      fileName: 'SinhVienDao.java',
      highlightLines: [8, 9],
      runnable: true,
      code: `import java.sql.*;
import java.util.ArrayList;
import java.util.List;

/** Lớp truy cập dữ liệu cho bảng sinh_vien (dùng PreparedStatement để chống SQL Injection). */
public class SinhVienDao {
    private static final String SQL_THEO_LOP =
            "SELECT ma_sv, ho_ten, lop FROM sinh_vien WHERE lop = ? ORDER BY ma_sv";

    public List<String> timTheoLop(Connection conn, String lop) throws SQLException {
        List<String> ketQua = new ArrayList<>();
        try (PreparedStatement ps = conn.prepareStatement(SQL_THEO_LOP)) {
            ps.setString(1, lop);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    ketQua.add(rs.getString("ma_sv") + " - " + rs.getString("ho_ten"));
                }
            }
        }
        return ketQua;
    }
}`,
    },
    {
      id: 'ln_db_4',
      type: 'callout',
      videoTimestamp: null,
      tone: 'warning',
      title: 'Chuẩn hoá trước khi tối ưu',
      markdown:
        'Đừng vội thêm index. Hãy đưa lược đồ về **3NF** trước: loại bỏ phụ thuộc bắc cầu giữa các thuộc tính không khoá. Sau đó mới tối ưu truy vấn bằng index.',
    },
    {
      id: 'ln_db_5',
      type: 'table',
      videoTimestamp: null,
      caption: 'Khi nào dùng index?',
      headers: ['Tình huống', 'Nên tạo index', 'Ghi chú'],
      rows: [
        ['Cột dùng trong WHERE thường xuyên', 'Có', 'Chọn cột có độ chọn lọc cao'],
        ['Cột ít giá trị khác nhau (giới tính)', 'Không', 'Index gần như vô dụng'],
        ['Bảng ghi nhiều hơn đọc', 'Cân nhắc', 'Index làm chậm INSERT/UPDATE'],
        ['Khoá ngoại dùng để JOIN', 'Có', 'Giúp JOIN nhanh hơn rõ rệt'],
      ],
    },
  ],
};

export const mockLectureNotes: LectureNoteDocument[] = [notesDsLinkedList, notesWebReact, notesDbTextbook];

export const mockLectureNoteVersions: LectureNoteVersion[] = [
  {
    id: 'lnv_dsa_4',
    documentId: 'doc_dsa_youtube_linkedlist',
    version: 4,
    blocks: notesDsLinkedList.blocks,
    note: 'Bổ sung bảng so sánh và mẹo làm bài thi.',
    createdAt: dayOffset(-3, 9, 20).toISOString(),
    createdBy: GV_NHUNG,
    isCurrent: true,
  },
  {
    id: 'lnv_dsa_3',
    documentId: 'doc_dsa_youtube_linkedlist',
    version: 3,
    blocks: notesDsLinkedList.blocks.slice(0, 5),
    note: 'Thêm ví dụ Floyd phát hiện chu trình.',
    createdAt: dayOffset(-9, 16, 0).toISOString(),
    createdBy: GV_NHUNG,
    isCurrent: false,
  },
  {
    id: 'lnv_dsa_2',
    documentId: 'doc_dsa_youtube_linkedlist',
    version: 2,
    blocks: notesDsLinkedList.blocks.slice(0, 3),
    note: 'Sửa lỗi chính tả phần mục tiêu.',
    createdAt: dayOffset(-16, 10, 30).toISOString(),
    createdBy: GV_NHUNG,
    isCurrent: false,
  },
  {
    id: 'lnv_web_2',
    documentId: 'doc_my_yt_react',
    version: 2,
    blocks: notesWebReact.blocks,
    note: 'Cập nhật ví dụ AbortController và bảng so sánh.',
    createdAt: dayOffset(-1, 21, 5).toISOString(),
    createdBy: GV_KIEN,
    isCurrent: true,
  },
  {
    id: 'lnv_db_6',
    documentId: 'doc_dsa_textbook',
    version: 6,
    blocks: notesDbTextbook.blocks,
    note: 'Bổ sung ví dụ Java và ghi chú chuẩn hoá.',
    createdAt: dayOffset(-2, 15, 40).toISOString(),
    createdBy: GV_NGOC,
    isCurrent: true,
  },
  {
    id: 'lnv_db_5',
    documentId: 'doc_dsa_textbook',
    version: 5,
    blocks: notesDbTextbook.blocks.slice(0, 3),
    note: 'Thêm truy vấn SQL mẫu theo lớp.',
    createdAt: dayOffset(-11, 8, 15).toISOString(),
    createdBy: GV_NGOC,
    isCurrent: false,
  },
];
