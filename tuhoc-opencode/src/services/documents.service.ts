import { env } from '@/lib/env';
import { http, type RequestOptions } from './http-client';
import { mockDocumentsService } from './mock/documents.mock';
import type {
  Document,
  DocumentVersion,
  OfficialMetadataPayload,
  PublishVersionPayload,
  DocumentFilters,
  DocumentNote,
  DocumentOutlineItem,
  DocumentSearchHit,
  DocumentSummary,
  DocumentTag,
  DocumentViewerSummary,
  FavoriteToggleResult,
  ID,
  LectureNoteDocument,
  LectureNoteVersion,
  LinkDocumentPayload,
  LinkPreview,
  Paginated,
  ProcessingState,
  PublishLectureNotesPayload,
  SaveLectureNotesPayload,
  UploadDocumentPayload,
  VideoAiInsight,
  VideoBookmark,
  VideoChapter,
  VideoFaq,
  VideoProgress,
  VideoTimestampNote,
  YouTubePreview,
} from '@/types';
/** Dữ liệu đầy đủ để dựng trình xem video (chương, transcript, ghi chú, điểm ghi nhớ) */
export interface VideoPlayerData {
  document: Document;
  chapters: VideoChapter[];
  transcript: TranscriptLike[];
  insights: VideoAiInsight[];
  faqs: VideoFaq[];
  notes: VideoTimestampNote[];
  bookmarks: VideoBookmark[];
  progress: VideoProgress | null;
}

/** Dòng transcript trả về cho trình xem (giữ type cục bộ để tránh import vòng) */
export interface TranscriptLike {
  id: ID;
  startSeconds: number;
  endSeconds: number;
  text: string;
  translatedText?: string;
}

export interface CreateDocumentNotePayload {
  pageNumber: number;
  content: string;
  color: DocumentNote['color'];
  anchorText?: string;
  highlightedText?: string;
}

export interface UpdateDocumentNotePayload {
  content?: string;
  color?: DocumentNote['color'];
}

/** Ghi chú theo thời điểm trong video (mốc 2 — mục 2.3) */
export interface CreateVideoNotePayload {
  timeSeconds: number;
  content: string;
}

export interface UpdateVideoNotePayload {
  content?: string;
  timeSeconds?: number;
}

export interface VideoLibraryEntry {
  id: ID;
  title: string;
  durationSeconds: number;
  chapterTitle?: string;
  courseId: ID;
  courseShortName: string;
  thumbnailUrl?: string;
}

/**
 * Hợp đồng REST của module Thư viện học liệu (mốc 2).
 *
 * Gồm: danh sách/lọc tài liệu, thêm tài liệu (upload file / dán link), trạng thái
 * xử lý AI, ghi chú & đánh dấu trong tài liệu, dữ liệu trình xem video, và
 * "Nội dung bài giảng" (Bổ sung B — mục 11.1 của docs/API_CONTRACT.md).
 */
export interface DocumentsService {
  list(filters: DocumentFilters): Promise<Paginated<DocumentSummary>>;
  getById(documentId: ID): Promise<Document>;
  /** Danh sách video để chọn trong hộp thoại thêm điểm ghi nhớ */
  listVideos(): Promise<VideoLibraryEntry[]>;
  getPlayerData(documentId: ID): Promise<VideoPlayerData>;
  getOutline(documentId: ID): Promise<DocumentOutlineItem[]>;
  getViewerSummary(documentId: ID): Promise<DocumentViewerSummary>;
  searchInDocument(documentId: ID, query: string): Promise<DocumentSearchHit[]>;
  listNotes(documentId: ID): Promise<DocumentNote[]>;
  createNote(documentId: ID, payload: CreateDocumentNotePayload): Promise<DocumentNote>;
  updateNote(noteId: ID, payload: UpdateDocumentNotePayload): Promise<DocumentNote>;
  removeNote(noteId: ID): Promise<void>;
  toggleFavorite(documentId: ID): Promise<FavoriteToggleResult>;
  listTags(): Promise<DocumentTag[]>;
  previewYouTube(url: string): Promise<YouTubePreview>;
  previewLink(url: string): Promise<LinkPreview>;
  upload(payload: UploadDocumentPayload, onProgress?: (percent: number) => void): Promise<Document>;
  addLink(payload: LinkDocumentPayload): Promise<Document>;
  remove(documentId: ID): Promise<void>;
  /** Trạng thái xử lý AI, tiến triển theo thời gian (mock) */
  getProcessingState(documentId: ID): Promise<ProcessingState>;
  /* --- Bổ sung B: nội dung bài giảng --- */
  getLectureNotes(documentId: ID): Promise<LectureNoteDocument>;
  /**
   * Lưu nháp. `options.keepalive` được dùng khi rời trang/F5 để yêu cầu trình
   * duyệt cố gửi nốt bản nháp đang chờ (không thay đổi hợp đồng backend).
   */
  saveLectureNotes(
    documentId: ID,
    payload: SaveLectureNotesPayload,
    options?: Pick<RequestOptions, 'keepalive'>,
  ): Promise<LectureNoteDocument>;
  publishLectureNotes(
    documentId: ID,
    payload: PublishLectureNotesPayload,
  ): Promise<{ document: LectureNoteDocument; version: LectureNoteVersion }>;
  listLectureNoteVersions(documentId: ID): Promise<LectureNoteVersion[]>;
  restoreLectureNoteVersion(documentId: ID, versionId: ID): Promise<LectureNoteDocument>;
  /* --- Ghi chú theo thời điểm của video --- */
  createVideoNote(videoId: ID, payload: CreateVideoNotePayload): Promise<VideoTimestampNote>;
  updateVideoNote(noteId: ID, payload: UpdateVideoNotePayload): Promise<VideoTimestampNote>;
  removeVideoNote(noteId: ID): Promise<void>;
  /* --- Mốc 7b.1: Quản lý học liệu chính thống --- */
  toggleVisibility(documentId: ID): Promise<Document>;
  retryProcessing(documentId: ID): Promise<ProcessingState>;
  listWithoutLectureNotes(): Promise<DocumentSummary[]>;
  /** Mốc 7b.1: gán mức chính thống (bắt buộc/tham khảo) + chương */
  setOfficialMetadata(payload: OfficialMetadataPayload): Promise<Document>;
  /** Mốc 7b.1: đăng phiên bản mới (tăng x.y + ghi nhật ký) */
  publishVersion(payload: PublishVersionPayload): Promise<DocumentVersion>;
  /** Mốc 7b.1: lịch sử phiên bản (mới nhất trước) */
  listVersions(documentId: ID): Promise<Array<DocumentVersion & { documentId: ID }>>;
}

function cleanDocumentFilters(filters: DocumentFilters): Record<string, string | number | boolean> {
  const query: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(filters)) {
    if (val === 'all' || val === undefined || val === '') continue;
    if (Array.isArray(val)) {
      if (val.length > 0) query[key] = val.join(',');
      continue;
    }
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      query[key] = val;
    }
  }
  return query;
}

export const httpDocumentsService: DocumentsService = {
  list: (filters) =>
    http.get<Paginated<DocumentSummary>>('/documents', { query: cleanDocumentFilters(filters) }),
  getById: (documentId) => http.get<Document>(`/documents/${documentId}`),
  listVideos: () => http.get<VideoLibraryEntry[]>('/documents/videos'),
  getPlayerData: (documentId) => http.get<VideoPlayerData>(`/documents/${documentId}/player`),
  getOutline: (documentId) => http.get<DocumentOutlineItem[]>(`/documents/${documentId}/outline`),
  getViewerSummary: (documentId) => http.get<DocumentViewerSummary>(`/documents/${documentId}/ai-summary`),
  searchInDocument: (documentId, query) =>
    http.get<DocumentSearchHit[]>(`/documents/${documentId}/search`, { query: { q: query } }),
  listNotes: (documentId) => http.get<DocumentNote[]>(`/documents/${documentId}/notes`),
  createNote: (documentId, payload) => http.post<DocumentNote>(`/documents/${documentId}/notes`, payload),
  updateNote: (noteId, payload) => http.patch<DocumentNote>(`/documents/notes/${noteId}`, payload),
  removeNote: (noteId) => http.delete<void>(`/documents/notes/${noteId}`),
  toggleFavorite: (documentId) => http.post<FavoriteToggleResult>(`/documents/${documentId}/favorite`),
  listTags: () => http.get<DocumentTag[]>('/documents/tags'),
  previewYouTube: (url) => http.post<YouTubePreview>('/documents/preview/youtube', { url }),
  previewLink: (url) => http.post<LinkPreview>('/documents/preview/link', { url }),
  upload: (payload) => {
    const form = new FormData();
    form.append('file', payload.file);
    if (payload.subtitleFile) form.append('subtitle', payload.subtitleFile);
    const { file: _file, subtitleFile: _subtitleFile, ...meta } = payload;
    form.append('meta', JSON.stringify(meta));
    return http.post<Document>('/documents/upload', form);
  },
  addLink: (payload) => http.post<Document>('/documents/link', payload),
  remove: (documentId) => http.delete<void>(`/documents/${documentId}`),
  getProcessingState: (documentId) => http.get<ProcessingState>(`/documents/${documentId}/processing`),
  getLectureNotes: (documentId) => http.get<LectureNoteDocument>(`/documents/${documentId}/lecture-notes`),
  saveLectureNotes: (documentId, payload, options) =>
    http.put<LectureNoteDocument>(`/documents/${documentId}/lecture-notes`, payload, options),
  publishLectureNotes: (documentId, payload) =>
    http.post<{ document: LectureNoteDocument; version: LectureNoteVersion }>(
      `/documents/${documentId}/lecture-notes/publish`,
      payload,
    ),
  listLectureNoteVersions: (documentId) =>
    http.get<LectureNoteVersion[]>(`/documents/${documentId}/lecture-notes/versions`),
  restoreLectureNoteVersion: (documentId, versionId) =>
    http.post<LectureNoteDocument>(`/documents/${documentId}/lecture-notes/versions/${versionId}/restore`),
  createVideoNote: (videoId, payload) => http.post<VideoTimestampNote>(`/documents/${videoId}/video-notes`, payload),
  updateVideoNote: (noteId, payload) => http.patch<VideoTimestampNote>(`/documents/video-notes/${noteId}`, payload),
  removeVideoNote: (noteId) => http.delete<void>(`/documents/video-notes/${noteId}`),
  toggleVisibility: (documentId) => http.post<Document>(`/documents/${documentId}/toggle-visibility`),
  retryProcessing: (documentId) => http.post<ProcessingState>(`/documents/${documentId}/retry-processing`),
  listWithoutLectureNotes: () => http.get<DocumentSummary[]>('/documents/without-lecture-notes'),
  setOfficialMetadata: (payload) => http.post<Document>('/documents/official-metadata', payload),
  publishVersion: (payload) => http.post<DocumentVersion>('/documents/versions', payload),
  listVersions: (documentId) => http.get<Array<DocumentVersion & { documentId: ID }>>('/documents/versions', { query: { documentId } }),
};

export const documentsService: DocumentsService = env.useMock ? mockDocumentsService : httpDocumentsService;

export { mockDocumentsService };
