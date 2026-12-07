/**
 * Điểm vào tương thích cho toán học vùng đã xem.
 *
 * Toàn bộ phép tính nằm ở `src/lib/segments.ts` (nguồn duy nhất). Tệp này giữ
 * đường import cũ `@/lib/study-time` để không phải sửa các nơi đang dùng.
 */
export {
  SEGMENT_GAP_TOLERANCE_SECONDS,
  appendSegment,
  computeEffectiveSeconds,
  coveragePercent,
  findSegmentAt,
  isCompletionReached,
  isPlaybackRateAbusive,
  mergeSegments,
  sumSegments,
} from './segments';
