#!/usr/bin/env node
/**
 * DATA-1 mục 1: Converter mock → seed.
 *
 * Xuất dữ liệu mẫu đã soạn ở src/services/mock/data/* sang JSON chuẩn để
 * backend seed (scripts/seed_demo.py) nạp UPSERT theo id ổn định (idempotent).
 *
 * Chạy từ thư mục frontend:
 *   npx tsx scripts/export-mock-seed.mjs
 *   # hoặc chỉ định thư mục đích:
 *   npx tsx scripts/export-mock-seed.mjs --out ../ai-learning-hub-api/seed_data
 *
 * File xuất ra (backend seed_data/):
 *   users.json                — tài khoản demo (code, role, tên, email, lớp...)
 *   documents.json            — học liệu (id giữ nguyên: doc_c_video_01 ...)
 *   document_chapters.json    — chương mục (video + PDF outline)
 *   transcripts.json          — phụ đề video (mốc giây)
 *   document_chunks.json      — đoạn văn bản cho AI trích dẫn
 *   document_notes.json       — ghi chú theo trang/mốc thời gian
 *   flashcard_decks.json      — bộ thẻ (deck_c_pointers ...)
 *   flashcards.json           — thẻ SM-2
 *   forum_questions.json      — câu hỏi diễn đàn
 *   forum_answers.json        — trả lời
 *   forum_votes.json          — phiếu vote
 *   faqs.json                 — kho FAQ (AiMessage.is_faq)
 *   lecture_notes.json        — bài giảng GV
 *   lecture_note_versions.json
 *   notifications.json        — thông báo mẫu
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { mockAuthUsers, DEMO_ACCOUNTS } from '../src/services/mock/data/users.ts';
import {
  mockDocuments,
  mockDocumentOutlines,
  mockVideoChapters,
  mockTranscripts,
  mockDocumentChunks,
  mockDocumentNotes,
} from '../src/services/mock/data/documents.ts';
import { mockDecks, mockFlashcards } from '../src/services/mock/data/flashcards.ts';
import {
  mockForumQuestions,
  mockForumAnswers,
  mockForumVotes,
  mockForumTags,
} from '../src/services/mock/data/community.ts';
import { mockFaqEntries } from '../src/services/mock/data/ai.ts';
import { mockLectureNotes, mockLectureNoteVersions } from '../src/services/mock/data/lecture-notes.ts';
import { mockNotifications } from '../src/services/mock/data/notifications.ts';

const outDir = (() => {
  const idx = process.argv.indexOf('--out');
  return idx >= 0 ? path.resolve(process.argv[idx + 1]) : path.resolve('../ai-learning-hub-api/seed_data');
})();

/** mock userId (usr_student_01) → mã đăng nhập (2300273) */
const userByCode = new Map(mockAuthUsers.map((u) => [u.code, u]));
const codeOf = (mockId) => {
  const u = mockAuthUsers.find((x) => x.id === mockId);
  if (!u) return mockId;
  return u.code;
};

const files = {};

/* ============================ USERS ============================ */
files['users.json'] = mockAuthUsers.map((u) => ({
  role: u.role,
  code: u.code,
  fullName: u.fullName,
  email: u.email,
  phone: u.phone ?? null,
  bio: u.bio ?? null,
  // student
  className: u.studentProfile?.className ?? null,
  cohort: u.studentProfile?.cohort ?? null,
  majorName: u.studentProfile?.majorName ?? null,
  majorId: u.studentProfile?.majorId ?? null,
  gpa: u.studentProfile?.gpa ?? null,
  creditsEarned: u.studentProfile?.creditsEarned ?? null,
  enrolledCourseIds: u.studentProfile?.enrolledCourseIds ?? [],
  learningGoal: u.studentProfile?.learningGoal ?? null,
  preferredLearningStyle: u.studentProfile?.preferredLearningStyle ?? null,
  weeklyStudyTargetMinutes: u.studentProfile?.weeklyStudyTargetMinutes ?? null,
  dailyStudyTargetMinutes: u.studentProfile?.dailyStudyTargetMinutes ?? null,
  // teacher
  departmentName: u.teacherProfile?.departmentName ?? null,
  academicTitle: u.teacherProfile?.academicTitle ?? null,
  courseIds: u.teacherProfile?.courseIds ?? [],
  assignedClassNames: u.teacherProfile?.assignedClassNames ?? [],
  officeHours: u.teacherProfile?.officeHours ?? null,
  // admin
  adminLevel: u.adminProfile?.adminLevel ?? null,
  permissions: u.adminProfile?.permissions ?? null,
}));

/* ============================ DOCUMENTS ============================ */
files['documents.json'] = mockDocuments.map((d) => ({
  id: d.id,
  title: d.title,
  description: d.description ?? null,
  resourceType: d.resourceType,
  // school | personal | community → scope của backend
  scope: d.source,
  status: d.source === 'personal' ? 'published' : 'published',
  courseId: d.courseId,
  ownerId: codeOf(d.ownerId), // mã đăng nhập (2300273 / GV0219)
  tags: d.tags ?? [],
  difficulty: d.difficulty ?? null,
  officialLevel: d.officialLevel ?? 'none',
  fileUrl: d.fileUrl ?? null,
  externalUrl: d.externalUrl ?? null,
  youtubeId: d.youtubeId ?? null,
  videoSource: d.videoSource ?? null,
  subtitleUrl: d.subtitleUrl ?? null,
  durationSeconds: d.durationSeconds ?? null,
  pageCount: d.pageCount ?? null,
  fileSizeBytes: d.fileSizeBytes ?? null,
  viewCount: d.viewCount ?? 0,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
}));

/* Chương mục: video chapters + PDF outline (pageNumber → chương) */
const chapterRows = [];
for (const [docId, list] of Object.entries(mockVideoChapters)) {
  list.forEach((c, i) =>
    chapterRows.push({
      documentId: docId,
      title: c.title,
      startSeconds: c.startSeconds ?? c.startTime ?? 0,
      endSeconds: c.endSeconds ?? null,
      orderIndex: i,
    }),
  );
}
for (const [docId, list] of Object.entries(mockDocumentOutlines)) {
  list.forEach((o, i) =>
    chapterRows.push({
      documentId: docId,
      title: o.title,
      startSeconds: null,
      endSeconds: null,
      pageNumber: o.pageNumber ?? null,
      orderIndex: i,
    }),
  );
}
files['document_chapters.json'] = chapterRows;

/* Phụ đề */
files['transcripts.json'] = Object.entries(mockTranscripts).flatMap(([docId, list]) =>
  list.map((t) => ({
    documentId: docId,
    startSeconds: t.startSeconds ?? t.start ?? 0,
    endSeconds: t.endSeconds ?? t.end ?? 0,
    text: t.text,
    speaker: t.speaker ?? null,
  })),
);

/* Đoạn văn bản cho AI trích dẫn */
files['document_chunks.json'] = mockDocumentChunks.map((c) => ({
  documentId: c.documentId,
  chunkIndex: c.chunkIndex ?? c.index ?? 0,
  pageNumber: c.pageNumber ?? null,
  startSeconds: c.startSeconds ?? null,
  endSeconds: c.endSeconds ?? null,
  content: c.content,
}));

/* Ghi chú tài liệu */
files['document_notes.json'] = mockDocumentNotes.map((n) => ({
  ownerCode: codeOf(n.userId ?? n.ownerId ?? n.user_id ?? 'usr_student_01'),
  documentId: n.documentId,
  content: n.content,
  timestampSeconds: n.timestampSeconds ?? null,
  pageNumber: n.pageNumber ?? null,
  selectedText: n.selectedText ?? null,
  color: n.color ?? 'yellow',
}));

/* ============================ FLASHCARDS ============================ */
files['flashcard_decks.json'] = mockDecks.map((d) => ({
  id: d.id,
  ownerCode: codeOf(d.ownerId),
  courseId: d.courseId,
  name: d.name,
  description: d.description ?? null,
  colorHex: d.colorHex ?? '#2563EB',
  tags: d.tags ?? [],
  isPublic: d.isPublic ?? false,
  sourceDocumentId: d.sourceDocumentId ?? null,
}));

files['flashcards.json'] = mockFlashcards.map((c) => ({
  id: c.id,
  deckId: c.deckId,
  front: c.front,
  back: c.back,
  hint: c.hint ?? null,
  // SM-2 state
  easeFactor: c.sm2?.easeFactor ?? c.easeFactor ?? 2.5,
  repetitions: c.sm2?.repetitions ?? c.repetitions ?? 0,
  intervalDays: c.sm2?.intervalDays ?? c.intervalDays ?? 0,
  dueDate: c.sm2?.dueDate ?? c.dueDate ?? null,
  lapses: c.lapses ?? 0,
  totalReviews: c.sm2?.totalReviews ?? c.totalReviews ?? 0,
  correctReviews: c.sm2?.correctReviews ?? c.correctReviews ?? 0,
  lastReviewedAt: c.sm2?.lastReviewedAt ?? c.lastReviewedAt ?? null,
}));

/* ============================ DIỄN ĐÀN ============================ */
files['forum_questions.json'] = mockForumQuestions.map((q) => ({
  id: q.id,
  authorCode: codeOf(q.author?.id ?? q.userId),
  courseId: q.courseId ?? null,
  title: q.title,
  content: q.content ?? q.contentMarkdown ?? '',
  tags: q.tags ?? [],
  viewCount: q.views ?? q.viewCount ?? 0,
  acceptedAnswerId: q.acceptedAnswerId ?? q.acceptedAnswer?.id ?? null,
  createdAt: q.createdAt,
  isTeacherVerified: q.isTeacherVerified ?? false,
  isSolved: q.isSolved ?? false,
}));

files['forum_answers.json'] = mockForumAnswers.map((a) => ({
  id: a.id,
  questionId: a.questionId,
  authorCode: codeOf(a.author?.id ?? a.userId),
  content: a.content ?? a.contentMarkdown ?? '',
  isAccepted: a.isAccepted ?? a.isAccepted ?? false,
  isAiGenerated: a.isAiGenerated ?? false,
  isTeacherVerified: a.isTeacherVerified ?? false,
  createdAt: a.createdAt,
}));

files['forum_votes.json'] = mockForumVotes.map((v, i) => ({
  id: v.id ?? `vote_${i + 1}`,
  voterCode: codeOf(v.voterId ?? v.userId),
  targetType: v.targetType,
  targetId: v.targetId,
  value: v.value ?? 1,
}));

/* ============================ FAQ ============================ */
files['faqs.json'] = mockFaqEntries.map((f) => ({
  question: f.question,
  answer: f.answer,
  tags: f.tags ?? [],
  source: f.source ?? null,
}));

/* ============================ BÀI GIẢNG GV ============================ */
files['lecture_notes.json'] = mockLectureNotes.map((n) => ({
  documentId: n.documentId,
  authorCode: codeOf(n.authorId ?? n.author?.id ?? 'usr_teacher_01'),
  title: n.title,
  contentMarkdown: n.contentMarkdown ?? n.content ?? '',
  status: n.status ?? 'published',
  publishedAt: n.publishedAt ?? null,
  createdAt: n.createdAt ?? null,
  updatedAt: n.updatedAt ?? null,
}));

files['lecture_note_versions.json'] = mockLectureNoteVersions.map((v) => ({
  // đối chiếu bài giảng qua documentId + số thứ tự
  documentId: v.documentId ?? v.lectureNoteDocumentId ?? null,
  lectureNoteId: v.lectureNoteId ?? null,
  versionNumber: v.versionNumber ?? v.version ?? 1,
  contentMarkdown: v.contentMarkdown ?? '',
  changeSummary: v.changeSummary ?? null,
}));

/* ============================ THÔNG BÁO ============================ */
files['notifications.json'] = mockNotifications.map((n) => ({
  ownerCode: codeOf(n.userId ?? n.ownerId ?? 'usr_student_01'),
  type: n.type ?? 'system',
  title: n.title,
  body: n.body ?? n.message ?? null,
  link: n.link ?? n.url ?? null,
  isRead: n.isRead ?? false,
  createdAt: n.createdAt,
}));

/* ============================ XUẤT ============================ */
await mkdir(outDir, { recursive: true });
const summary = [];
for (const [name, data] of Object.entries(files)) {
  const target = path.join(outDir, name);
  await writeFile(target, JSON.stringify(data, null, 2), 'utf8');
  summary.push(`${name}: ${data.length} dòng`);
}
console.log(`Đã xuất ${summary.length} file JSON → ${outDir}`);
console.log(summary.join('\n'));
