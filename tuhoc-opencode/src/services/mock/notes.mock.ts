import { MOCK_LATENCY, matchKeyword, mockDelay, sortItems } from './mock-utils';
import { AppError } from '@/lib/errors';
import { db } from './db';
import { ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import type { CreateNotePayload, Note, NoteFilters, Paginated } from '@/types';
import type { NotesService } from '../notes.service';

/**
 * Mock **ghi chú cá nhân** (mốc 6, mục 5). Ghi chú là dữ liệu **riêng tư theo
 * người dùng** — được lưu trong snapshot học tập của từng tài khoản; đổi vai
 * trò demo phải không thấy ghi chú của người khác (cách ly dữ liệu).
 */

const WORD_RE = /\S+/g;

function wordCount(text: string): number {
  return text.match(WORD_RE)?.length ?? 0;
}

function myNotes(): Note[] {
  ensureLearningHydrated();
  return db.notes.filter((note) => note.userId === db.currentUserId);
}

function filterNotes(filters: NoteFilters): Note[] {
  let items = [...myNotes()];
  if (filters.targetType && filters.targetType !== 'all') items = items.filter((note) => note.targetType === filters.targetType);
  if (filters.courseId && filters.courseId !== 'all') items = items.filter((note) => note.courseId === filters.courseId);
  if (filters.tag && filters.tag !== 'all') items = items.filter((note) => note.tags.includes(filters.tag as string));
  if (filters.search?.trim()) {
    items = items.filter((note) => matchKeyword(`${note.title} ${note.content}`, filters.search));
  }
  switch (filters.sortBy) {
    case 'title':
      items = sortItems(items, (a, b) => a.title.localeCompare(b.title, 'vi'), 'asc');
      break;
    case 'course':
      items = sortItems(items, (a, b) => (a.courseName ?? '').localeCompare(b.courseName ?? '', 'vi'), 'asc');
      break;
    default:
      items = sortItems(items, (a, b) => a.updatedAt.localeCompare(b.updatedAt), 'desc');
      break;
  }
  /* Ghi chú ghim luôn nổi đầu */
  return [...items.filter((note) => note.pinned), ...items.filter((note) => !note.pinned)];
}

function findNoteOrThrow(noteId: string): Note {
  const note = myNotes().find((item) => item.id === noteId);
  if (!note) throw AppError.notFound('Không tìm thấy ghi chú.');
  return note;
}

function paginate<T>(items: T[], filters: NoteFilters): Paginated<T> {
  const query = filters as NoteFilters & { page?: number; pageSize?: number };
  const size = query.pageSize ?? 24;
  const current = Math.min(Math.max(1, query.page ?? 1), Math.max(1, Math.ceil(items.length / size)));
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    pageSize: size,
    total: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  };
}

export const mockNotesService: NotesService = {
  async list(filters: NoteFilters): Promise<Paginated<Note>> {
    await mockDelay(MOCK_LATENCY.fast);
    return paginate(filterNotes(filters), filters);
  },

  async create(payload: CreateNotePayload): Promise<Note> {
    await mockDelay(MOCK_LATENCY.fast);
    const title = payload.title.trim();
    if (!title) throw AppError.validation('Ghi chú cần có tiêu đề.');
    if (!payload.content.trim()) throw AppError.validation('Ghi chú cần có nội dung.');
    const now = new Date().toISOString();
    const course = payload.courseId ? db.courses.find((item) => item.id === payload.courseId) : undefined;
    const targetTitle = payload.targetId
      ? db.documents.find((document) => document.id === payload.targetId)?.title
      : undefined;
    const note: Note = {
      id: makeId('note'),
      userId: db.currentUserId,
      title,
      content: payload.content,
      targetType: payload.targetType,
      targetId: payload.targetId,
      targetTitle,
      courseId: payload.courseId,
      courseName: course?.name,
      position: payload.position,
      positionLabel: payload.positionLabel,
      highlightedText: payload.highlightedText,
      tags: payload.tags ?? [],
      color: payload.color,
      pinned: false,
      createdAt: now,
      updatedAt: now,
      wordCount: wordCount(payload.content),
    };
    db.notes = [...db.notes, note];
    persistLearning();
    return note;
  },

  async update(noteId: string, patch: Partial<CreateNotePayload> & { pinned?: boolean }): Promise<Note> {
    await mockDelay(MOCK_LATENCY.fast);
    const note = findNoteOrThrow(noteId);
    if (patch.title !== undefined && !patch.title.trim()) throw AppError.validation('Ghi chú cần có tiêu đề.');
    const now = new Date().toISOString();
    const next: Note = {
      ...note,
      ...patch,
      title: patch.title !== undefined ? patch.title.trim() : note.title,
      content: patch.content !== undefined ? patch.content : note.content,
      tags: patch.tags ?? note.tags,
      color: patch.color ?? note.color,
      updatedAt: now,
      wordCount: wordCount(patch.content ?? note.content),
    };
    db.notes = db.notes.map((item) => (item.id === note.id ? next : item));
    persistLearning();
    return next;
  },

  async remove(noteId: string): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    findNoteOrThrow(noteId);
    db.notes = db.notes.filter((item) => item.id !== noteId);
    persistLearning();
  },
};
