import { MOCK_LATENCY, matchKeyword, mockDelay, sortItems } from './mock-utils';
import { AppError } from '@/lib/errors';
import { matchedBannedWords } from '@/lib/moderation';
import { db } from './db';
import { emitLearningEventFor, ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import { authorOf } from './data/community';
import type { CreateGroupPayload, GroupFilters, GroupMessage, Paginated, StudyGroup } from '@/types';
import type { GroupsService } from '../groups.service';

/**
 * Mock **nhóm học tập** (mốc 6, mục 4). Dữ liệu nhóm dùng chung; việc tham gia
 * nhóm của người dùng hiện tại lưu trên đối tượng nhóm (`isMember`/`isPending`).
 */

function currentUserId(): string {
  ensureLearningHydrated();
  return db.currentUserId;
}

function paginate<T>(items: T[], page?: number, pageSize?: number): Paginated<T> {
  const size = pageSize ?? 12;
  const current = Math.min(Math.max(1, page ?? 1), Math.max(1, Math.ceil(items.length / size)));
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    pageSize: size,
    total: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  };
}

function filterGroups(filters: GroupFilters): StudyGroup[] {
  let items = [...db.studyGroups];
  if (filters.courseId && filters.courseId !== 'all') items = items.filter((group) => group.courseId === filters.courseId);
  if (filters.level && filters.level !== 'all') items = items.filter((group) => group.level === filters.level);
  if (filters.onlyMine) items = items.filter((group) => group.isMember || group.isPending);
  if (filters.onlyOpen) items = items.filter((group) => group.memberCount < group.maxMembers || group.isPending);
  if (filters.search?.trim()) {
    items = items.filter((group) => matchKeyword(group.name, filters.search) || matchKeyword(group.description, filters.search));
  }
  /* Nhóm của tôi luôn đầu trang, sau đó theo lượt thành viên */
  return sortItems(
    items,
    (a, b) => (Number(b.isMember || b.isPending) - Number(a.isMember || a.isPending)) || a.memberCount - b.memberCount,
    'desc',
  );
}

function findGroupOrThrow(groupId: string): StudyGroup {
  const group = db.studyGroups.find((item) => item.id === groupId);
  if (!group) throw AppError.notFound('Không tìm thấy nhóm học tập.');
  return group;
}

export const mockGroupsService: GroupsService = {
  async list(filters: GroupFilters): Promise<Paginated<StudyGroup>> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    const query = filters as GroupFilters & { page?: number; pageSize?: number };
    return paginate(filterGroups(filters), query.page, query.pageSize);
  },

  async getDetail(groupId, options): Promise<{ group: StudyGroup; messages: GroupMessage[] }> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    const group = findGroupOrThrow(groupId);
    if (group.visibility === 'private' && !group.isMember) {
      /* Nhóm kín: người ngoài chỉ thấy mô tả, không thấy tài nguyên/phiên */
      group.nextSessionAt = undefined;
      group.challenge = undefined;
    }
    if (options?.markRead) group.unreadMessages = 0;
    const messages = sortItems(
      db.groupMessages.filter((message) => message.groupId === groupId),
      (a, b) => a.createdAt.localeCompare(b.createdAt),
      'asc',
    );
    persistLearning();
    return { group, messages };
  },

  async create(payload: CreateGroupPayload): Promise<StudyGroup> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    if (payload.name.trim().length < 6) throw AppError.validation('Tên nhóm cần ít nhất 6 ký tự.');
    const thread = db.studyGroups[0];
    const now = new Date().toISOString();
    const me = authorOf(db.currentUserId);
    const group: StudyGroup = {
      id: makeId('grp'),
      name: payload.name.trim(),
      description: payload.description ?? 'Nhóm học tập mới của sinh viên.',
      courseId: payload.courseId,
      courseName: thread?.courseName ?? 'Môn học',
      courseShortName: thread?.courseShortName ?? 'MH',
      colorHex: '#3b82f6',
      owner: me,
      memberCount: 1,
      maxMembers: payload.maxMembers ?? 8,
      level: payload.level,
      goal: payload.goal,
      weeklyTargetMinutes: payload.weeklyTargetMinutes,
      members: [{ id: `gm_${db.currentUserId}`, user: me, role: 'leader', joinedAt: now, weeklyMinutes: 0, completedTasks: 0, online: true }],
      isMember: true,
      isPending: false,
      visibility: payload.visibility ?? 'public',
      createdAt: now,
      unreadMessages: 0,
    };
    db.studyGroups = [group, ...db.studyGroups];
    persistLearning();
    return group;
  },

  async join(groupId: string): Promise<StudyGroup> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const group = findGroupOrThrow(groupId);
    const me = db.currentUserId;
    if (group.isMember) throw AppError.validation('Bạn đã là thành viên của nhóm này.');
    if (!group.isPending && group.memberCount >= group.maxMembers) {
      throw AppError.validation('Nhóm đã đủ thành viên.');
    }
    const pending = group.isPending;
    group.isPending = false;
    if (!group.isMember) group.isMember = true;
    group.memberCount += 1;
    group.members = [
      { id: `gm_${me}`, user: authorOf(me), role: 'member', joinedAt: new Date().toISOString(), weeklyMinutes: 0, completedTasks: 0, online: false },
      ...group.members,
    ];
    emitEventSafe('group-joined', { itemId: group.id, joined: !pending });
    persistLearning();
    return group;
  },

  async leave(groupId: string): Promise<StudyGroup> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const group = findGroupOrThrow(groupId);
    if (!group.isMember && !group.isPending) throw AppError.validation('Bạn chưa tham gia nhóm này.');
    if (group.owner.id === db.currentUserId) {
      throw AppError.validation('Trưởng nhóm không thể rời nhóm — hãy nhượng quyền trước.');
    }
    const wasMember = group.isMember;
    group.isMember = false;
    group.isPending = false;
    if (wasMember) {
      group.memberCount -= 1;
      group.members = group.members.filter((member) => member.user.id !== db.currentUserId);
    }
    emitEventSafe('group-joined', { itemId: group.id, joined: false });
    persistLearning();
    return group;
  },

  async sendMessage(groupId: string, content: string): Promise<GroupMessage> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const group = findGroupOrThrow(groupId);
    if (!group.isMember) throw AppError.forbidden('Chỉ thành viên nhóm mới gửi được tin nhắn.');
    const text = content.trim();
    if (!text) throw AppError.validation('Tin nhắn không được để trống.');
    if (text.length > 600) throw AppError.validation('Tin nhắn tối đa 600 ký tự.');
    const banned = matchedBannedWords(text);
    if (banned.length > 0) {
      throw AppError.validation(`Tin nhắn chứa từ khoá vi phạm quy chế nhóm: ${banned.join(', ')}.`);
    }
    const message: GroupMessage = {
      id: makeId('gmd'),
      groupId,
      author: authorOf(db.currentUserId),
      content: text,
      createdAt: new Date().toISOString(),
      mentions: [],
    };
    db.groupMessages = [...db.groupMessages, message];
    persistLearning();
    return message;
  },
};

/** Ghi sự kiện tham gia nhóm (không cộng XP bản thân — dùng cho ngữ cảnh/streak) */
function emitEventSafe(type: 'group-joined', payload: Record<string, string | number | boolean>): void {
  emitLearningEventFor(type, payload);
}
