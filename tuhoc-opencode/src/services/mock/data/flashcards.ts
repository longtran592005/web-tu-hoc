import type { AiGeneratedFlashcard, Flashcard, FlashcardDeck, FlashcardReview } from '@/types';
import { dayOffset } from '../mock-utils';

function sm2(overrides: Partial<Flashcard['sm2']> = {}): Flashcard['sm2'] {
  return {
    easeFactor: 2.5,
    repetitions: 0,
    intervalDays: 0,
    lastReviewedAt: null,
    dueDate: dayOffset(0).toISOString().slice(0, 10),
    lapses: 0,
    totalReviews: 0,
    correctReviews: 0,
    ...overrides,
  };
}

interface DeckSeed {
  id: string;
  name: string;
  description: string;
  courseId: string;
  tags: string[];
  isPublic: boolean;
  fromSharedLibrary: boolean;
  createdAtDaysAgo: number;
  sourceDocumentId?: string;
  sourceDocumentTitle?: string;
}

const deckSeeds: DeckSeed[] = [
  {
    id: 'deck_dsa_core',
    name: 'CTDL&GT - Khái niệm cốt lõi',
    description: 'Bộ thẻ tóm tắt độ phức tạp, danh sách liên kết, ngăn xếp, hàng đợi và cây.',
    courseId: 'crs_dsa',
    tags: ['Độ phức tạp', 'Danh sách liên kết', 'Cây'],
    isPublic: false,
    fromSharedLibrary: false,
    createdAtDaysAgo: 40,
  },
  {
    id: 'deck_dsa_graph',
    name: 'CTDL&GT - Đồ thị và thuật toán đồ thị',
    description: 'BFS, DFS, Dijkstra, cây khung nhỏ nhất và các dạng bài tập đồ thị.',
    courseId: 'crs_dsa',
    tags: ['Đồ thị', 'Dijkstra', 'MST'],
    isPublic: false,
    fromSharedLibrary: false,
    createdAtDaysAgo: 12,
  },
  {
    id: 'deck_db_sql',
    name: 'CSDL - SQL và chuẩn hoá',
    description: 'Câu lệnh SQL, JOIN, chuẩn hoá 1NF - BCNF, giao dịch và ACID.',
    courseId: 'crs_db',
    tags: ['SQL', 'Chuẩn hoá', 'Giao dịch'],
    isPublic: false,
    fromSharedLibrary: false,
    createdAtDaysAgo: 30,
  },
  {
    id: 'deck_db_index',
    name: 'CSDL - Chỉ mục và tối ưu truy vấn',
    description: 'B-cây, index bao phủ, kế hoạch thực thi và nguyên tắc sargable.',
    courseId: 'crs_db',
    tags: ['Chỉ mục', 'Tối ưu truy vấn'],
    isPublic: true,
    fromSharedLibrary: false,
    createdAtDaysAgo: 9,
  },
  {
    id: 'deck_os_process',
    name: 'Hệ điều hành - Tiến trình và định thời',
    description: 'Trạng thái tiến trình, thuật toán định thời, đồng bộ hoá và bế tắc.',
    courseId: 'crs_os',
    tags: ['Tiến trình', 'Định thời', 'Bế tắc'],
    isPublic: false,
    fromSharedLibrary: false,
    createdAtDaysAgo: 20,
  },
  {
    id: 'deck_net_tcp',
    name: 'Mạng máy tính - TCP/IP và định tuyến',
    description: 'Bắt tay ba bước, cửa sổ trượt, subnetting và giao thức định tuyến.',
    courseId: 'crs_net',
    tags: ['TCP/IP', 'Định tuyến'],
    isPublic: false,
    fromSharedLibrary: false,
    createdAtDaysAgo: 18,
  },
  {
    id: 'deck_ai_shared_ml',
    name: '[Kho dùng chung] AI - Học máy cơ bản',
    description: 'Bộ thẻ do AI sinh sẵn từ giáo trình Trí tuệ nhân tạo, đã được giảng viên duyệt.',
    courseId: 'crs_ai',
    tags: ['Học máy', 'Đánh giá mô hình'],
    isPublic: true,
    fromSharedLibrary: true,
    createdAtDaysAgo: 22,
    sourceDocumentId: 'doc_ai_textbook',
    sourceDocumentTitle: 'Giáo trình Trí tuệ nhân tạo',
  },
  {
    id: 'deck_web_shared_react',
    name: '[Kho dùng chung] Web - React hooks',
    description: 'Bộ thẻ do AI sinh sẵn từ video React hooks, sinh viên chỉ cần duyệt và thêm vào bộ của mình.',
    courseId: 'crs_web',
    tags: ['React', 'Hooks'],
    isPublic: true,
    fromSharedLibrary: true,
    createdAtDaysAgo: 6,
    sourceDocumentId: 'doc_my_yt_react',
    sourceDocumentTitle: 'React hooks từ A đến Z',
  },
];

const courseInfo: Record<string, { name: string; shortName: string; colorHex: string }> = {
  crs_dsa: { name: 'Cấu trúc dữ liệu và Giải thuật', shortName: 'CTDL & GT', colorHex: '#2563eb' },
  crs_db: { name: 'Cơ sở dữ liệu', shortName: 'CSDL', colorHex: '#7c3aed' },
  crs_os: { name: 'Hệ điều hành', shortName: 'HĐH', colorHex: '#db2777' },
  crs_net: { name: 'Mạng máy tính', shortName: 'Mạng MT', colorHex: '#0891b2' },
  crs_ai: { name: 'Trí tuệ nhân tạo', shortName: 'AI', colorHex: '#9333ea' },
  crs_web: { name: 'Lập trình Web', shortName: 'Web', colorHex: '#4f46e5' },
};

export const mockDecks: FlashcardDeck[] = deckSeeds.map((seed) => {
  const info = courseInfo[seed.courseId] ?? { name: 'Môn học', shortName: 'Môn', colorHex: '#2563eb' };
  const created = dayOffset(-seed.createdAtDaysAgo);
  const updated = dayOffset(-Math.max(0, seed.createdAtDaysAgo - 4));
  const total = seed.id === 'deck_dsa_core' ? 48 : seed.id === 'deck_db_sql' ? 42 : seed.id === 'deck_os_process' ? 34 : seed.id === 'deck_net_tcp' ? 30 : seed.id === 'deck_dsa_graph' ? 26 : seed.id === 'deck_db_index' ? 22 : 40;
  const due = seed.id === 'deck_dsa_core' ? 14 : seed.id === 'deck_db_sql' ? 9 : seed.id === 'deck_os_process' ? 5 : seed.id === 'deck_net_tcp' ? 7 : seed.id === 'deck_dsa_graph' ? 4 : seed.id === 'deck_db_index' ? 3 : 6;
  const newCount = seed.id === 'deck_dsa_core' ? 6 : seed.id === 'deck_db_sql' ? 4 : 3;
  const learning = Math.round(due * 0.6);
  const mastered = total - due - newCount - learning;

  return {
    id: seed.id,
    name: seed.name,
    description: seed.description,
    courseId: seed.courseId,
    courseName: info.name,
    courseShortName: info.shortName,
    colorHex: info.colorHex,
    ownerId: 'usr_student_01',
    isPublic: seed.isPublic,
    isShared: seed.isPublic,
    tags: seed.tags,
    cardCount: total,
    dueCount: due,
    newCount,
    learningCount: Math.max(0, learning),
    masteredCount: Math.max(0, mastered),
    createdAt: created.toISOString(),
    updatedAt: updated.toISOString(),
    fromSharedLibrary: seed.fromSharedLibrary,
    sourceDocumentId: seed.sourceDocumentId,
    sourceDocumentTitle: seed.sourceDocumentTitle,
  };
});

export function findMockDeck(id: string): FlashcardDeck | undefined {
  return mockDecks.find((deck) => deck.id === id);
}

/** Một số thẻ mẫu đầy đủ (các mục khác được bổ sung ở mốc 4). */
interface CardSeed {
  id: string;
  deckId: string;
  front: string;
  back: string;
  hint?: string;
  extra?: string;
  codeSnippet?: string;
  tags: string[];
  dueInDays: number;
  repetitions: number;
  easeFactor: number;
  intervalDays: number;
  lapses: number;
  totalReviews: number;
  correctReviews: number;
  createdBy: Flashcard['createdBy'];
  isAiGenerated: boolean;
}

const cardSeeds: CardSeed[] = [
  { id: 'card_dsa_1', deckId: 'deck_dsa_core', front: 'Độ phức tạp thời gian trung bình của tìm kiếm trong bảng băm là bao nhiêu?', back: 'O(1) với giả thiết hàm băm phân bố đều. Trường hợp xấu nhất là O(n) khi mọi khoá va chạm vào cùng một ô.', hint: 'Hãy nghĩ tới chi phí tra cứu một khoá.', extra: 'Va chạm được xử lý bằng chuỗi liên kết hoặc thăm dò tuyến tính.', tags: ['Bảng băm', 'Độ phức tạp'], dueInDays: 0, repetitions: 3, easeFactor: 2.6, intervalDays: 12, lapses: 1, totalReviews: 8, correctReviews: 6, createdBy: 'user', isAiGenerated: false },
  { id: 'card_dsa_2', deckId: 'deck_dsa_core', front: 'Vì sao tìm kiếm nhị phân yêu cầu mảng đã sắp xếp?', back: 'Vì thuật toán quyết định bỏ một nửa khoảng tìm kiếm dựa trên so sánh với phần tử giữa. Nếu mảng không sắp xếp, kết luận "nửa trái nhỏ hơn" không còn đúng.', tags: ['Tìm kiếm nhị phân'], dueInDays: 0, repetitions: 2, easeFactor: 2.4, intervalDays: 6, lapses: 0, totalReviews: 5, correctReviews: 5, createdBy: 'user', isAiGenerated: false },
  { id: 'card_dsa_3', deckId: 'deck_dsa_core', front: 'Chi phí chèn vào giữa danh sách liên kết khi đã có con trỏ tới node trước đó?', back: 'O(1). Chỉ cần tạo node mới và cập nhật hai con trỏ, không cần dịch chuyển phần tử.', hint: 'Không cần duyệt danh sách.', tags: ['Danh sách liên kết'], dueInDays: -1, repetitions: 1, easeFactor: 2.3, intervalDays: 3, lapses: 2, totalReviews: 6, correctReviews: 3, createdBy: 'user', isAiGenerated: false },
  { id: 'card_dsa_4', deckId: 'deck_dsa_core', front: 'Ngăn xếp và hàng đợi khác nhau ở nguyên tắc truy xuất như thế nào?', back: 'Ngăn xếp theo nguyên tắc vào sau ra trước (LIFO), hàng đợi theo nguyên tắc vào trước ra trước (FIFO).', tags: ['Ngăn xếp', 'Hàng đợi'], dueInDays: 0, repetitions: 4, easeFactor: 2.7, intervalDays: 18, lapses: 0, totalReviews: 9, correctReviews: 9, createdBy: 'user', isAiGenerated: false },
  { id: 'card_dsa_5', deckId: 'deck_dsa_core', front: 'Cây AVL giữ tính chất gì và mất bao nhiêu phép quay tối đa cho một lần chèn?', back: 'Chênh lệch chiều cao hai cây con không vượt quá 1. Một lần chèn cần tối đa 2 phép quay (đơn hoặc kép).', tags: ['Cây', 'AVL'], dueInDays: 0, repetitions: 2, easeFactor: 2.5, intervalDays: 5, lapses: 1, totalReviews: 4, correctReviews: 3, createdBy: 'ai', isAiGenerated: true },
  { id: 'card_dsa_6', deckId: 'deck_dsa_graph', front: 'Dijkstra không dùng được khi đồ thị có đặc điểm gì?', back: 'Khi đồ thị có cạnh trọng số âm. Khi đó cần dùng Bellman-Ford hoặc Johnson.', hint: 'Nghĩ về trọng số âm.', tags: ['Đồ thị', 'Dijkstra'], dueInDays: 0, repetitions: 1, easeFactor: 2.3, intervalDays: 2, lapses: 0, totalReviews: 3, correctReviews: 3, createdBy: 'user', isAiGenerated: false },
  { id: 'card_dsa_7', deckId: 'deck_dsa_graph', front: 'Duyệt BFS dùng cấu trúc dữ liệu nào và có độ phức tạp bao nhiêu?', back: 'Dùng hàng đợi, độ phức tạp O(V + E) với danh sách kề.', tags: ['BFS', 'Đồ thị'], dueInDays: -2, repetitions: 0, easeFactor: 2.5, intervalDays: 0, lapses: 0, totalReviews: 1, correctReviews: 0, createdBy: 'user', isAiGenerated: false },
  { id: 'card_db_1', deckId: 'deck_db_sql', front: 'Sự khác biệt giữa INNER JOIN và LEFT JOIN?', back: 'INNER JOIN chỉ trả về các dòng khớp ở cả hai bảng. LEFT JOIN trả về mọi dòng của bảng trái, dòng không khớp sẽ có giá trị NULL ở bảng phải.', tags: ['SQL', 'JOIN'], dueInDays: 0, repetitions: 3, easeFactor: 2.6, intervalDays: 10, lapses: 0, totalReviews: 7, correctReviews: 7, createdBy: 'user', isAiGenerated: false },
  { id: 'card_db_2', deckId: 'deck_db_sql', front: 'Phân biệt 2NF và 3NF.', back: '2NF: đạt 1NF và không có phụ thuộc hàm bộ phận vào khoá chính. 3NF: đạt 2NF và không có phụ thuộc bắc cầu giữa thuộc tính không khoá và khoá chính.', tags: ['Chuẩn hoá'], dueInDays: 0, repetitions: 2, easeFactor: 2.4, intervalDays: 4, lapses: 1, totalReviews: 5, correctReviews: 4, createdBy: 'user', isAiGenerated: false },
  { id: 'card_db_3', deckId: 'deck_db_sql', front: 'Bốn tính chất ACID của giao dịch là gì?', back: 'Tính nguyên tử (Atomicity), nhất quán (Consistency), cô lập (Isolation) và bền vững (Durability).', tags: ['Giao dịch'], dueInDays: -1, repetitions: 4, easeFactor: 2.8, intervalDays: 20, lapses: 0, totalReviews: 10, correctReviews: 10, createdBy: 'user', isAiGenerated: false },
  { id: 'card_db_4', deckId: 'deck_db_index', front: 'Vì sao WHERE YEAR(ngay_tao) = 2026 có thể không dùng được index?', back: 'Vì đã bọc hàm lên cột, khiến biểu thức không còn "sargable" nên hệ quản trị không thể dùng phép tìm kiếm theo khoảng trên index. Hãy viết thành ngay_tao >= ... AND ngay_tao < ...', codeSnippet: "-- Không tối ưu\nSELECT * FROM don_hang WHERE YEAR(ngay_tao) = 2026;\n\n-- Tối ưu\nSELECT * FROM don_hang\nWHERE ngay_tao >= '2026-01-01' AND ngay_tao < '2027-01-01';", tags: ['Chỉ mục', 'Tối ưu truy vấn'], dueInDays: 0, repetitions: 1, easeFactor: 2.3, intervalDays: 2, lapses: 0, totalReviews: 2, correctReviews: 2, createdBy: 'ai', isAiGenerated: true },
  { id: 'card_os_1', deckId: 'deck_os_process', front: 'Bốn điều kiện cần để xảy ra bế tắc?', back: 'Loại trừ tương hỗ, giữ và chờ, không tước đoạt được, và chờ vòng.', tags: ['Bế tắc'], dueInDays: 0, repetitions: 2, easeFactor: 2.5, intervalDays: 6, lapses: 0, totalReviews: 4, correctReviews: 4, createdBy: 'user', isAiGenerated: false },
  { id: 'card_os_2', deckId: 'deck_os_process', front: 'Thuật toán định thời nào có thể gây đói tiến trình (starvation)?', back: 'Shortest Job First và các biến thể ưu tiên, vì tiến trình dài có thể chờ mãi nếu liên tục có tiến trình ngắn hơn xuất hiện.', tags: ['Định thời'], dueInDays: 0, repetitions: 1, easeFactor: 2.4, intervalDays: 3, lapses: 2, totalReviews: 6, correctReviews: 3, createdBy: 'user', isAiGenerated: false },
  { id: 'card_net_1', deckId: 'deck_net_tcp', front: 'TCP thiết lập kết nối qua mấy bước, kể tên?', back: 'Ba bước: SYN, SYN-ACK, ACK. Quá trình này gọi là bắt tay ba bước.', tags: ['TCP'], dueInDays: 0, repetitions: 3, easeFactor: 2.7, intervalDays: 14, lapses: 0, totalReviews: 8, correctReviews: 8, createdBy: 'user', isAiGenerated: false },
  { id: 'card_net_2', deckId: 'deck_net_tcp', front: 'Với mạng 192.168.1.0/26 có bao nhiêu địa chỉ host dùng được?', back: '26 bit mạng, 6 bit host → 2^6 - 2 = 62 địa chỉ host dùng được.', hint: 'Trừ địa chỉ mạng và broadcast.', tags: ['Subnetting'], dueInDays: 0, repetitions: 0, easeFactor: 2.5, intervalDays: 0, lapses: 0, totalReviews: 1, correctReviews: 1, createdBy: 'user', isAiGenerated: false },
  { id: 'card_ai_1', deckId: 'deck_ai_shared_ml', front: 'Overfitting là gì và cách giảm thiểu?', back: 'Mô hình học quá khớp dữ liệu huấn luyện nên kém trên dữ liệu mới. Giảm bằng: thêm dữ liệu, điều chuẩn, giảm độ phức tạp mô hình, dừng sớm và kiểm định chéo.', tags: ['Học máy'], dueInDays: 0, repetitions: 0, easeFactor: 2.5, intervalDays: 0, lapses: 0, totalReviews: 0, correctReviews: 0, createdBy: 'ai', isAiGenerated: true },
  { id: 'card_ai_2', deckId: 'deck_ai_shared_ml', front: 'Vì sao phải tách tập kiểm định (validation) khỏi tập kiểm tra (test)?', back: 'Tập kiểm định dùng để điều chỉnh siêu tham số; nếu dùng tập kiểm tra cho việc này thì kết quả đánh giá cuối cùng sẽ bị lạc quan giả tạo.', tags: ['Học máy', 'Đánh giá mô hình'], dueInDays: 0, repetitions: 0, easeFactor: 2.5, intervalDays: 0, lapses: 0, totalReviews: 0, correctReviews: 0, createdBy: 'ai', isAiGenerated: true },
  { id: 'card_web_1', deckId: 'deck_web_shared_react', front: 'Vì sao effect trong useEffect chạy hai lần ở môi trường phát triển?', back: 'React StrictMode cố ý mount - unmount - mount lại để phát hiện effect thiếu hàm dọn dẹp. Đây là hành vi chỉ có ở chế độ phát triển.', tags: ['React'], dueInDays: 0, repetitions: 1, easeFactor: 2.4, intervalDays: 2, lapses: 0, totalReviews: 2, correctReviews: 2, createdBy: 'ai', isAiGenerated: true },
  { id: 'card_web_2', deckId: 'deck_web_shared_react', front: 'Khi nào KHÔNG nên dùng useMemo?', back: 'Với phép tính rẻ, giá trị chỉ dùng một lần, hoặc khi việc ghi nhớ tốn bộ nhớ hơn chi phí tính lại. Hãy đo hiệu năng trước khi tối ưu.', tags: ['React', 'Tối ưu'], dueInDays: 0, repetitions: 0, easeFactor: 2.5, intervalDays: 0, lapses: 0, totalReviews: 0, correctReviews: 0, createdBy: 'ai', isAiGenerated: true },
];

/** Chỉ số ổn định theo id thẻ (tránh dùng Math.random để dữ liệu luôn nhất quán) */
function mockFlashcardsCreatedOffset(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash += id.charCodeAt(i);
  return hash;
}

export const mockFlashcards: Flashcard[] = cardSeeds.map((seed) => {  const lastReviewed = seed.repetitions > 0 ? dayOffset(-Math.max(1, seed.intervalDays - 1)) : null;
  return {
    id: seed.id,
    deckId: seed.deckId,
    front: seed.front,
    back: seed.back,
    hint: seed.hint,
    extra: seed.extra,
    codeSnippet: seed.codeSnippet,
    tags: seed.tags,
    difficulty: seed.easeFactor >= 2.6 ? 'easy' : seed.easeFactor >= 2.4 ? 'medium' : 'hard',
    sm2: sm2({
      easeFactor: seed.easeFactor,
      repetitions: seed.repetitions,
      intervalDays: seed.intervalDays,
      lastReviewedAt: lastReviewed?.toISOString() ?? null,
      dueDate: dayOffset(seed.dueInDays).toISOString().slice(0, 10),
      lapses: seed.lapses,
      totalReviews: seed.totalReviews,
      correctReviews: seed.correctReviews,
    }),
    createdBy: seed.createdBy,
    isAiGenerated: seed.isAiGenerated,
    sourceDocumentId: seed.deckId.includes('shared') ? (seed.deckId === 'deck_ai_shared_ml' ? 'doc_ai_textbook' : 'doc_my_yt_react') : undefined,
    suspended: false,
    createdAt: dayOffset(-40 + (mockFlashcardsCreatedOffset(seed.id) % 5)).toISOString(),
    updatedAt: dayOffset(-1).toISOString(),
  };
});

export const mockFlashcardReviews: FlashcardReview[] = mockFlashcards
  .filter((card) => card.sm2.totalReviews > 0)
  .map((card, index) => ({
    id: `rev_${index + 1}`,
    cardId: card.id,
    deckId: card.deckId,
    userId: 'usr_student_01',
    rating: (index % 4) as FlashcardReview['rating'],
    responseSeconds: 6 + (index % 7),
    previousState: sm2({ intervalDays: Math.max(0, card.sm2.intervalDays - 2) }),
    nextState: card.sm2,
    reviewedAt: dayOffset(-(index % 5) - 1).toISOString(),
  }));

/** Thẻ do AI sinh sẵn từ tài liệu, chờ sinh viên duyệt */
export const mockAiGeneratedFlashcards: AiGeneratedFlashcard[] = [
  { id: 'aif_1', documentId: 'doc_dsa_textbook', documentTitle: 'Giáo trình Cấu trúc dữ liệu và Giải thuật', courseName: 'CTDL & GT', pageNumber: 41, front: 'Danh sách liên kết đơn lưu gì trong mỗi node?', back: 'Một trường dữ liệu và một con trỏ tới node kế tiếp.', difficulty: 'easy', fromSharedLibrary: true, createdAt: dayOffset(-5).toISOString() },
  { id: 'aif_2', documentId: 'doc_dsa_textbook', documentTitle: 'Giáo trình Cấu trúc dữ liệu và Giải thuật', courseName: 'CTDL & GT', pageNumber: 45, front: 'Ba bước chèn vào đầu danh sách liên kết đơn?', back: 'Cấp phát node mới, gán next của node mới bằng head, cập nhật head bằng node mới.', difficulty: 'easy', fromSharedLibrary: true, createdAt: dayOffset(-5).toISOString() },
  { id: 'aif_3', documentId: 'doc_dsa_textbook', documentTitle: 'Giáo trình Cấu trúc dữ liệu và Giải thuật', courseName: 'CTDL & GT', pageNumber: 254, front: 'Độ phức tạp của Dijkstra khi dùng hàng đợi ưu tiên?', back: 'O((V + E) log V) với V là số đỉnh và E là số cạnh.', difficulty: 'hard', fromSharedLibrary: true, createdAt: dayOffset(-5).toISOString() },
  { id: 'aif_4', documentId: 'doc_my_yt_react', documentTitle: 'React hooks từ A đến Z', courseName: 'Web', pageNumber: 0, front: 'Cleanup của useEffect có tác dụng gì?', back: 'Gỡ bỏ đăng ký sự kiện, timer hoặc huỷ request khi component unmount hoặc trước lần chạy effect tiếp theo, tránh rò rỉ bộ nhớ.', difficulty: 'medium', fromSharedLibrary: true, createdAt: dayOffset(-2).toISOString() },
  { id: 'aif_5', documentId: 'doc_my_yt_react', documentTitle: 'React hooks từ A đến Z', courseName: 'Web', pageNumber: 0, front: 'Race condition trong tìm kiếm được xử lý thế nào?', back: 'Dùng AbortController trong hàm cleanup để huỷ request đang chờ khi từ khoá thay đổi.', difficulty: 'medium', fromSharedLibrary: true, createdAt: dayOffset(-2).toISOString() },
  { id: 'aif_6', documentId: 'doc_db_textbook', documentTitle: 'Giáo trình Cơ sở dữ liệu - Bản 2026', courseName: 'CSDL', pageNumber: 142, front: 'Điều kiện để một quan hệ đạt 3NF?', back: 'Đạt 2NF và không có phụ thuộc bắc cầu giữa thuộc tính không khoá và khoá chính.', difficulty: 'medium', fromSharedLibrary: true, createdAt: dayOffset(-8).toISOString() },
];
