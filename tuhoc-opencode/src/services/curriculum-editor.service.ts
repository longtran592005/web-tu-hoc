import { httpClient } from '@/services/http-client';

export interface CurriculumModuleSummary {
  code: string;
  title: string;
  totalWeeks: number;
  status: string;
  canEdit: boolean;
  teacherAllowed: boolean;
  activeVersion: number;
}

export interface CurriculumEditorItem {
  id: string;
  itemId: string;
  title: string;
  itemType: 'lecture' | 'video' | 'textbook' | 'code_problem' | 'quiz' | 'flashcard' | 'essay' | string;
  blockType: 'learning' | 'practice';
  ord: number;
  dueDayOfWeek: number;
  unlockAt: string | null;
  isRequired: boolean;
  estimatedMinutes: number;
  customMetadata?: Record<string, any>;
  status?: string;
}

export interface CurriculumEditorWeek {
  weekNumber: number;
  title: string;
  learning: CurriculumEditorItem[];
  practice: CurriculumEditorItem[];
  totalEstimatedMinutes: number;
}

export interface CurriculumEditorData {
  module: {
    code: string;
    title: string;
    activeVersion: number;
    canEdit: boolean;
    isAssignedTeacher?: boolean;
  };
  weeks: CurriculumEditorWeek[];
}

export interface CurriculumVersionHistoryItem {
  id: string;
  versionNumber: number;
  publishedBy: string;
  publishedByName: string;
  changelog: string;
  publishedAt: string;
  isActive: boolean;
  totalItems: number;
}

export interface LibrarySearchResult {
  id: string;
  setId: string;
  setKind: string;
  setTitle: string;
  ord: number;
  kind: string;
  title: string;
  locator: string;
  durationSeconds: number;
  verified: boolean;
  embeddable: boolean;
}

export interface BankSearchResult {
  id: string;
  type: 'code_problem' | 'quiz' | 'flashcard' | 'essay';
  title: string;
  difficulty?: string;
  slug?: string;
  timeLimitMs?: number;
  memoryLimitMb?: number;
}

export interface CreateCurriculumItemPayload {
  weekNumber: number;
  blockType: 'learning' | 'practice';
  itemType: string;
  itemId: string;
  title: string;
  ord?: number;
  dueDayOfWeek?: number;
  estimatedMinutes?: number;
  isRequired?: boolean;
  customMetadata?: Record<string, any>;
}

export interface UpdateCurriculumItemPayload {
  title?: string;
  ord?: number;
  blockType?: 'learning' | 'practice';
  dueDayOfWeek?: number;
  estimatedMinutes?: number;
  isRequired?: boolean;
  weekNumber?: number;
}

export class CurriculumEditorService {
  async listModules(): Promise<CurriculumModuleSummary[]> {
    return httpClient.get<CurriculumModuleSummary[]>('/curriculum/modules');
  }

  async getModuleEditor(moduleCode: string): Promise<CurriculumEditorData> {
    return httpClient.get<CurriculumEditorData>(`/curriculum/modules/${moduleCode.toUpperCase()}/editor`);
  }

  async createItem(moduleCode: string, payload: CreateCurriculumItemPayload): Promise<CurriculumEditorItem> {
    return httpClient.post<CurriculumEditorItem>(`/curriculum/modules/${moduleCode.toUpperCase()}/items`, payload);
  }

  async updateItem(moduleCode: string, itemId: string, payload: UpdateCurriculumItemPayload): Promise<CurriculumEditorItem> {
    return httpClient.patch<CurriculumEditorItem>(`/curriculum/modules/${moduleCode.toUpperCase()}/items/${itemId}`, payload);
  }

  async deleteItem(moduleCode: string, itemId: string): Promise<{ success: boolean; deletedId: string }> {
    return httpClient.delete<{ success: boolean; deletedId: string }>(`/curriculum/modules/${moduleCode.toUpperCase()}/items/${itemId}`);
  }

  async reorderItems(
    moduleCode: string,
    items: Array<{ id: string; ord: number; blockType: string; weekNumber: number }>
  ): Promise<{ success: boolean; updatedCount: number }> {
    return httpClient.put<{ success: boolean; updatedCount: number }>(`/curriculum/modules/${moduleCode.toUpperCase()}/reorder`, {
      items,
    });
  }

  async publishVersion(moduleCode: string, changelog: string): Promise<{ success: boolean; versionNumber: number }> {
    return httpClient.post<{ success: boolean; versionNumber: number }>(`/curriculum/modules/${moduleCode.toUpperCase()}/publish`, {
      changelog,
    });
  }

  async rollbackVersion(moduleCode: string, versionId: string): Promise<{ success: boolean; versionNumber: number }> {
    return httpClient.post<{ success: boolean; versionNumber: number }>(
      `/curriculum/modules/${moduleCode.toUpperCase()}/rollback/${versionId}`,
      {}
    );
  }

  async getVersions(moduleCode: string): Promise<CurriculumVersionHistoryItem[]> {
    return httpClient.get<CurriculumVersionHistoryItem[]>(`/curriculum/modules/${moduleCode.toUpperCase()}/versions`);
  }

  async searchLibrary(params: {
    moduleCode?: string;
    query?: string;
    kind?: string;
  }): Promise<LibrarySearchResult[]> {
    return httpClient.get<LibrarySearchResult[]>('/curriculum/library/search', {
      query: {
        module_code: params.moduleCode,
        q: params.query,
        kind: params.kind,
      },
    });
  }

  async searchBank(params: {
    moduleCode?: string;
    query?: string;
    type?: string;
    difficulty?: string;
  }): Promise<BankSearchResult[]> {
    return httpClient.get<BankSearchResult[]>('/curriculum/bank/search', {
      query: {
        module_code: params.moduleCode,
        q: params.query,
        type: params.type,
        difficulty: params.difficulty,
      },
    });
  }
}

export const curriculumEditorService = new CurriculumEditorService();
