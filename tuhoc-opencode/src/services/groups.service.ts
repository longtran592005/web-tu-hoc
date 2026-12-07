import { env } from '@/lib/env';
import { http } from './http-client';
import { mockGroupsService } from './mock/groups.mock';
import type { CreateGroupPayload, GroupFilters, GroupMessage, Paginated, StudyGroup } from '@/types';

export interface GroupsService {
  list(filters: GroupFilters): Promise<Paginated<StudyGroup>>;
  getDetail(groupId: string, options?: { markRead?: boolean }): Promise<{ group: StudyGroup; messages: GroupMessage[] }>;
  create(payload: CreateGroupPayload): Promise<StudyGroup>;
  join(groupId: string): Promise<StudyGroup>;
  leave(groupId: string): Promise<StudyGroup>;
  /** Gửi tin nhắn thảo luận trong nhóm */
  sendMessage(groupId: string, content: string): Promise<GroupMessage>;
}

export const httpGroupsService: GroupsService = {
  list: (filters) => http.get<Paginated<StudyGroup>>('/groups', { query: { ...filters } }),
  getDetail: (groupId, options) => http.get<{ group: StudyGroup; messages: GroupMessage[] }>(`/groups/${groupId}`, { query: { markRead: options?.markRead ?? false } }),
  create: (payload) => http.post<StudyGroup>('/groups', payload),
  join: (groupId) => http.post<StudyGroup>(`/groups/${groupId}/join`),
  leave: (groupId) => http.post<StudyGroup>(`/groups/${groupId}/leave`),
  sendMessage: (groupId, content) => http.post<GroupMessage>(`/groups/${groupId}/messages`, { content }),
};

export const groupsService: GroupsService = env.useMock ? mockGroupsService : httpGroupsService;

export { mockGroupsService };
