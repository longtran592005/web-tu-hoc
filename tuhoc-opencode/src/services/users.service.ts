import { env } from '@/lib/env';
import { http } from './http-client';
import { mockUsersService } from './mock/users.mock';
import type {
  AuthUser,
  CreateUserPayload,
  Paginated,
  TeacherProfile,
  UpdateUserPayload,
  UserFilters,
  UserListItem,
} from '@/types';

export interface UsersService {
  list(filters: UserFilters): Promise<Paginated<UserListItem>>;
  getById(userId: string): Promise<AuthUser>;
  create(payload: CreateUserPayload): Promise<UserListItem>;
  update(userId: string, payload: UpdateUserPayload): Promise<UserListItem>;
  remove(userId: string): Promise<void>;
  bulkUpdateStatus(userIds: string[], status: UserListItem['status']): Promise<{ updated: number }>;
  getTeacherProfile(userId: string): Promise<TeacherProfile>;
  exportCsv(filters: UserFilters): Promise<string>;
}

export const httpUsersService: UsersService = {
  list: (filters) => http.get<Paginated<UserListItem>>('/users', { query: { ...filters } }),
  getById: (userId) => http.get<AuthUser>(`/users/${userId}`),
  create: (payload) => http.post<UserListItem>('/users', payload),
  update: (userId, payload) => http.patch<UserListItem>(`/users/${userId}`, payload),
  remove: (userId) => http.delete<void>(`/users/${userId}`),
  bulkUpdateStatus: (userIds, status) => http.post<{ updated: number }>('/users/bulk-status', { userIds, status }),
  getTeacherProfile: (userId) => http.get<TeacherProfile>(`/teachers/${userId}/profile`),
  exportCsv: (filters) => http.get<string>('/users/export.csv', { query: { ...filters } }),
};

export const usersService: UsersService = env.useMock ? mockUsersService : httpUsersService;

export { mockUsersService };
