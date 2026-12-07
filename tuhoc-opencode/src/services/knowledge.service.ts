import { env } from '@/lib/env';
import { http } from './http-client';
import { mockKnowledgeService } from './mock/knowledge.mock';
import type { Concept, ID, KnowledgeGapSummary, KnowledgeGraph, KnowledgeGraphFilters, KnowledgeNodeDetail, SetDocumentConceptsPayload } from '@/types';

/**
 * **Mức thành thạo & sơ đồ kiến thức** (mốc 4, mục 5).
 *
 * - Mức thành thạo từng khái niệm tính bằng `lib/mastery.ts` (hàm thuần, có test)
 *   từ bốn loại bằng chứng: trắc nghiệm (có suy giảm theo thời gian), bài kiểm tra
 *   đầu vào, tỉ lệ ôn thẻ thành công, và % học liệu đã học.
 * - Lỗ hổng kiến thức tìm bằng `lib/knowledge-gaps.ts` (duyệt đồ thị tiên quyết);
 *   dữ liệu có chu trình sẽ bị **từ chối khi tải** thay vì treo giao diện.
 * - Bố cục đồ thị dùng `lib/graph-layout.ts` (tự viết, không dùng thư viện ngoài).
 *
 * Không có phần nào gọi AI: tất cả là luật thuần nên miễn phí và chạy tức thì.
 */
export interface KnowledgeService {
  getGraph(filters?: KnowledgeGraphFilters): Promise<KnowledgeGraph>;
  getNodeDetail(conceptId: ID): Promise<KnowledgeNodeDetail>;
  /** Tổng hợp lỗ hổng; truyền `targetConceptId` để xem đường đi tới một khái niệm đích */
  getGaps(targetConceptId?: ID): Promise<KnowledgeGapSummary>;
  /** Tìm khái niệm cho ô tìm kiếm nhanh (Ctrl+K) */
  searchConcepts(query: string, limit?: number): Promise<Concept[]>;
  listConcepts(courseId?: ID): Promise<Concept[]>;
  /** Mốc 7b.1: gán/bỏ gán học liệu khỏi các khái niệm (chỉ giảng viên/admin) */
  setDocumentConcepts?(payload: SetDocumentConceptsPayload): Promise<void>;
}

export const httpKnowledgeService: KnowledgeService = {
      getGraph: (filters) => http.get<KnowledgeGraph>('/knowledge-graph', { query: { ...filters } }),
      getNodeDetail: (conceptId) => http.get<KnowledgeNodeDetail>(`/knowledge-graph/nodes/${conceptId}`),
      getGaps: (targetConceptId) => http.get<KnowledgeGapSummary>('/knowledge-graph/gaps', { query: { targetConceptId } }),
      searchConcepts: (query, limit = 8) => http.get<Concept[]>('/knowledge-graph/concepts', { query: { search: query, limit } }),
      listConcepts: (courseId) => http.get<Concept[]>('/knowledge-graph/concepts', { query: { courseId } }),
      setDocumentConcepts: (payload) => http.post<void>('/knowledge-graph/document-concepts', payload),
    };

export const knowledgeService: KnowledgeService = env.useMock ? mockKnowledgeService : httpKnowledgeService;

export { mockKnowledgeService };
