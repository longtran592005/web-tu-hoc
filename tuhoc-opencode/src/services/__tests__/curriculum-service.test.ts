import { describe, it, expect, beforeEach } from 'vitest';
import { curriculumService } from '../curriculum.service';

describe('CurriculumService (CURRICULUM-1)', () => {
  it('trả về danh mục đầy đủ 12 lĩnh vực đào tạo chuẩn', async () => {
    const tracks = await curriculumService.listTracks();
    expect(tracks).toBeDefined();
    expect(tracks.length).toBe(12);

    const codes = tracks.map((t) => t.code);
    expect(codes).toContain('WEB');
    expect(codes).toContain('MOB');
    expect(codes).toContain('AIML');
    expect(codes).toContain('DATA');
    expect(codes).toContain('DEVOPS');
    expect(codes).toContain('SEC');
    expect(codes).toContain('NET');
    expect(codes).toContain('QA');
    expect(codes).toContain('GAME');
    expect(codes).toContain('IOT');
    expect(codes).toContain('SE');
    expect(codes).toContain('CP');

    // Mọi lĩnh vực có số tuần chuẩn, độ khó và vị trí nghề nghiệp
    tracks.forEach((trk) => {
      expect(trk.standardWeeks).toBeGreaterThan(0);
      expect(trk.difficulty).toBeGreaterThanOrEqual(1);
      expect(trk.difficulty).toBeLessThanOrEqual(3);
      expect(trk.roles.length).toBeGreaterThan(0);
      expect(trk.isSample).toBe(true);
    });
  });

  it('lấy câu hỏi kiểm tra đầu vào thích ứng theo lĩnh vực', async () => {
    const questions = await curriculumService.getPlacementQuestions('track_web');
    expect(questions).toBeDefined();
    expect(questions.length).toBeGreaterThan(0);
    questions.forEach((q) => {
      expect(q.id).toBeDefined();
      expect(q.moduleCode).toBeDefined();
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.correctOptionIndex).toBeGreaterThanOrEqual(0);
    });
  });

  it('đánh giá năng lực đầu vào và phân loại BỎ QUA / RÚT GỌN / HỌC ĐẦY ĐỦ', async () => {
    const evaluation = await curriculumService.evaluatePlacement('track_web', {
      weeklyHours: 8,
      answers: { pq_1: 0, pq_2: 1 },
      knownConcepts: ['c_cpp'],
    });

    expect(evaluation.trackCode).toBe('WEB');
    expect(evaluation.savedWeeks).toBeGreaterThanOrEqual(0);
    expect(evaluation.effectiveWeeks).toBe(evaluation.standardWeeks - evaluation.savedWeeks);
    expect(evaluation.radar.length).toBeGreaterThan(0);

    const statuses = evaluation.radar.map((r) => r.status);
    expect(statuses).toContain('skipped');
    expect(statuses).toContain('condensed');
    expect(statuses).toContain('full');
  });

  it('danh sách tuần và 5 mục học theo đúng trình tự bắt buộc', async () => {
    const weeks = await curriculumService.listEnrollmentWeeks('enr_web_sample');
    expect(weeks.length).toBeGreaterThan(0);

    const week1 = await curriculumService.getWeekDetail('enr_web_sample', 1);
    expect(week1.globalWeekNo).toBe(1);
    expect(week1.items.length).toBe(5);

    // Thứ tự 5 mục: BÀI GIẢNG -> FLASHCARD -> TRẮC NGHIỆM -> LUYỆN CODE -> TỰ LUẬN
    expect(week1.items[0].itemType).toBe('lecture');
    expect(week1.items[1].itemType).toBe('flashcard_deck');
    expect(week1.items[2].itemType).toBe('quiz');
    expect(week1.items[3].itemType).toBe('code');
    expect(week1.items[4].itemType).toBe('essay');

    expect(week1.items[0].orderIndex).toBe(1);
    expect(week1.items[1].orderIndex).toBe(2);
    expect(week1.items[2].orderIndex).toBe(3);
    expect(week1.items[3].orderIndex).toBe(4);
    expect(week1.items[4].orderIndex).toBe(5);
  });

  it('ghi nhận hoàn thành mục học vào server', async () => {
    const res = await curriculumService.completeItem('item_lec_1', {
      enrollmentId: 'enr_web_sample',
      timeSpentSeconds: 600,
      status: 'completed',
    });
    expect(res.status).toBe('completed');
  });

  it('tiến độ tổng thể của sinh viên phản ánh trạng thái lộ trình', async () => {
    const progress = await curriculumService.getMyOverallProgress();
    expect(progress).toBeDefined();
    expect(typeof progress.hasActiveRoadmap).toBe('boolean');
    expect(progress.activeEnrollmentsCount).toBeGreaterThanOrEqual(0);
  });
});
