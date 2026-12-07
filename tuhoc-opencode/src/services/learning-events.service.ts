import { env } from '@/lib/env';
import { http } from './http-client';
import { mockLearningEventsService } from './mock/learning-events.mock';
import type { EmitLearningEventInput, LearningEvent, LearningEventType } from '@/types';

/**
 * **Nhật ký sự kiện học tập** (mốc 4, mục 0).
 *
 * Vì sao cần: mọi hoạt động học trong mốc 4 (ôn thẻ, làm trắc nghiệm, kiểm tra đầu
 * vào, hoàn thành mục lộ trình, khảo sát nghề) đều phát ra một sự kiện chuẩn.
 * **Mốc 4 KHÔNG tính XP** — mốc 6 (trò chơi hoá) sẽ đọc nhật ký này để cộng XP,
 * giữ streak và mở huy hiệu, nhờ vậy hai mốc không chồng chéo logic.
 */
export interface LearningEventsService {
  /** Phát một sự kiện học tập (gọi ở server khi chế độ thật) */
  emit(input: EmitLearningEventInput): Promise<LearningEvent>;
  /** Danh sách sự kiện gần đây, lọc theo loại nếu cần */
  list(limit?: number, type?: LearningEventType): Promise<LearningEvent[]>;
  /** Xoá nhật ký (nút "đặt lại dữ liệu demo") */
  clear(): Promise<void>;
}

export const httpLearningEventsService: LearningEventsService = {
      async emit(input) {
        return http.post<LearningEvent>('/learning-events', input);
      },
      async list(limit = 50, type) {
        return http.get<LearningEvent[]>('/learning-events', { query: { limit, type } });
      },
      async clear() {
        await http.delete<void>('/learning-events');
      },
    };

export const learningEventsService: LearningEventsService = env.useMock ? mockLearningEventsService : httpLearningEventsService;

/** Bí danh tiện dụng khi chỉ cần ghi nhận một sự kiện nhanh */
export async function emitLearningEvent(input: EmitLearningEventInput): Promise<LearningEvent> {
  return learningEventsService.emit(input);
}

export { mockLearningEventsService };
