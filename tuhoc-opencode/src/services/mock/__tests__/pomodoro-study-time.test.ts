import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '../learning-store';
import { studyService } from '../../study.service';
import { pomodoroService } from '../../pomodoro.service';
import { pomodoroMinutesToday } from '../pomodoro.mock';
import { gamificationStateOf, processPendingEvents } from '../gamification-store';

/**
 * Kiểm thử **Mốc 6.1 — mục 1**: phiên Pomodoro chạy song song với việc xem
 * video/đọc PDF **KHÔNG cộng đôi thời gian**.
 *
 * Thiết kế chống cộng đôi (đúng yêu cầu "ưu tiên hoạt động có nội dung học"):
 *  - Thời gian học hiệu quả của `/stats` chỉ tính từ `db.studySessions`
 *    (phiền heartbeat của useStudyTracker gắn với tài liệu/video — có nội dung
 *    học thật); Pomodoro chỉ là "đồng hồ", **không** tự tạo phiên học.
 *  - Phút Pomodoro lưu riêng ở `db.pomodoroSessions` (`pomodoroMinutesToday`) *    và chỉ dùng hiển thị, không trộn vào `totalMinutes`.
 *  - Sự kiện `pomodoro-complete` **không có luật XP** trong bảng `xpForEvent`
 *    ⇒ dù `processPendingEvents` chạy bao nhiêu lần, XP cũng không tăng.
 */

const USER = 'usr_student_01';
const NOW = () => new Date();

function heartbeatPayload(
  sessionId: string,
  resourceId: string,
  resourceType: 'video' | 'document',
  activeSeconds: number,
  position: number,
): Parameters<typeof studyService.sendHeartbeat>[0] {
  return {
    sessionId,
    resourceId,
    resourceType,
    activeSeconds,
    position,
    occurredAt: NOW().toISOString(),
    device: 'desktop',
  };
}

describe('pomodoro.mock × study.mock · chống cộng đôi thời gian học (mốc 6.1, mục 1)', () => {
  beforeEach(() => {
    resetMockDb();
    resetLearningDemoData();
    __resetLearningHydrationForTests();
    db.currentUserId = USER;
    /* Trạng thái TRỐNG cho chỉ số: xoá lịch sử demo để tổng phút/XP chỉ gồm
       những gì test mô phỏng trong test hiện tại (theo cách của
       `community-services.test.ts`). */
    db.gamificationByUser = {};
    db.gamification = null;
    db.learningEvents = [];
    db.studySessions = [];
    db.pomodoroSessions = [];
  });

  it('phiên Pomodoro chạy song song video (10 phút) + đọc PDF (20 phút) ⇒ /stats chỉ cộng đúng 30 phút, không thành 55', async () => {
    /* Theo dõi tài liệu có nội dung học: video 10 phút + PDF 20 phút */
    await studyService.sendHeartbeat(
      heartbeatPayload('sess_video_m61', 'doc_dsa_youtube_linkedlist', 'video', 600, 600),
    );
    await studyService.sendHeartbeat(
      heartbeatPayload('sess_doc_m61', 'doc_dsa_textbook', 'document', 1200, 45),
    );

    /* Pomodoro 25 phút chạy TRÙNG thời gian với hai phiên trên */
    const now = NOW();
    await pomodoroService.completeSession({
      taskLabel: 'Ôn BST — xem video + đọc giáo trình',
      mode: 'focus',
      startedAt: new Date(now.getTime() - 25 * 60_000).toISOString(),
      endedAt: now.toISOString(),
      plannedMinutes: 25,
      actualMinutes: 25,
      completed: true,
      pauseCount: 1,
      courseId: 'crs_dsa',
    });

    const stats = await studyService.getStats('30d');
    expect(stats.totalMinutes).toBe(30); // 10 (video) + 20 (PDF), KHÔNG là 55
    expect(stats.byResourceType.map((entry) => entry.resourceType).sort()).toEqual(['document', 'video']);
    const declaredSum = stats.byResourceType.reduce((sum, entry) => sum + entry.minutes, 0);
    expect(declaredSum).toBe(stats.totalMinutes); // mọi phút đều đến từ tài liệu/video

    /* Pomodoro không tự tạo phiên học — 2 phiên heartbeat là tất cả */
    expect(db.studySessions).toHaveLength(2);
    expect(db.studySessions.every((session) => session.resourceType !== 'other')).toBe(true);

    /* Phút Pomodoro được ghi riêng để chỉ dùng hiển thị, nằm ngoài /stats
       (StudyTimeStats không có trường Pomodoro nào — tsc tự chặn). Kiểm tra luôn
       ba số tổng để chắc chắn không lẫn phút Pomodoro vào kết quả thống kê. */
    expect(pomodoroMinutesToday()).toBe(25);
    expect([stats.totalMinutes, stats.totalSessions, stats.longestSessionMinutes]).toEqual([30, 2, 20]);
  });

  it('/stats hôm nay không tính trùng: phiên Pomodoro "ngừng giữa chừng" cũng không thành phiên học', async () => {
    /* Dừng sớm qua "Dừng và ghi phiên": completed=false, actualMinutes=4 */
    await studyService.sendHeartbeat(
      heartbeatPayload('sess_video_early', 'doc_dsa_youtube_linkedlist', 'video', 300, 300),
    );
    const now = NOW();
    await pomodoroService.completeSession({
      taskLabel: 'Dừng sớm để kiểm tra',
      mode: 'focus',
      startedAt: new Date(now.getTime() - 4 * 60_000).toISOString(),
      endedAt: now.toISOString(),
      plannedMinutes: 25,
      actualMinutes: 4,
      completed: false,
    });

    const stats = await studyService.getStats('30d');
    expect(stats.totalMinutes).toBe(5); // chỉ phiên video 5 phút
    expect(pomodoroMinutesToday()).toBe(4); // ghi riêng cho widget/Pomodoro hôm nay
  });

  it('sự kiện pomodoro-complete KHÔNG cộng XP kể cả sau processPendingEvents (chống lạm dụng)', async () => {
    await studyService.sendHeartbeat(
      heartbeatPayload('sess_video_xp', 'doc_dsa_youtube_linkedlist', 'video', 600, 600),
    );

    /* Tiêu hết XP ban đầu (video 10 phút ⇒ 20 XP) để làm mốc so sánh sạch */
    processPendingEvents();
    const xpBefore = gamificationStateOf().totalXp;
    expect(xpBefore).toBe(20); // 10 phút × 2 XP/phút (`study-video`)

    /* Hoàn tất Pomodoro ⇒ chỉ phát sự kiện `pomodoro-complete` (processed:false) */
    const now = NOW();
    await pomodoroService.completeSession({
      taskLabel: 'Phiên tập trung song song video',
      mode: 'focus',
      startedAt: new Date(now.getTime() - 25 * 60_000).toISOString(),
      endedAt: now.toISOString(),
      plannedMinutes: 25,
      actualMinutes: 25,
      completed: true,
    });
    expect(db.learningEvents.some((event) => event.type === 'pomodoro-complete')).toBe(true);

    /* Chạy lại máy phân phối XP: không có gì cộng thêm */
    processPendingEvents();
    expect(gamificationStateOf().totalXp).toBe(xpBefore);

    /* Đánh dấu processed để không bao giờ cộng lặp */
    expect(db.learningEvents.filter((event) => event.type === 'pomodoro-complete').every((event) => event.processed)).toBe(true);
  });

  it('đổi tài khoản: phút Pomodoro và /stats cũng cách ly theo người dùng (sibling của mục cách ly UI)', async () => {
    await studyService.sendHeartbeat(
      heartbeatPayload('sess_user_a', 'doc_dsa_textbook', 'document', 600, 10),
    );
    await pomodoroService.completeSession({
      taskLabel: 'Phiên của A',
      mode: 'focus',
      startedAt: new Date(Date.now() - 15 * 60_000).toISOString(),
      endedAt: NOW().toISOString(),
      plannedMinutes: 15,
      actualMinutes: 15,
      completed: true,
    });

    db.currentUserId = 'usr_student_02';
    const statsB = await studyService.getStats('30d');
    expect(statsB.totalMinutes).toBe(0); // B chưa học gì, không thấy phút của A
    expect(await pomodoroService.listSessions()).toHaveLength(0);
    expect(pomodoroMinutesToday()).toBe(0);
  });
});
