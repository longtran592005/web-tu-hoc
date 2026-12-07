import { env } from '@/lib/env';
import { http } from './http-client';
import { mockNotesService } from './mock/notes.mock';
import type { CreateNotePayload, Note, NoteFilters, Paginated } from '@/types';

export interface NotesService {
  list(filters: NoteFilters): Promise<Paginated<Note>>;
  create(payload: CreateNotePayload): Promise<Note>;
  update(noteId: string, patch: Partial<CreateNotePayload> & { pinned?: boolean }): Promise<Note>;
  remove(noteId: string): Promise<void>;
}

export const httpNotesService: NotesService = {
  list: (filters) => http.get<Paginated<Note>>('/notes', { query: { ...filters } }),
  create: (payload) => http.post<Note>('/notes', payload),
  update: (noteId, patch) => http.patch<Note>(`/notes/${noteId}`, patch),
  remove: (noteId) => http.delete<void>(`/notes/${noteId}`),
};

export const notesService: NotesService = env.useMock ? mockNotesService : httpNotesService;

export { mockNotesService };
