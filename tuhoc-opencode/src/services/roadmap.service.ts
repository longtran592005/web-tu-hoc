import { env } from '@/lib/env';
import type { RoadmapGoalDefinition } from '@/lib/roadmap';
import { http } from './http-client';
import { mockRoadmapService } from './mock/roadmap.mock';
import type {
  GenerateRoadmapPayload,
  ID,
  LearningPath,
  ReorderRoadmapPayload,
  RoadmapItem,
  RoadmapProgressSummary,
  TuneRoadmapPayload,
} from '@/types';

/**
 * **Lộ trình học cá nhân hoá** (mốc 4, mục 4).
 *
 * - `generate` / `regenerate` là **luật thuần** trong `lib/roadmap.ts` (miễn phí):
 *   lọc khái niệm theo mục tiêu → sắp theo thứ tự tiên quyết → lọc bớt khái niệm đã
 *   vững → ước lượng số phút → chia đều theo số giờ rảnh mỗi tuần, ưu tiên điểm yếu
 *   phát hiện từ bài kiểm tra đầu vào.
 * - `tune` là nút **tốn 1 lượt AI** duy nhất của lộ trình: gửi cho model bản tóm tắt
 *   gọn và nhận về **gợi ý so sánh** để người học tự quyết định áp dụng hay không.
 */
export interface RoadmapTuneSuggestion {
  id: string;
  title: string;
  description: string;
  /** Hành động này áp dụng được bằng luật (miễn phí) sau khi người học đồng ý */
  kind: 'move-weak-first' | 'add-revision' | 'add-project' | 'reduce-hours';
  impact: 'low' | 'medium' | 'high';
  href?: string;
}

export interface RoadmapTuneResult {
  billed: boolean;
  quotaRemaining: number;
  note: string;
  suggestions: RoadmapTuneSuggestion[];
  path: LearningPath;
}

export interface RoadmapReorderResult {
  path: LearningPath;
  /** Cảnh báo vi phạm thứ tự tiên quyết (vẫn giữ thứ tự người học chọn) */
  violations: Array<{ prerequisiteItemId: ID; dependentItemId: ID; message: string }>;
}

export interface RoadmapService {
  listGoals(): Promise<RoadmapGoalDefinition[]>;
  listPaths(): Promise<LearningPath[]>;
  getActivePath(): Promise<LearningPath | null>;
  getPath(pathId: ID): Promise<LearningPath>;
  /** Tạo lộ trình mới từ luật (miễn phí) */
  generate(payload: GenerateRoadmapPayload): Promise<LearningPath>;
  /** Tạo lại lộ trình theo dữ liệu mới nhất (vẫn là luật, miễn phí) */
  regenerate(pathId: ID): Promise<LearningPath>;
  /** Tinh chỉnh bằng AI — TỐN 1 lượt AI (nút có biểu tượng ⚡) */
  tune(payload: TuneRoadmapPayload): Promise<RoadmapTuneResult>;
  /** Áp dụng các gợi ý đã chọn bằng luật (miễn phí) */
  applySuggestions(payload: { pathId: ID; suggestionIds: string[] }): Promise<LearningPath>;
  reorder(payload: ReorderRoadmapPayload): Promise<RoadmapReorderResult>;
  toggleItem(payload: { pathId: ID; itemId: ID; completed: boolean }): Promise<LearningPath>;
  updateStatus(payload: { pathId: ID; status: LearningPath['status'] }): Promise<LearningPath>;
  deletePath(pathId: ID): Promise<void>;
  /** Tiến độ + mục nên làm tiếp (Dashboard, mốc 6 dùng cho lịch học) */
  getProgress(pathId?: ID): Promise<RoadmapProgressSummary | null>;
  /** Nút "Tạo lộ trình từ kết quả này" ở trang kết quả kiểm tra đầu vào */
  createFromPlacement(payload: { testId: ID; weeklyMinutes?: number }): Promise<LearningPath>;
}

export const httpRoadmapService: RoadmapService = {
      listGoals: () => http.get<RoadmapGoalDefinition[]>('/roadmap/goals'),
      listPaths: () => http.get<LearningPath[]>('/roadmap/paths'),
      getActivePath: () => http.get<LearningPath | null>('/roadmap/paths/active'),
      getPath: (pathId) => http.get<LearningPath>(`/roadmap/paths/${pathId}`),
      generate: (payload) => http.post<LearningPath>('/roadmap/paths', payload),
      regenerate: (pathId) => http.post<LearningPath>(`/roadmap/paths/${pathId}/regenerate`),
      tune: (payload) => http.post<RoadmapTuneResult>(`/roadmap/paths/${payload.pathId}/tune`, payload),
      applySuggestions: (payload) => http.post<LearningPath>(`/roadmap/paths/${payload.pathId}/apply`, payload),
      reorder: (payload) => http.post<RoadmapReorderResult>(`/roadmap/paths/${payload.pathId}/reorder`, payload),
      toggleItem: (payload) => http.patch<LearningPath>(`/roadmap/paths/${payload.pathId}/items/${payload.itemId}`, payload),
      updateStatus: (payload) => http.patch<LearningPath>(`/roadmap/paths/${payload.pathId}`, { status: payload.status }),
      deletePath: (pathId) => http.delete<void>(`/roadmap/paths/${pathId}`),
      getProgress: (pathId) => http.get<RoadmapProgressSummary | null>('/roadmap/progress', { query: { pathId } }),
      createFromPlacement: (payload) => http.post<LearningPath>('/roadmap/paths/from-placement', payload),
    };

export const roadmapService: RoadmapService = env.useMock ? mockRoadmapService : httpRoadmapService;

export type { RoadmapItem };

export { mockRoadmapService };
