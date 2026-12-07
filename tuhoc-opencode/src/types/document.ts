import type {
  DateString,
  DifficultyLevel,
  ID,
  ISODateString,
  ProcessingState,
  ResourceType,
  SortDirection,
} from './common';

/** Nguồn tài liệu: nhà trường (chính thống) hay do người học tự thêm */
export type DocumentSource = 'school' | 'personal' | 'community';

/** Mức độ chính thống do giảng viên gán */
export type OfficialLevel = 'required' | 'reference' | 'optional';

/** Mốc 7b.1: payload gán metadata chính thống (mức bắt buộc/tham khảo + chương) */
export interface OfficialMetadataPayload {
  documentId: ID;
  officialLevel?: OfficialLevel;
  chapterId?: ID | null;
  isOfficial?: boolean;
}

/** Mốc 7b.1: payload đăng phiên bản mới của học liệu chính thống */
export interface PublishVersionPayload {
  documentId: ID;
  note: string;
}

export interface DocumentAuthor {
  id: ID;
  fullName: string;
  avatarUrl?: string;
  role: 'student' | 'teacher' | 'admin';
}

export interface DocumentVersion {
  id: ID;
  version: string;
  note: string;
  createdAt: ISODateString;
  createdBy: DocumentAuthor;
  fileSizeBytes: number;
  pageCount?: number;
  isCurrent: boolean;
}

export interface DocumentTag {
  id: ID;
  name: string;
  slug: string;
  usageCount: number;
}

/**
 * Tài liệu học tập (PDF, slide, DOCX, video, YouTube, bài viết web).
 * Đây là thực thể trung tâm của Thư viện học liệu.
 */
export interface Document {
  id: ID;
  title: string;
  description: string;
  source: DocumentSource;
  resourceType: ResourceType;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  chapterId?: ID;
  chapterTitle?: string;
  chapterIndex?: number;
  semesterId: ID;
  semesterName: string;
  tags: DocumentTag[];
  difficulty: DifficultyLevel;
  officialLevel?: OfficialLevel;
  /** Phiên bản tài liệu chính thống do giảng viên đặt (hiển thị cạnh huy hiệu "Chính thống") */
  version?: string;
  /**
   * Chỉ số đánh dấu tài liệu chính thống (do giảng viên đăng).
   * Dùng để xử lý badge "Chính thống".
   */
  isOfficial: boolean;
  isVisibleToStudents: boolean;
  author: DocumentAuthor;
  ownerId: ID;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  /* --- nội dung --- */
  fileUrl?: string;
  fileSizeBytes?: number;
  pageCount?: number;
  thumbnailUrl?: string;
  externalUrl?: string;
  /** Dành cho video YouTube / file video */
  durationSeconds?: number;
  videoSource?: 'youtube' | 'file';
  youtubeId?: string;
  transcriptAvailable?: boolean;
  subtitleUrl?: string;
  /* --- AI --- */
  allowAiTraining: boolean;
  shareRequested: boolean;
  shareStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  processing: ProcessingState;
  aiSummaryAvailable: boolean;
  /** Backend xác nhận tài liệu đã có bài giảng (kể cả nháp với GV) */
  hasLectureNotes?: boolean;
  flashcardSetCount: number;
  /* --- số liệu học tập --- */
  viewCount: number;
  averageRating: number;
  ratingCount: number;
  estimatedMinutes: number;
  /** % vùng đã xem/đọc của người dùng hiện tại (0-100) */
  userProgressPercent?: number;
  /** Vị trí xem dở (giây với video, số trang với PDF) */
  userLastPosition?: number;
  userLastStudiedAt?: ISODateString;
  isFavorite?: boolean;
}

/** Tài liệu rút gọn cho danh sách/thẻ */
export interface DocumentSummary {
  id: ID;
  title: string;
  resourceType: ResourceType;
  source: DocumentSource;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  chapterTitle?: string;
  durationSeconds?: number;
  pageCount?: number;
  thumbnailUrl?: string;
  isOfficial: boolean;
  officialLevel?: OfficialLevel;
  version?: string;
  difficulty: DifficultyLevel;
  tags: DocumentTag[];
  processingStage: ProcessingState['stage'];
  authorName: string;
  createdAt: ISODateString;
  progressPercent: number;
  lastPosition: number;
  estimatedMinutes: number;
  aiSummaryAvailable: boolean;
  /** Người dùng đã ghim tài liệu vào danh sách ưu tiên */
  isFavorite: boolean;
  /** Giảng viên: tài liệu có hiển thị cho sinh viên không (mặc định true) */
  isVisibleToStudents?: boolean;
  /** Cờ đánh dấu tài liệu mẫu demo */
  isSample?: boolean;
  /** Lĩnh vực thuộc lộ trình chuẩn (nếu có) */
  curriculumTrack?: string;
  /** Tuần học thuộc lộ trình (nếu có) */
  curriculumWeekNo?: number;
}

export interface DocumentFilters {
  scope?: 'school' | 'personal' | 'all' | 'community';
  courseId?: ID | 'all';
  chapterId?: ID | 'all';
  semesterId?: ID | 'all';
  resourceType?: ResourceType | 'all';
  difficulty?: DifficultyLevel | 'all';
  tagIds?: ID[];
  officialLevel?: OfficialLevel | 'all';
  processingStage?: Document['processing']['stage'] | 'all';
  search?: string;
  semanticSearch?: boolean;
  sortBy?: 'recent' | 'title' | 'popular' | 'duration' | 'progress' | 'rating';
  sortDir?: SortDirection;
  onlyFavorites?: boolean;
  page?: number;
  pageSize?: number;
}

/** Payload khi thêm tài liệu bằng file */
export interface UploadDocumentPayload {
  file: File;
  title: string;
  description?: string;
  courseId: ID;
  chapterId?: ID;
  tagNames: string[];
  difficulty: DifficultyLevel;
  allowAiTraining: boolean;
  shareRequested: boolean;
  /** Phụ đề cho video file (.srt / .vtt) */
  subtitleFile?: File | null;
}

/** Payload khi thêm tài liệu bằng link (YouTube / web) */
export interface LinkDocumentPayload {
  url: string;
  title: string;
  description?: string;
  courseId: ID;
  chapterId?: ID;
  tagNames: string[];
  difficulty: DifficultyLevel;
  resourceType: 'youtube' | 'article' | 'link';
  allowAiTraining: boolean;
  shareRequested: boolean;
  durationSeconds?: number;
  thumbnailUrl?: string;
}

/** Kết quả xem trước link YouTube trước khi lưu */
export interface YouTubePreview {
  videoId?: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds?: number | null;
  duration_unverified?: boolean;
  publishedAt: string;
  description: string;
  isPlaylist: boolean;
  playlistId?: string;
  playlistTitle?: string;
  items?: YouTubePreviewItem[];
}

export interface YouTubePreviewItem {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  durationSeconds?: number | null;
}

export interface LinkPreview {
  url: string;
  title: string;
  siteName: string;
  description: string;
  thumbnailUrl?: string;
  estimatedReadingMinutes: number;
}

/** Mục lục tài liệu (PDF/slide) */
export interface DocumentOutlineItem {
  id: ID;
  title: string;
  pageNumber: number;
  level: number;
  children?: DocumentOutlineItem[];
}

/** Đoạn văn bản trích xuất từ tài liệu, phục vụ trích dẫn & tìm kiếm ngữ nghĩa */
export interface DocumentChunk {
  id: ID;
  documentId: ID;
  pageNumber: number;
  text: string;
  tokens: number;
}

/** Yêu cầu chỉnh sửa tài liệu chính thống (giảng viên) */
export interface DocumentUpsertPayload {
  title: string;
  description: string;
  courseId: ID;
  chapterId?: ID;
  officialLevel: OfficialLevel;
  isVisibleToStudents: boolean;
  difficulty: DifficultyLevel;
  tagNames: string[];
  versionNote?: string;
}

export interface DocumentShareRequest {
  id: ID;
  documentId: ID;
  documentTitle: string;
  requestedBy: DocumentAuthor;
  courseName: string;
  note: string;
  createdAt: ISODateString;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: DocumentAuthor;
  reviewedAt?: ISODateString;
  reviewNote?: string;
}

export interface DocumentReadingStat {
  documentId: ID;
  totalMinutes: number;
  coveragePercent: number;
  lastPage: number;
  updatedAt: ISODateString;
}

export interface FavoriteToggleResult {
  documentId: ID;
  isFavorite: boolean;
}

export interface DocumentViewerSummary {
  documentId: ID;
  /** Tóm tắt đã sinh sẵn theo chương (không gọi AI) */
  chapterSummaries: ChapterAiContent[];
  /** Tóm tắt theo trang (nếu có) */
  pageSummaries: PageAiContent[];
  generatedBy: 'shared' | 'mine';
  generatedAt: ISODateString;
}

export interface ChapterAiContent {
  chapterId: ID;
  chapterTitle: string;
  summary: string;
  keyPoints: string[];
  estimatedReadMinutes: number;
}

export interface PageAiContent {
  pageNumber: number;
  summary: string;
  keyPoints: string[];
}

export interface DocumentSearchIndexEntry {
  documentId: ID;
  title: string;
  snippet: string;
  courseName: string;
  pageNumber?: number;
  timecode?: number;
  score: number;
  matchType: 'keyword' | 'semantic' | 'title';
}

export interface DocumentNote {
  id: ID;
  documentId: ID;
  userId: ID;
  pageNumber: number;
  anchorText?: string;
  highlightedText?: string;
  content: string;
  color: 'yellow' | 'green' | 'blue' | 'pink';
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface StudyGoalInput {
  courseId: ID;
  targetCompletionDate: DateString;
  weeklyMinutes: number;
}
