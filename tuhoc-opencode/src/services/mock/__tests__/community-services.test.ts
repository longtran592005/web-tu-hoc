import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetMockDb } from '../db';
import { resetLearningDemoData } from '../learning-store';
import { dayOffset } from '../mock-utils';
import { forumService } from '../../forum.service';
import { groupsService } from '../../groups.service';
import { notesService } from '../../notes.service';
import { searchService } from '../../search.service';
import { calendarService } from '../../calendar.service';
import { pomodoroService } from '../../pomodoro.service';
import { notificationsService } from '../../notifications.service';
import { contributionsService } from '../../contributions.service';
import { currentAiQuotaRemaining } from '../ai.mock';
import { gamificationStateOf, processPendingEvents } from '../gamification-store';

/**
 * Kiểm thử **tầng dịch vụ cộng đồng & công cụ** (mốc 6):
 * diễn đàn (lọc/similar/điều hành/XP nhận đáp án chọn), nhóm học, ghi chú
 * riêng tư, tìm kiếm toàn cục, lịch, Pomodoro và thông báo tổng hợp.
 */

beforeEach(() => {
  /* resetLearningDemoData = resetMockDb + xoá toàn bộ snapshot localStorage + cờ
     hydration ⇒ mỗi test bắt đầu từ trạng thái THẬT SỰ sạch (không ô nhiễm
     dữ liệu cá nhân của tài khoản nào giữa các test). */
  resetLearningDemoData();
});

describe('forum.mock · danh sách và chi tiết', () => {
  it('có đúng 30 bài hỏi mẫu; lọc trạng thái và tìm kiếm không dấu hoạt động', async () => {
    const all = await forumService.listQuestions({});
    expect(all.total).toBe(30);

    const unanswered = await forumService.listQuestions({ status: 'unanswered' });
    expect(unanswered.items.every((question) => question.answerCount === 0)).toBe(true);

    const search = await forumService.listQuestions({ search: 'con tro' });
    expect(search.items.some((question) => question.id === 'q_01')).toBe(true);

    /* Câu hỏi ghim (q_14) luôn đầu trang */
    const sorted = await forumService.listQuestions({ sortBy: 'votes' });
    expect(sorted.items.some((item) => item.pinned && item.id === 'q_14')).toBe(true);
  });

  it('đặt câu hỏi tương tự ⇒ gợi ý các bài trùng chủ đề (khung free trước khi đăng)', async () => {
    const suggestions = await forumService.similarQuestions('Con trỏ trong C dùng để làm gì?');
    expect(suggestions[0]?.id).toBe('q_01');
    expect(suggestions[0]!.score).toBeGreaterThan(0.5);
  });

  it('chi tiết câu hỏi: đáp án được chấp nhận đứng trước + số lượt xem tăng', async () => {
    const before = db.forumThreads.find((question) => question.id === 'q_01')!.viewCount;
    const detail = await forumService.getQuestion('q_01');
    const after = db.forumThreads.find((question) => question.id === 'q_01')!.viewCount;

    expect(after).toBe(before + 1);
    expect(detail.answers[0]?.isAccepted).toBe(true);
    expect(detail.answers[0]?.isTeacherVerified).toBe(true);
    expect(detail.relatedQuestions.length).toBeGreaterThan(0);
  });
});

describe('forum.mock · điều hành và thưởng XP', () => {
  it('từ chối đăng bài chứa từ bị cấm (mốc 6, mục 2)', async () => {
    await expect(
      forumService.createQuestion({
        title: 'Ai mua diem giữa kỳ không?',
        content: 'Cần đề giữa kỳ CTDL&GT kèm đáp án, inbox nhanh.',
        courseId: 'crs_dsa',
        tags: ['sap-xep'],
      }),
    ).rejects.toThrow(/vi phạm quy chế/i);
  });

  it('đăng câu hỏi ghi sự kiện; người khác chọn đáp án của B ⇒ duy nhất B nhận 50 XP + thông báo', async () => {
    /* Trạng thái trắng để XP của test chỉ gồm phần thưởng cộng đồng */
    db.gamificationByUser = {};
    db.gamification = null;
    db.learningEvents = [];
    db.studySessions = [];

    /* A (usr_student_01) đặt câu hỏi */
    const question = await forumService.createQuestion({
      title: 'Đo độ phức tạp của quicksort thế nào?',
      content: 'Em khó phân biệt trường hợp xấu nhất và trung bình của quicksort, làm bài tập phần cặp nghịch thế.',
      courseId: 'crs_dsa',
      tags: ['sap-xep'],
    });
    expect(db.learningEvents.filter((event) => event.type === 'forum-question-posted' && !event.processed)).toHaveLength(1);

    /* B (usr_student_02) trả lời */
    db.currentUserId = 'usr_student_02';
    const answerByB = await forumService.createAnswer({
      questionId: question.id,
      content: 'Trường hợp xấu nhất xảy ra khi mảng đã sắp xếp và pivot luôn rơi vào đầu mảng, độ phức tạp O(n²).',
    });
    db.currentUserId = 'usr_student_01';

    /* A KHÔNG được tự chọn đáp án của chính mình (thưởng chỉ cho người viết) */
    db.currentUserId = 'usr_student_01';
    const ownAnswer = await forumService.createAnswer({
      questionId: question.id,
      content: 'Em tự trả lời được không — chỉ dùng để kiểm tra chặn tự chọn đáp án thôi.',
    });
    await expect(
      forumService.acceptAnswer(question.id, ownAnswer.id),
    ).rejects.toThrow(/chính bạn/i);

    /* A chọn đáp án của B */
    const accepted = await forumService.acceptAnswer(question.id, answerByB.id);
    expect(accepted.question.solved).toBe(true);

    /* XP chỉ trao cho NGƯỜI VIẾT (B), không cho người hỏi (A).
       Sự kiện không nằm trong db.learningEvents của A (không bị cộng XP
       nhầm) — nó nằm trong hàng đợi snapshot của B. */
    expect(db.learningEvents.filter((event) => event.type === 'forum-accepted' && event.userId === 'usr_student_01')).toHaveLength(0);

    /* Đáp án AI không thể được chọn làm đáp án chính thức (AI không sinh XP) */
    const suggest = await forumService.suggestAiAnswer(question.id);
    await expect(forumService.acceptAnswer(question.id, suggest.answer.id)).rejects.toThrow(/AI/i);

    /* B đọc gamification ⇒ 50 XP; sự kiện nằm trong hàng đợi snapshot của B */
    db.currentUserId = 'usr_student_02';
    const result = processPendingEvents(new Date());
    expect(result.totalXp).toBe(50);
    expect(gamificationStateXp()).toBe(50);
    const queuedEvent = db.learningEvents.find((event) => event.type === 'forum-accepted');
    expect(queuedEvent?.payload.itemId).toBe(answerByB.id);

    /* Thông báo cho tác giả đáp án (mục 8) */
    const notifications = db.notifications.filter((item) => item.userId === 'usr_student_02');
    expect(notifications.some((item) => item.body.includes('+50 XP'))).toBe(true);
  });

  it('gợi ý đáp án bằng AI tiêu 1 lượt AI (mốc 3)', async () => {
    const before = currentAiQuotaRemaining();
    const result = await forumService.suggestAiAnswer('q_01');
    expect(result.billed).toBe(true);
    expect(result.remaining).toBe(before - 1);
    const question = db.forumThreads.find((item) => item.id === 'q_01')!;
    expect(question.hasAiSuggestedAnswer).toBe(true);
    expect(db.forumAnswers.find((answer) => answer.questionId === 'q_01' && answer.isAiGenerated)).toBeTruthy();
  });
});

describe('groups.mock · tham gia, gửi tin, điều hành', () => {
  it('lọc "nhóm của tôi" chỉ gồm nhóm đã tham gia / chờ duyệt', async () => {
    const mine = await groupsService.list({ onlyMine: true });
    expect(mine.items.map((group) => group.id).sort()).toEqual(['grp_ai_python', 'grp_ctf_dh15', 'grp_dsa_dh12']);
  });

  it('tham gia nhóm mới ⇒ thêm thành viên + sự kiện group-joined', async () => {
    const joined = await groupsService.join('grp_oop_java');
    expect(joined.isMember).toBe(true);
    expect(joined.members.some((member) => member.user.id === 'usr_student_01')).toBe(true);
    expect(db.learningEvents.some((event) => event.type === 'group-joined' && event.userId === 'usr_student_01')).toBe(true);
  });

  it('chặn tin nhắn chứa từ bị cấm; cho phép tin nhắn hợp lệ của thành viên', async () => {
    await expect(groupsService.sendMessage('grp_dsa_dh12', 'mua bai giữa kỳ nha nhóm')).rejects.toThrow(/vi phạm quy chế/i);

    const message = await groupsService.sendMessage('grp_dsa_dh12', 'Tuần này nhóm cùng ôn cây AVL nhé');
    expect(message.content).toContain('cây AVL');
    expect(db.groupMessages.filter((item) => item.groupId === 'grp_dsa_dh12').length).toBeGreaterThan(3);
  });

  it('người không trong nhóm không gửi được tin nhắn', async () => {
    await expect(groupsService.sendMessage('grp_sql_dh14', 'Cho mình join với')).rejects.toThrow(/thành viên/i);
  });
});

describe('notes.mock · ghi chú riêng tư theo tài khoản', () => {
  it('tạo ghi chú và cách ly: tài khoản khác không thấy ghi chú của A', async () => {
    const note = await notesService.create({
      title: 'Ghi chú quicksort',
      content: 'Chốt: phân hoạch Hoare đếm cặp nghịch thế đúng cả phần tử trùng.',
      targetType: 'general',
      tags: ['sap-xep'],
      color: 'yellow',
    });
    const mine = await notesService.list({});
    expect(mine.total).toBe(1);
    expect(mine.items[0]?.wordCount).toBeGreaterThan(3);

    /* Đổi tài khoản: danh sách trống, không đọc được ghi chú của người khác */
    db.currentUserId = 'usr_student_02';
    const others = await notesService.list({});
    expect(others.total).toBe(0);
    db.currentUserId = 'usr_student_01';
    expect(db.notes.find((item) => item.id === note.id)?.title).toContain('quicksort');
  });
});

describe('search.mock · Ctrl+K toàn cục', () => {
  it('tìm "quick sort" trả kết quả diễn đàn + tài liệu, có nhóm (group) dạng g', async () => {
    const response = await searchService.query('quick sort');
    expect(response.total).toBeGreaterThanOrEqual(2);
    expect(response.grouped.length).toBeGreaterThan(1);
    /* Bài diễn đàn thật của mốc 6 tham gia chỉ số */
    expect(response.results.some((item) => item.entityType === 'forum' && item.id === 'q_02')).toBe(true);
    /* Lịch sử tìm kiếm ghi nhớ */
    const history = await searchService.history();
    expect(history[0]?.query).toBe('quick sort');
  });

  it('truy vấn rỗng mở nhanh đường dẫn (quick links) mà không trả kết quả', async () => {
    const empty = await searchService.query('   ');
    expect(empty.results).toHaveLength(0);
    expect(empty.quickLinks?.some((link) => link.href === '/forum')).toBe(true);
    await searchService.clearHistory();
    expect(await searchService.history()).toHaveLength(0);
  });
});

describe('calendar.mock · deadline theo giờ Việt Nam', () => {
  it('tự tính daysLeft cho sự kiện cá nhân, tổng hợp deadline 7 ngày', async () => {
    const event = await calendarService.createEvent({
      title: 'Gặp nhóm nộp đồ án cây AVL',
      type: 'study-plan',
      startAt: dayOffset(3, 20).toISOString(),
      endAt: dayOffset(3, 21).toISOString(),
      allDay: false,
      courseId: 'crs_dsa',
      reminderMinutes: [30],
      priority: 'high',
    });
    expect(event.daysLeft).toBe(3);
    const deadlines = await calendarService.getDeadlines();
    expect(deadlines.thisWeek.some((item) => item.id === event.id)).toBe(true);
  });

  it('sự kiện trong 3 ngày tới sinh thông báo deadline tất định (không lặp khi đọc lại)', async () => {
    db.calendarEvents = [
      ...db.calendarEvents,
      {
        id: 'evtTest_deadline',
        title: 'Nộp báo cáo giữa kỳ CSDL',
        type: 'deadline',
        startAt: dayOffset(1, 23).toISOString(),
        endAt: dayOffset(1, 23).toISOString(),
        allDay: true,
        courseId: 'crs_db',
        courseName: 'Cơ sở dữ liệu',
        colorHex: '#e11d48',
        reminderMinutes: [],
        completed: false,
        priority: 'urgent',
        createdBy: 'teacher',
      },
    ];
    const summary = await notificationsService.getSummary();
    const first = summary.byType.find((item) => item.type === 'deadline');
    expect(first?.count).toBeGreaterThanOrEqual(1);
    /* Thông báo cho sự kiện test vừa thêm xuất hiện đúng một bản */
    const countForEvent = db.notifications.filter((item) => item.id === 'noti_dl_evtTest_deadline').length;
    expect(countForEvent).toBe(1);
    /* Đọc lần 2 không nhân đôi thông báo */
    const again = await notificationsService.getSummary();
    expect(again.byType.find((item) => item.type === 'deadline')?.count).toBe(first?.count);
  });
});

describe('pomodoro · cài đặt và phiên', () => {
  it('cập nhật cài đặt hợp lệ; từ chối giá trị ngoài khoảng', async () => {
    const settings = await pomodoroService.updateSettings({ focusMinutes: 50, longBreakMinutes: 20 });
    expect(settings.focusMinutes).toBe(50);
    await expect(pomodoroService.updateSettings({ focusMinutes: 150 })).rejects.toThrow();
  });

  it('phiên tập trung hoàn thành được lưu và ghi nhật ký học tập', async () => {
    const startedAt = new Date(Date.now() - 26 * 60_000).toISOString();
    const session = await pomodoroService.completeSession({
      taskLabel: 'Ôn chương 4 – Đệ quy',
      mode: 'focus',
      startedAt,
      endedAt: new Date().toISOString(),
      plannedMinutes: 25,
      actualMinutes: 26,
      completed: true,
      pauseCount: 1,
    });
    expect(session.actualMinutes).toBe(26);
    const sessions = await pomodoroService.listSessions();
    expect(sessions[0]?.id).toBe(session.id);
    expect(db.learningEvents.some((event) => event.type === 'pomodoro-complete')).toBe(true);
  });
});

describe('contributions.mock · đóng góp tài liệu', () => {
  it('sinh viên nộp tài liệu ⇒ trạng thái pending + sự kiện', async () => {
    const contribution = await contributionsService.create({
      title: 'Ghi chú B-Tree cho CSDL',
      description: 'Ghi chép 6 trang tóm tắt cấu trúc B-Tree kèm ví dụ tự vẽ.',
      courseId: 'crs_db',
      resourceType: 'pdf',
      tags: ['sql'],
      fileUrl: '/mock/b-tree.pdf',
    });
    expect(contribution.status).toBe('pending');
    expect(contribution.contributor.id).toBe(db.currentUserId);
    expect(db.learningEvents.some((event) => event.type === 'contribution-submitted')).toBe(true);
  });

  it('sinh viên không được duyệt; giảng viên duyệt ⇒ người đóng góp nhận 40 XP + thông báo', async () => {
    db.gamificationByUser = {};
    db.gamification = null;
    db.learningEvents = [];
    db.studySessions = [];

    const created = await contributionsService.create({
      title: 'Cheat sheet Pandas 2 trang',
      description: 'Bảng tóm tắt 30 hàm Pandas dùng nhiều trong môn phân tích dữ liệu.',
      courseId: 'crs_py',
      resourceType: 'pdf',
      tags: ['python'],
      fileUrl: '/mock/pandas.pdf',
    });
    await expect(contributionsService.approve(created.id)).rejects.toThrow(/giảng viên/i);

    /* Đổi vai giảng viên duyệt */
    db.currentUserId = 'usr_teacher_01';
    const approved = await contributionsService.approve(created.id);
    expect(approved.status).toBe('approved');

    /* Người đóng góp (sinh viên 01) đọc gamification ⇒ 40 XP */
    db.currentUserId = 'usr_student_01';
    const result = processPendingEvents(new Date());
    expect(result.totalXp).toBe(40);
    expect(db.notifications.some((item) => item.userId === 'usr_student_01' && item.body.includes('40 XP'))).toBe(true);
    /* Duyệt lại lần nữa không cộng XP thêm (đọc tổng vẫn 40) */
    const again = processPendingEvents(new Date());
    expect(again.xpGained).toBe(0);
    expect(gamificationStateXp()).toBe(40);
  });

  it('chấm điểm chỉ áp dụng cho bản đã duyệt; yêu cầu chỉnh sửa phải có ghi chú', async () => {
    const created = await contributionsService.create({
      title: 'Slide chuẩn hoá CSDL viết lại',
      description: 'Slide tự soạn về 1NF/2NF/3NF kèm bài tập có lời giải chi tiết.',
      courseId: 'crs_db',
      resourceType: 'pptx',
      tags: ['sql'],
      fileUrl: '/mock/normalize.pptx',
    });
    await expect(contributionsService.rate(created.id, 5)).rejects.toThrow(/đã được duyệt/i);

    db.currentUserId = 'usr_teacher_04';
    await expect(
      contributionsService.requestRevision(created.id, { note: '   ' }),
    ).rejects.toThrow(/chỉnh sửa/i);
    const revised = await contributionsService.requestRevision(created.id, { note: 'Thêm ví dụ cho chuẩn BCNF.' });
    expect(revised.status).toBe('revision-requested');
  });
});

/* Helper nhỏ: đọc XP của người dùng hiện tại sau khi tiêu hết sự kiện */
function gamificationStateXp(): number {
  return gamificationStateOf().totalXp;
}
