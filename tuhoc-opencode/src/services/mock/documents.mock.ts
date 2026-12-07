import { db, findDocument, findLectureNotes, findLectureNoteVersions } from './db';
import { MOCK_LATENCY, dayOffset, matchKeyword, mockDelay, paginate, seeded, sortItems } from './mock-utils';
import { findMockCourse } from './data/courses';
import { mockChapterSummaries, mockDocumentChunks, mockDocumentOutlines } from './data/documents';
import { AppError } from '@/lib/errors';
import { createId } from '@/lib/id';
import { appendAuditLog } from '@/lib/audit-log';
import { parseYouTubeUrl, resourceTypeFromUrl, siteNameFromUrl, youTubeThumbnail } from '@/lib/media-url';
import { sanitizeLectureNoteBlocks } from '@/lib/lecture-notes';
import type {
  CreateDocumentNotePayload,
  CreateVideoNotePayload,
  DocumentsService,
  UpdateDocumentNotePayload,
  UpdateVideoNotePayload,
  VideoLibraryEntry,
  VideoPlayerData,
} from '../documents.service';
import type {
  Document,
  DocumentAuthor,
  DocumentVersion,
  OfficialMetadataPayload,
  PublishVersionPayload,
  DocumentFilters,
  DocumentNote,
  DocumentSearchHit,
  DocumentSummary,
  ID,
  LectureNoteDocument,
  LectureNoteVersion,
  LinkDocumentPayload,
  Paginated,
  ProcessingStage,
  ProcessingState,
  UploadDocumentPayload,
  VideoTimestampNote,
} from '@/types';

/**
 * Bản mock của Thư viện học liệu (mốc 2).
 *
 * Tái hiện hành vi backend: lọc/sắp xếp/phân trang, thêm tài liệu bằng file hoặc
 * link, trạng thái xử lý AI tiến triển theo thời gian thực (mock timer), ghi chú
 * trong tài liệu, dữ liệu trình xem video và nội dung bài giảng (Bổ sung B).
 */

/**
 * Thời điểm bắt đầu xử lý của tài liệu vừa thêm trong phiên làm việc.
 * Nhờ vậy "Đang xếp hàng → Trích xuất → Tạo embedding → Sẵn sàng" tiến triển
 * đúng như backend thật khi trình duyệt hỏi lại trạng thái.
 */
const processingStartedAt = new Map<string, number>();

/** Mốc thời gian (ms) của từng giai đoạn xử lý AI */
const PROCESSING_TIMELINE: Array<{ until: number; stage: ProcessingStage; message: string }> = [
  { until: 2_500, stage: 'queued', message: 'Đang xếp hàng chờ xử lý…' },
  { until: 6_000, stage: 'extracting', message: 'Đang trích xuất văn bản…' },
  { until: 9_500, stage: 'embedding', message: 'Đang tạo embedding cho các đoạn văn bản…' },
  { until: Number.POSITIVE_INFINITY, stage: 'ready', message: 'Đã trích xuất văn bản và tạo embedding.' },
];

function processingFor(documentId: string, fallback: ProcessingState): ProcessingState {
  const startedAt = processingStartedAt.get(documentId);
  if (!startedAt) return fallback;
  const elapsed = Date.now() - startedAt;
  const index = PROCESSING_TIMELINE.findIndex((step) => elapsed < step.until);
  const step = PROCESSING_TIMELINE[index === -1 ? PROCESSING_TIMELINE.length - 1 : index]!;
  const progress =
    step.stage === 'ready'
      ? 100
      : Math.min(95, Math.max(4, Math.round((elapsed / Math.max(1, step.until)) * (index + 1) * 30)));
  return { stage: step.stage, progress, updatedAt: new Date().toISOString(), message: step.message };
}

const CURRENT_USER_ID = () => db.currentUserId;

function currentAuthor(): DocumentAuthor {
  const user = db.users.find((item) => item.id === db.currentUserId);
  return {
    id: db.currentUserId,
    fullName: user?.fullName ?? 'Người dùng',
    avatarUrl: user?.avatarUrl,
    role: user?.role ?? 'student',
  };
}

function toSummary(document: Document): DocumentSummary {
  return {
    id: document.id,
    title: document.title,
    resourceType: document.resourceType,
    source: document.source,
    courseId: document.courseId,
    courseName: document.courseName,
    courseShortName: document.courseShortName,
    chapterTitle: document.chapterTitle,
    durationSeconds: document.durationSeconds,
    pageCount: document.pageCount,
    thumbnailUrl: document.thumbnailUrl,
    isOfficial: document.isOfficial,
    officialLevel: document.officialLevel,
    version: document.version,
    difficulty: document.difficulty,
    tags: document.tags,
    processingStage: document.processing.stage,
    authorName: document.author.fullName,
    createdAt: document.createdAt,
    progressPercent: document.userProgressPercent ?? 0,
    lastPosition: document.userLastPosition ?? 0,
    estimatedMinutes: document.estimatedMinutes,
    aiSummaryAvailable: document.aiSummaryAvailable,
    isFavorite: document.isFavorite ?? false,
    /* Mốc 7b.1: trạng thái ẩn/hiện của giảng viên (trước đây bị sót trong summary) */
    isVisibleToStudents: document.isVisibleToStudents ?? true,
  };
}

/** Dựng tài liệu mới từ payload thêm tài liệu (dùng chung cho upload và link) */
function buildDocument(input: {
  title: string;
  description: string;
  resourceType: Document['resourceType'];
  courseId: string;
  chapterId?: string;
  difficulty: Document['difficulty'];
  tagNames: string[];
  allowAiTraining: boolean;
  shareRequested: boolean;
  fileUrl?: string;
  externalUrl?: string;
  youtubeId?: string;
  videoSource?: 'youtube' | 'file';
  durationSeconds?: number;
  pageCount?: number;
  fileSizeBytes?: number;
  subtitleUrl?: string;
  thumbnailUrl?: string;
}): Document {
  const course = findMockCourse(input.courseId) ?? db.courses[0]!;
  const chapter = input.chapterId ? db.chapters.find((item) => item.id === input.chapterId) : undefined;
  const author = currentAuthor();
  const now = new Date().toISOString();

  const tags = input.tagNames.map((name) => {
    const slug = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const existing = db.documentTags.find((tag) => tag.slug === slug);
    if (existing) {
      existing.usageCount += 1;
      return existing;
    }
    const created = { id: createId('tag'), name, slug, usageCount: 1 };
    db.documentTags.push(created);
    return created;
  });

  return {
    id: createId('doc'),
    title: input.title,
    description: input.description,
    source: 'personal',
    resourceType: input.resourceType,
    courseId: course.id,
    courseName: course.name,
    courseShortName: course.shortName,
    chapterId: chapter?.id,
    chapterTitle: chapter?.title,
    chapterIndex: chapter?.index,
    semesterId: course.semesterId,
    semesterName: course.semesterName,
    tags,
    difficulty: input.difficulty,
    version: '1.0',
    isOfficial: false,
    isVisibleToStudents: false,
    author,
    ownerId: author.id,
    createdAt: now,
    updatedAt: now,
    fileUrl: input.fileUrl,
    fileSizeBytes: input.fileSizeBytes,
    pageCount: input.pageCount,
    thumbnailUrl: input.thumbnailUrl,
    externalUrl: input.externalUrl,
    durationSeconds: input.durationSeconds,
    videoSource: input.videoSource,
    youtubeId: input.youtubeId,
    transcriptAvailable: input.videoSource !== undefined,
    subtitleUrl: input.subtitleUrl,
    allowAiTraining: input.allowAiTraining,
    shareRequested: input.shareRequested,
    shareStatus: input.shareRequested ? 'pending' : 'none',
    processing: {
      stage: 'queued',
      progress: 4,
      updatedAt: now,
      message: 'Đang xếp hàng chờ xử lý…',
    },
    aiSummaryAvailable: false,
    flashcardSetCount: 0,
    viewCount: 0,
    averageRating: 0,
    ratingCount: 0,
    estimatedMinutes: input.durationSeconds ? Math.max(1, Math.round(input.durationSeconds / 60)) : 12,
    userProgressPercent: 0,
    userLastPosition: 0,
    isFavorite: false,
  };
}

/** Tiêu đề mẫu cho video YouTube khi backend chưa trả metadata thật */
const YOUTUBE_TITLE_POOL = [
  'Bài giảng: Cấu trúc dữ liệu và giải thuật (phần 1)',
  'Lập trình C cho người mới bắt đầu',
  'SQL cơ bản đến nâng cao trong 60 phút',
  'Lập trình hướng đối tượng với Java',
  'ReactJS thực chiến cho sinh viên CNTT',
  'Mạng máy tính: giao thức TCP/IP',
  'Hệ điều hành: quản lý tiến trình và bộ nhớ',
  'Cơ sở dữ liệu: chuẩn hoá và tối ưu truy vấn',
];

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 1_000_000_007;
  }
  return hash;
}

function youtubeDuration(videoId: string): number {
  return 600 + (hashString(videoId) % 3_600);
}

export const mockDocumentsService: DocumentsService = {
  async list(filters: DocumentFilters): Promise<Paginated<DocumentSummary>> {
    await mockDelay(MOCK_LATENCY.normal);
    let items = [...db.documents];

    if (filters.scope && filters.scope !== 'all') {
      if (filters.scope === 'school') items = items.filter((document) => document.source === 'school');
      else if (filters.scope === 'personal') items = items.filter((document) => document.source === 'personal');
      else items = items.filter((document) => document.source === 'community');
    }

    if (filters.courseId && filters.courseId !== 'all') {
      items = items.filter((document) => document.courseId === filters.courseId);
    }
    if (filters.chapterId && filters.chapterId !== 'all') {
      items = items.filter((document) => document.chapterId === filters.chapterId);
    }
    if (filters.semesterId && filters.semesterId !== 'all') {
      items = items.filter((document) => document.semesterId === filters.semesterId);
    }
    if (filters.resourceType && filters.resourceType !== 'all') {
      items = items.filter((document) => document.resourceType === filters.resourceType);
    }
    if (filters.difficulty && filters.difficulty !== 'all') {
      items = items.filter((document) => document.difficulty === filters.difficulty);
    }
    if (filters.officialLevel && filters.officialLevel !== 'all') {
      items = items.filter((document) => document.officialLevel === filters.officialLevel);
    }
    if (filters.processingStage && filters.processingStage !== 'all') {
      items = items.filter((document) => document.processing.stage === filters.processingStage);
    }
    if (filters.tagIds && filters.tagIds.length > 0) {
      items = items.filter((document) => filters.tagIds!.some((tagId) => document.tags.some((tag) => tag.id === tagId)));
    }
    if (filters.onlyFavorites) {
      items = items.filter((document) => document.isFavorite);
    }
    if (filters.search?.trim()) {
      const keyword = filters.search;
      if (filters.semanticSearch) {
        // Tìm kiếm "ngữ nghĩa" ở mock: khớp cả văn bản đã trích xuất của tài liệu
        const chunkMatch = new Set(
          mockDocumentChunks.filter((chunk) => matchKeyword(chunk.text, keyword)).map((chunk) => chunk.documentId),
        );
        items = items.filter(
          (document) =>
            chunkMatch.has(document.id) ||
            matchKeyword(`${document.title} ${document.description} ${document.courseName}`, keyword),
        );
      } else {
        items = items.filter((document) =>
          matchKeyword(
            `${document.title} ${document.description} ${document.courseName} ${document.author.fullName} ${document.tags
              .map((tag) => tag.name)
              .join(' ')}`,
            keyword,
          ),
        );
      }
    }

    const sortBy = filters.sortBy ?? 'recent';
    const comparators: Record<NonNullable<DocumentFilters['sortBy']>, (a: Document, b: Document) => number> = {
      recent: (a, b) => a.createdAt.localeCompare(b.createdAt),
      title: (a, b) => a.title.localeCompare(b.title, 'vi'),
      popular: (a, b) => a.viewCount - b.viewCount,
      duration: (a, b) => (a.estimatedMinutes ?? 0) - (b.estimatedMinutes ?? 0),
      progress: (a, b) => (a.userProgressPercent ?? 0) - (b.userProgressPercent ?? 0),
      rating: (a, b) => a.averageRating - b.averageRating,
    };
    const sorted = sortItems(items, comparators[sortBy], filters.sortDir ?? 'desc');

    return paginate(sorted.map(toSummary), filters.page ?? 1, filters.pageSize ?? 12);
  },

  async getById(documentId: string): Promise<Document> {
    await mockDelay(MOCK_LATENCY.fast);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');
    document.processing = processingFor(document.id, document.processing);
    return document;
  },

  async listVideos(): Promise<VideoLibraryEntry[]> {
    await mockDelay(MOCK_LATENCY.fast);
    return db.documents
      .filter((document) => document.resourceType === 'youtube' || document.resourceType === 'video')
      .map<VideoLibraryEntry>((document) => ({
        id: document.id,
        title: document.title,
        durationSeconds: document.durationSeconds ?? 0,
        chapterTitle: document.chapterTitle,
        courseId: document.courseId,
        courseShortName: document.courseShortName,
        thumbnailUrl: document.thumbnailUrl,
      }));
  },

  async getPlayerData(documentId: string): Promise<VideoPlayerData> {
    await mockDelay(MOCK_LATENCY.fast);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy video.');
    document.processing = processingFor(document.id, document.processing);

    const progress = db.videoProgress.find(
      (item) => item.videoId === documentId && item.userId === CURRENT_USER_ID(),
    );

    return {
      document,
      chapters: db.videoChapters[documentId] ?? [],
      transcript: db.transcripts[documentId] ?? [],
      insights: db.videoInsights[documentId] ?? [],
      faqs: [],
      notes: db.videoNotes.filter((note) => note.videoId === documentId && note.userId === CURRENT_USER_ID()),
      bookmarks: (progress?.bookmarks ?? []).slice().sort((a, b) => a.timeSeconds - b.timeSeconds),
      progress: progress ?? null,
    };
  },

  async getOutline(documentId: string) {
    await mockDelay(MOCK_LATENCY.instant);
    return mockDocumentOutlines[documentId] ?? [];
  },

  async getViewerSummary(documentId: string) {
    await mockDelay(MOCK_LATENCY.fast);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');

    const chapterSummaries = mockChapterSummaries[documentId] ?? [];
    const pageSummaries = (mockChapterSummaries[`${documentId}__pages`] ?? []).map((item) => ({
      pageNumber: Number(item.chapterId.replace(/\D/g, '')) || 1,
      summary: item.summary,
      keyPoints: item.keyPoints,
    }));

    return {
      documentId,
      chapterSummaries,
      pageSummaries,
      generatedBy: chapterSummaries.length > 0 ? ('shared' as const) : ('mine' as const),
      generatedAt: document.updatedAt,
    };
  },

  async searchInDocument(documentId: string, query: string): Promise<DocumentSearchHit[]> {
    await mockDelay(MOCK_LATENCY.fast);
    const keyword = query.trim();
    if (!keyword) return [];

    const hits: DocumentSearchHit[] = [];
    const outline = mockDocumentOutlines[documentId] ?? [];
    const walk = (items: typeof outline) => {
      items.forEach((item) => {
        if (matchKeyword(item.title, keyword)) {
          hits.push({
            id: `hit_outline_${item.id}`,
            documentId,
            pageNumber: item.pageNumber,
            snippet: item.title,
            fromOutline: true,
            score: 0.95,
          });
        }
        if (item.children) walk(item.children);
      });
    };
    walk(outline);

    mockDocumentChunks
      .filter((chunk) => chunk.documentId === documentId && matchKeyword(chunk.text, keyword))
      .forEach((chunk, index) => {
        hits.push({
          id: `hit_chunk_${chunk.id}`,
          documentId,
          pageNumber: chunk.pageNumber,
          snippet: chunk.text,
          fromOutline: false,
          score: 0.8 - index * 0.02,
        });
      });

    return hits.sort((a, b) => b.score - a.score || a.pageNumber - b.pageNumber).slice(0, 20);
  },

  async listNotes(documentId: string): Promise<DocumentNote[]> {
    await mockDelay(MOCK_LATENCY.fast);
    return db.documentNotes
      .filter((note) => note.documentId === documentId && note.userId === CURRENT_USER_ID())
      .sort((a, b) => a.pageNumber - b.pageNumber);
  },

  async createNote(documentId: string, payload: CreateDocumentNotePayload): Promise<DocumentNote> {
    await mockDelay(MOCK_LATENCY.fast);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');
    if (!payload.content.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Nội dung ghi chú không được để trống.', 422);
    }
    const now = new Date().toISOString();
    const note: DocumentNote = {
      id: createId('dn'),
      documentId,
      userId: CURRENT_USER_ID(),
      pageNumber: payload.pageNumber,
      anchorText: payload.anchorText,
      highlightedText: payload.highlightedText,
      content: payload.content.trim(),
      color: payload.color,
      createdAt: now,
      updatedAt: now,
    };
    db.documentNotes.push(note);
    return note;
  },

  async updateNote(noteId: string, payload: UpdateDocumentNotePayload): Promise<DocumentNote> {
    await mockDelay(MOCK_LATENCY.instant);
    const note = db.documentNotes.find((item) => item.id === noteId);
    if (!note) throw AppError.notFound('Không tìm thấy ghi chú.');
    if (payload.content !== undefined) note.content = payload.content.trim();
    if (payload.color !== undefined) note.color = payload.color;
    note.updatedAt = new Date().toISOString();
    return note;
  },

  async removeNote(noteId: string): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    const index = db.documentNotes.findIndex((item) => item.id === noteId);
    if (index === -1) throw AppError.notFound('Không tìm thấy ghi chú.');
    db.documentNotes.splice(index, 1);
  },

  async toggleFavorite(documentId: string) {
    await mockDelay(MOCK_LATENCY.instant);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');
    document.isFavorite = !document.isFavorite;
    return { documentId, isFavorite: document.isFavorite };
  },

  async listTags() {
    await mockDelay(MOCK_LATENCY.instant);
    return [...db.documentTags].sort((a, b) => b.usageCount - a.usageCount);
  },

  async previewYouTube(url: string) {
    await mockDelay(MOCK_LATENCY.slow);
    const parsed = parseYouTubeUrl(url);
    if (!parsed) {
      throw new AppError('VALIDATION_ERROR', 'Link YouTube không hợp lệ. Vui lòng kiểm tra lại.', 422);
    }

    const key = parsed.videoId || parsed.playlistId || 'sample';
    const seed = seeded(hashString(key));
    const title = YOUTUBE_TITLE_POOL[hashString(key) % YOUTUBE_TITLE_POOL.length]!;
    const base = {
      title,
      channelTitle: seed.pick([
        'Khoa Công nghệ và Kỹ thuật - ĐH Thái Bình',
        'Học CNTT cùng giảng viên ALH',
        'FreeCodeCamp Tiếng Việt',
        'Lập trình không khó',
      ]),
      thumbnailUrl: youTubeThumbnail(parsed.videoId || 'dQw4w9WgXcQ'),
      durationSeconds: youtubeDuration(key),
      publishedAt: dayOffset(-seed.int(20, 400)).toISOString(),
      description:
        'Video được chia sẻ vào thư viện cá nhân. Hệ thống sẽ trích xuất phụ đề (nếu có) để phục vụ hỏi đáp và tạo flashcard.',
    };

    if (parsed.playlistId) {
      const items = Array.from({ length: 5 }, (_, index) => {
        const itemSeed = seeded(hashString(`${parsed.playlistId}-${index}`));
        const suffix = `${parsed.playlistId}${index}`.padEnd(11, 'x').slice(0, 11);
        return {
          videoId: suffix,
          title: `${index + 1}. ${YOUTUBE_TITLE_POOL[itemSeed.int(0, YOUTUBE_TITLE_POOL.length - 1)]!}`,
          thumbnailUrl: youTubeThumbnail(suffix),
          durationSeconds: youtubeDuration(suffix),
        };
      });
      return {
        videoId: parsed.videoId || items[0]!.videoId,
        ...base,
        isPlaylist: true,
        playlistId: parsed.playlistId,
        playlistTitle: 'Danh sách phát đã chia sẻ',
        items,
      };
    }

    return { videoId: parsed.videoId || '', ...base, isPlaylist: false };
  },

  async previewLink(url: string) {
    await mockDelay(MOCK_LATENCY.slow);
    const trimmed = url.trim();
    if (!/^https?:\/\//.test(trimmed)) {
      throw new AppError('VALIDATION_ERROR', 'Link bài viết phải bắt đầu bằng http:// hoặc https://.', 422);
    }
    const parsed = new URL(trimmed);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1] ?? parsed.hostname;
    const title = decodeURIComponent(last)
      .replace(/\.(html?|php|aspx?)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());

    return {
      url: trimmed,
      title: title || siteNameFromUrl(trimmed),
      siteName: siteNameFromUrl(trimmed),
      description:
        'Nội dung sẽ được trích xuất văn bản để phục vụ tìm kiếm và hỏi đáp AI. Bạn có thể bật/tắt "Cho phép AI học tài liệu này".',
      thumbnailUrl: `https://picsum.photos/seed/${encodeURIComponent(parsed.hostname)}/640/360`,
      estimatedReadingMinutes: 6 + (segments.length % 9),
    };
  },

  async upload(payload: UploadDocumentPayload): Promise<Document> {
    await mockDelay(MOCK_LATENCY.slow);
    const name = payload.file.name;
    const extension = `.${name.split('.').pop()?.toLowerCase() ?? ''}`;
    const resourceType = resourceTypeFromUrl(`https://x/${name}`);
    const document = buildDocument({
      title: payload.title || name.replace(/\.[^.]+$/, ''),
      description: payload.description ?? '',
      resourceType: resourceType === 'youtube' || resourceType === 'article' || resourceType === 'link' ? 'pdf' : resourceType,
      courseId: payload.courseId,
      chapterId: payload.chapterId,
      difficulty: payload.difficulty,
      tagNames: payload.tagNames,
      allowAiTraining: payload.allowAiTraining,
      shareRequested: payload.shareRequested,
      fileUrl: `/sample/${encodeURIComponent(name)}`,
      fileSizeBytes: payload.file.size,
      pageCount: extension === '.pdf' || extension === '.pptx' ? 24 : undefined,
      videoSource: extension === '.mp4' || extension === '.webm' ? 'file' : undefined,
      subtitleUrl: payload.subtitleFile ? `/sample/${encodeURIComponent(payload.subtitleFile.name)}` : undefined,
    });

    db.documents.unshift(document);
    processingStartedAt.set(document.id, Date.now());
    return { ...document, processing: processingFor(document.id, document.processing) };
  },

  async addLink(payload: LinkDocumentPayload): Promise<Document> {
    await mockDelay(MOCK_LATENCY.slow);
    const parsed = payload.resourceType === 'youtube' ? parseYouTubeUrl(payload.url) : null;
    if (payload.resourceType === 'youtube' && !parsed) {
      throw new AppError('VALIDATION_ERROR', 'Link YouTube không hợp lệ.', 422);
    }

    const document = buildDocument({
      title: payload.title,
      description: payload.description ?? '',
      resourceType: payload.resourceType,
      courseId: payload.courseId,
      chapterId: payload.chapterId,
      difficulty: payload.difficulty,
      tagNames: payload.tagNames,
      allowAiTraining: payload.allowAiTraining,
      shareRequested: payload.shareRequested,
      externalUrl: payload.url,
      youtubeId: parsed?.videoId,
      videoSource: parsed ? 'youtube' : undefined,
      durationSeconds: payload.durationSeconds ?? (parsed ? youtubeDuration(parsed.videoId || parsed.playlistId || 'sample') : undefined),
      thumbnailUrl: payload.thumbnailUrl ?? (parsed ? youTubeThumbnail(parsed.videoId || 'dQw4w9WgXcQ') : undefined),
    });

    db.documents.unshift(document);
    processingStartedAt.set(document.id, Date.now());
    return { ...document, processing: processingFor(document.id, document.processing) };
  },

  async remove(documentId: string): Promise<void> {
    await mockDelay(MOCK_LATENCY.fast);
    const index = db.documents.findIndex((document) => document.id === documentId);
    if (index === -1) throw AppError.notFound('Không tìm thấy tài liệu.');
    const [removed] = db.documents.splice(index, 1);
    if (removed && removed.source === 'personal') {
      db.documentNotes = db.documentNotes.filter((note) => note.documentId !== documentId);
    }
    processingStartedAt.delete(documentId);
  },

  async getProcessingState(documentId: string): Promise<ProcessingState> {
    await mockDelay(MOCK_LATENCY.instant);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');
    document.processing = processingFor(document.id, document.processing);
    if (document.processing.stage === 'ready' && !document.aiSummaryAvailable) {
      // Xử lý xong thì bật cờ có tóm tắt AI dùng chung
      document.aiSummaryAvailable = true;
      document.updatedAt = new Date().toISOString();
    }
    return document.processing;
  },

  /* ------------------------- Bổ sung B: nội dung bài giảng ------------------------- */

  async getLectureNotes(documentId: string): Promise<LectureNoteDocument> {
    await mockDelay(MOCK_LATENCY.fast);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');
    const notes = findLectureNotes(documentId);
    return (
      notes ?? {
        documentId,
        version: 0,
        status: 'draft',
        blocks: [],
        updatedAt: document.updatedAt,
        updatedBy: { id: 'system', fullName: 'Hệ thống', role: 'admin' },
        pendingChanges: 0,
      }
    );
  },

  async saveLectureNotes(documentId: string, payload): Promise<LectureNoteDocument> {
    await mockDelay(MOCK_LATENCY.fast);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');

    const blocks = sanitizeLectureNoteBlocks(payload.blocks);
    const author = currentAuthor();
    const now = new Date().toISOString();
    let notes = findLectureNotes(documentId);

    if (!notes) {
      notes = {
        documentId,
        version: 0,
        status: 'draft',
        blocks,
        updatedAt: now,
        updatedBy: author,
        pendingChanges: 1,
      };
      db.lectureNotes.push(notes);
      return notes;
    }

    notes.blocks = blocks;
    notes.updatedAt = now;
    notes.updatedBy = author;
    notes.pendingChanges += 1;
    notes.draft = { blocks, savedAt: now, savedBy: author };
    return notes;
  },

  async publishLectureNotes(documentId: string, payload) {
    await mockDelay(MOCK_LATENCY.slow);
    const document = findDocument(documentId);
    if (!document) throw AppError.notFound('Không tìm thấy tài liệu.');

    let notes = findLectureNotes(documentId);
    const author = currentAuthor();
    const now = new Date().toISOString();
    const blocks = sanitizeLectureNoteBlocks(payload.blocks ?? notes?.blocks ?? []);

    if (!notes) {
      notes = {
        documentId,
        version: 1,
        status: 'published',
        blocks,
        updatedAt: now,
        updatedBy: author,
        pendingChanges: 0,
      };
      db.lectureNotes.push(notes);
    } else {
      notes.blocks = blocks;
      notes.version += 1;
      notes.status = 'published';
      notes.updatedAt = now;
      notes.updatedBy = author;
      notes.pendingChanges = 0;
      delete notes.draft;
    }

    db.lectureNoteVersions
      .filter((version) => version.documentId === documentId)
      .forEach((version) => {
        version.isCurrent = false;
      });

    const version: LectureNoteVersion = {
      id: createId('lnv'),
      documentId,
      version: notes.version,
      blocks,
      note: payload.note?.trim() || 'Xuất bản nội dung bài giảng.',
      createdAt: now,
      createdBy: author,
      isCurrent: true,
    };
    db.lectureNoteVersions.push(version);

    return { document: notes, version };
  },

  async listLectureNoteVersions(documentId: string): Promise<LectureNoteVersion[]> {
    await mockDelay(MOCK_LATENCY.fast);
    return findLectureNoteVersions(documentId);
  },

  async restoreLectureNoteVersion(documentId: string, versionId: string): Promise<LectureNoteDocument> {
    await mockDelay(MOCK_LATENCY.fast);
    const version = db.lectureNoteVersions.find((item) => item.id === versionId && item.documentId === documentId);
    if (!version) throw AppError.notFound('Không tìm thấy phiên bản cần khôi phục.');

    const author = currentAuthor();
    const now = new Date().toISOString();
    let notes = findLectureNotes(documentId);

    if (!notes) {
      notes = {
        documentId,
        version: version.version,
        status: 'published',
        blocks: version.blocks,
        updatedAt: now,
        updatedBy: author,
        pendingChanges: 0,
      };
      db.lectureNotes.push(notes);
      return notes;
    }

    notes.blocks = version.blocks;
    notes.status = 'published';
    notes.updatedAt = now;
    notes.updatedBy = author;
    notes.pendingChanges = 0;
    delete notes.draft;
    return notes;
  },

  /* ------------------- Ghi chú theo thời điểm của video ------------------- */
  async createVideoNote(videoId, payload): Promise<VideoTimestampNote> {
    await mockDelay(MOCK_LATENCY.instant);
    const document = findDocument(videoId);
    if (!document) throw AppError.notFound('Không tìm thấy video.');
    if (!payload.content.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Nội dung ghi chú không được để trống.', 422);
    }

    const duration = document.durationSeconds ?? 0;
    const timeSeconds = Math.max(0, duration > 0 ? Math.min(Math.round(payload.timeSeconds), duration) : Math.round(payload.timeSeconds));
    const now = new Date().toISOString();
    const note: VideoTimestampNote = {
      id: createId('vn'),
      videoId,
      userId: db.currentUserId,
      timeSeconds,
      content: payload.content.trim(),
      createdAt: now,
      updatedAt: now,
    };
    db.videoNotes.push(note);
    return note;
  },

  async updateVideoNote(noteId, payload): Promise<VideoTimestampNote> {
    await mockDelay(MOCK_LATENCY.instant);
    const note = db.videoNotes.find((item) => item.id === noteId && item.userId === db.currentUserId);
    if (!note) throw AppError.notFound('Không tìm thấy ghi chú.');
    if (payload.content !== undefined) {
      if (!payload.content.trim()) {
        throw new AppError('VALIDATION_ERROR', 'Nội dung ghi chú không được để trống.', 422);
      }
      note.content = payload.content.trim();
    }
    if (payload.timeSeconds !== undefined) note.timeSeconds = Math.max(0, Math.round(payload.timeSeconds));
    note.updatedAt = new Date().toISOString();
    return note;
  },

  async removeVideoNote(noteId): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    const index = db.videoNotes.findIndex((item) => item.id === noteId && item.userId === db.currentUserId);
    if (index === -1) throw AppError.notFound('Không tìm thấy ghi chú.');
    db.videoNotes.splice(index, 1);
  },

  async toggleVisibility(documentId: ID): Promise<Document> {
    await mockDelay(MOCK_LATENCY.instant);
    const doc = findDocument(documentId);
    if (!doc) throw AppError.notFound('Không tìm thấy tài liệu.');
    doc.isVisibleToStudents = !doc.isVisibleToStudents;
    doc.updatedAt = new Date().toISOString();
    return doc;
  },

  async retryProcessing(documentId: ID): Promise<ProcessingState> {
    await mockDelay(MOCK_LATENCY.normal);
    processingStartedAt.set(documentId, Date.now());
    return {
      stage: 'extracting',
      progress: 15,
      updatedAt: new Date().toISOString(),
      message: 'Đang thử lại trích xuất văn bản…',
    };
  },

  async listWithoutLectureNotes(): Promise<DocumentSummary[]> {
    await mockDelay(MOCK_LATENCY.instant);
    return db.documents
      .filter((doc) => !findLectureNotes(doc.id))
      .map(toSummary);
  },
  /* ============================ MỘC 7b.1: QUẢN TRỊ HỌC LIỆU CHÍNH THỐNG ============================ */

  /** Gán mức chính thống (bắt buộc/tham khảo/tuỳ chọn) và chương cho một tài liệu */
  async setOfficialMetadata(payload: OfficialMetadataPayload): Promise<Document> {
    await mockDelay(MOCK_LATENCY.instant);
    const doc = findDocument(payload.documentId);
    if (!doc) throw AppError.notFound('Không tìm thấy tài liệu.');
    if (payload.officialLevel) {
      doc.officialLevel = payload.officialLevel;
      /* Tài liệu do giảng viên gán mức chính thống ⇒ hiển thị huy hiệu "Chính thống" */
      if (doc.source !== 'school' && payload.officialLevel !== 'optional') {
        doc.isOfficial = true;
      }
    }
    if (payload.isOfficial !== undefined) {
      doc.isOfficial = payload.isOfficial;
      if (payload.isOfficial) {
        doc.source = 'school';
        doc.officialLevel = doc.officialLevel ?? 'reference';
      }
    }
    if (payload.chapterId !== undefined) {
      if (payload.chapterId === null) {
        doc.chapterId = undefined;
        doc.chapterTitle = undefined;
        doc.chapterIndex = undefined;
      } else {
        const chapter = db.chapters.find((item) => item.id === payload.chapterId);
        if (!chapter) throw AppError.notFound('Không tìm thấy chương để gán.');
        if (chapter.courseId !== doc.courseId) {
          throw AppError.validation('Chương không thuộc môn của tài liệu này.');
        }
        doc.chapterId = chapter.id;
        doc.chapterTitle = chapter.title;
        doc.chapterIndex = chapter.index;
      }
    }
    doc.updatedAt = new Date().toISOString();
    return doc;
  },

  /** Đăng bản mới: tăng phiên bản x.y và ghi nhật ký vào db.documentVersions */
  async publishVersion(payload: PublishVersionPayload): Promise<DocumentVersion> {
    await mockDelay(MOCK_LATENCY.instant);
    if (!payload.note || payload.note.trim().length < 3) {
      throw AppError.validation('Vui lòng mô tả ngắn nội dung thay đổi của bản mới.');
    }
    const doc = findDocument(payload.documentId);
    if (!doc) throw AppError.notFound('Không tìm thấy tài liệu.');
    /* Phiên bản dạng "x.y": tăng y; chưa có bản ghi nào thì coi như đang ở 1.0 */
    const previous = doc.version ?? '1.0';
    const [majorText, minorText] = previous.split('.');
    const major = Number(majorText) || 1;
    const minor = Number(minorText) || 0;
    const newVersion = major + '.' + (minor + 1);
    doc.version = newVersion;
    doc.updatedAt = new Date().toISOString();
    const record: DocumentVersion = {
      id: createId('docver'),
      version: newVersion,
      note: payload.note.trim(),
      createdAt: doc.updatedAt,
      createdBy: {
        id: doc.author.id,
        fullName: 'Giảng viên phụ trách',
        role: 'teacher',
      },
      fileSizeBytes: doc.fileSizeBytes ?? 0,
      pageCount: doc.pageCount,
      isCurrent: true,
    };
    db.documentVersions
      .filter((item) => item.documentId === doc.id)
      .forEach((item) => {
        item.isCurrent = false;
      });
    db.documentVersions.push({ ...record, documentId: doc.id });
    const actor = db.users.find((user) => user.id === db.currentUserId);
    appendAuditLog(
      { id: actor?.id ?? doc.author.id, name: actor?.fullName ?? 'Giảng viên phụ trách', role: actor?.role ?? 'teacher' },
      'publish-document-version',
      { type: 'document', id: doc.id, label: doc.title },
      `Đăng phiên bản ${newVersion} cho học liệu "${doc.title}". Ghi chú: ${payload.note.trim()}`,
      { metadata: { previousVersion: previous, newVersion } },
    );
    return record;
  },

  /** Lịch sử phiên bản của một tài liệu (mới nhất trước) */
  async listVersions(documentId: ID): Promise<Array<DocumentVersion & { documentId: ID }>> {
    await mockDelay(MOCK_LATENCY.instant);
    if (!findDocument(documentId)) throw AppError.notFound('Không tìm thấy tài liệu.');
    return db.documentVersions
      .filter((item) => item.documentId === documentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
};

/** Xuất tiện ích thuần để viết unit test */

export const documentsInternals = { toSummary, processingFor, buildDocument };

