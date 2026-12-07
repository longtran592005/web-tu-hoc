import type { WatchSegment } from '@/types';

/**
 * Toán học cho vùng đã xem & thời gian học hiệu quả (mốc 2, mục 7 — chống gian lận).
 *
 * Nguyên tắc cốt lõi:
 * - Các đoạn `[start, end]` chồng lấn được **GỘP** trước khi tính, nên việc tua lại
 *   hay xem trùng một vùng không làm tăng thời gian hiệu quả.
 * - Khe hở nhỏ hơn `SEGMENT_GAP_TOLERANCE_SECONDS` vẫn được coi là liền mạch để
 *   tránh việc người học bị trừ thời gian chỉ vì vài phần nghìn giây trôi.
 * - Mọi phép tính đều **cắt theo thời lượng thật của video**, nên kéo thanh tiến
 *   trình ra ngoài thời lượng cũng không thể "tăng" % phủ.
 */

/** Khe hở tối đa (giây) vẫn coi là liền mạch khi gộp đoạn */
export const SEGMENT_GAP_TOLERANCE_SECONDS = 0.5;

/** Gộp các đoạn chồng lấn/kề nhau và sắp xếp lại (không thay đổi mảng gốc) */
export function mergeSegments(segments: WatchSegment[]): WatchSegment[] {
  if (segments.length === 0) return [];
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const merged: WatchSegment[] = [{ ...sorted[0]! }];

  for (let index = 1; index < sorted.length; index += 1) {
    const current = sorted[index]!;
    const last = merged[merged.length - 1]!;
    if (current.start <= last.end + SEGMENT_GAP_TOLERANCE_SECONDS) {
      last.end = Math.max(last.end, current.end);
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
}

/** Tổng độ dài các đoạn sau khi gộp */
export function sumSegments(segments: WatchSegment[]): number {
  return mergeSegments(segments).reduce((total, segment) => total + (segment.end - segment.start), 0);
}

/**
 * Thời gian xem hiệu quả (giây), đã gộp đoạn và giới hạn trong thời lượng video.
 */
export function computeEffectiveSeconds(segments: WatchSegment[], durationSeconds?: number): number {
  const merged = mergeSegments(segments);
  const capped =
    durationSeconds && durationSeconds > 0
      ? merged
          .map((segment) => ({
            start: Math.max(0, Math.min(segment.start, durationSeconds)),
            end: Math.max(0, Math.min(segment.end, durationSeconds)),
          }))
          .filter((segment) => segment.end > segment.start)
      : merged;
  return capped.reduce((total, segment) => total + (segment.end - segment.start), 0);
}

/** % bao phủ vùng đã xem so với thời lượng */
export function coveragePercent(segments: WatchSegment[], durationSeconds: number): number {
  if (durationSeconds <= 0) return 0;
  return Math.min(100, Math.round((computeEffectiveSeconds(segments, durationSeconds) / durationSeconds) * 100));
}

/**
 * Thêm một đoạn mới vào danh sách (tự gộp). Dùng khi con trỏ phát di chuyển
 * liên tục: mỗi tick ta mở rộng đoạn cuối thay vì tạo đoạn mới.
 */
export function appendSegment(segments: WatchSegment[], segment: WatchSegment): WatchSegment[] {
  if (segment.end <= segment.start) return segments;
  return mergeSegments([...segments, segment]);
}

/** Nhân tố phát lại có vượt ngưỡng cho phép không (chống tua nhanh bất thường) */
export function isPlaybackRateAbusive(rate: number, maxRate: number): boolean {
  return rate > maxRate;
}

/**
 * Có đủ điều kiện "hoàn thành" chưa dựa trên % phủ thật.
 * Ngưỡng mặc định 80% (cấu hình được trong Cài đặt → Học tập).
 */
export function isCompletionReached(coverage: number, thresholdPercent = 80): boolean {
  return coverage >= thresholdPercent;
}

/**
 * Tìm đoạn đã xem chứa mốc thời gian (dùng để kiểm tra một timestamp có nằm
 * trong vùng đã học thật hay không). Trả về `null` khi không nằm trong đoạn nào.
 */
export function findSegmentAt(segments: WatchSegment[], seconds: number): WatchSegment | null {
  return mergeSegments(segments).find((segment) => seconds >= segment.start && seconds <= segment.end) ?? null;
}
