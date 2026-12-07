/**
 * Bổ sung khoá i18n cho Mốc 2 (phần thư viện + trạng thái phiên học).
 * Chạy: node scripts/add-m2-i18n-library.mjs
 * Script này idempotent: chạy lại nhiều lần vẫn cho kết quả như nhau.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const viPath = resolve(here, '../src/messages/vi.json');
const enPath = resolve(here, '../src/messages/en.json');

/** Gộp sâu: giữ nguyên khoá cũ, chỉ thêm khoá mới */
function merge(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      target[key] = merge(target[key] && typeof target[key] === 'object' ? target[key] : {}, value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

const libraryVi = {
  title: 'Thư viện học liệu',
  subtitle: 'Tài liệu nhà trường và tài liệu cá nhân, tất cả đều được xử lý để AI hiểu nội dung.',
  addDocument: 'Thêm tài liệu',
  official: 'Chính thống',
  schoolNote: 'Tài liệu nhà trường do giảng viên đăng, sinh viên chỉ đọc.',
  searchPlaceholder: 'Tìm theo tên, mô tả hoặc tag...',
  resultCount: '{count} tài liệu',
  pageOf: 'Trang {page}/{total}',
  pages: '{count} trang',
  view: { grid: 'Dạng lưới', list: 'Dạng danh sách' },
  tabs: {
    school: 'Tài liệu nhà trường',
    personal: 'Tài liệu của tôi',
    community: 'Cộng đồng',
  },
  types: {
    pdf: 'PDF',
    slide: 'Slide',
    docx: 'Word',
    pptx: 'PowerPoint',
    video: 'Video',
    youtube: 'YouTube',
    article: 'Bài viết',
    link: 'Liên kết',
  },
  difficulty: { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó' },
  level: { required: 'Bắt buộc', reference: 'Tham khảo', optional: 'Tuỳ chọn' },
  filters: {
    sort: 'Sắp xếp',
    course: 'Môn học',
    semester: 'Học kỳ',
    type: 'Loại học liệu',
    difficulty: 'Độ khó',
    tags: 'Tag',
    level: 'Mức tài liệu',
    favorites: 'Đã ghim',
    semantic: 'Tìm theo ngữ nghĩa',
    semanticHint: 'Tìm theo ý nghĩa câu hỏi, hữu ích khi bạn không nhớ đúng từ khoá.',
    allCourses: 'Tất cả môn',
    allSemesters: 'Tất cả học kỳ',
    allTypes: 'Tất cả loại',
    allDifficulties: 'Mọi độ khó',
    allLevels: 'Mọi mức',
    reset: 'Xoá lọc',
    noTags: 'Chưa có tag nào',
    clearCount: 'Xoá {count} lọc',
  },
  sort: {
    recent: 'Mới nhất',
    title: 'Tên A→Z',
    popular: 'Xem nhiều',
    duration: 'Thời lượng',
    progress: 'Tiến độ',
    rating: 'Đánh giá',
  },
  progress: {
    percent: 'Đã học {percent}%',
    completed: 'Đã hoàn thành',
    notStarted: 'Chưa bắt đầu',
  },
  processing: {
    queued: 'Đang xếp hàng',
    extracting: 'Đang trích xuất văn bản',
    embedding: 'Đang tạo embedding',
    ready: 'Sẵn sàng',
    failed: 'Xử lý lỗi',
    hint: 'Tài liệu đang được xử lý, chức năng hỏi AI sẽ khả dụng sau khi xong.',
  },
  actions: {
    open: 'Mở tài liệu',
    favorite: 'Ghim tài liệu',
    unfavorite: 'Bỏ ghim',
    menu: 'Thêm hành động',
    delete: 'Xoá tài liệu',
  },
  empty: {
    schoolTitle: 'Chưa có tài liệu phù hợp',
    schoolDescription: 'Thử xoá bớt bộ lọc hoặc chọn môn học khác.',
    personalTitle: 'Bạn chưa có tài liệu riêng',
    personalDescription: 'Tải tài liệu lên hoặc thêm link YouTube để bắt đầu học theo cách của bạn.',
  },
  deleteDialog: {
    title: 'Xoá tài liệu?',
    description: 'Tài liệu “{title}” sẽ bị xoá khỏi thư viện của bạn.',
    confirm: 'Xoá',
    cancel: 'Huỷ',
  },
  pagination: { previous: 'Trước', next: 'Sau' },
  toasts: {
    favorited: 'Đã ghim tài liệu',
    unfavorited: 'Đã bỏ ghim tài liệu',
    deleted: 'Đã xoá tài liệu',
    actionFailed: 'Thao tác thất bại, vui lòng thử lại.',
  },
};

const libraryEn = {
  title: 'Learning library',
  subtitle: 'School materials and your own uploads, all processed so the AI can understand them.',
  addDocument: 'Add material',
  official: 'Official',
  schoolNote: 'School materials are published by lecturers; students have read-only access.',
  searchPlaceholder: 'Search by title, description or tag...',
  resultCount: '{count} materials',
  pageOf: 'Page {page}/{total}',
  pages: '{count} pages',
  view: { grid: 'Grid view', list: 'List view' },
  tabs: { school: 'School materials', personal: 'My materials', community: 'Community' },
  types: {
    pdf: 'PDF',
    slide: 'Slides',
    docx: 'Word',
    pptx: 'PowerPoint',
    video: 'Video',
    youtube: 'YouTube',
    article: 'Article',
    link: 'Link',
  },
  difficulty: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  level: { required: 'Required', reference: 'Reference', optional: 'Optional' },
  filters: {
    sort: 'Sort',
    course: 'Course',
    semester: 'Semester',
    type: 'Material type',
    difficulty: 'Difficulty',
    tags: 'Tags',
    level: 'Material level',
    favorites: 'Pinned',
    semantic: 'Semantic search',
    semanticHint: 'Search by meaning — handy when you cannot recall the exact keyword.',
    allCourses: 'All courses',
    allSemesters: 'All semesters',
    allTypes: 'All types',
    allDifficulties: 'Any difficulty',
    allLevels: 'Any level',
    reset: 'Clear filters',
    noTags: 'No tags yet',
    clearCount: 'Clear {count} filters',
  },
  sort: {
    recent: 'Newest',
    title: 'Title A→Z',
    popular: 'Most viewed',
    duration: 'Duration',
    progress: 'Progress',
    rating: 'Rating',
  },
  progress: {
    percent: '{percent}% studied',
    completed: 'Completed',
    notStarted: 'Not started',
  },
  processing: {
    queued: 'Queued',
    extracting: 'Extracting text',
    embedding: 'Creating embeddings',
    ready: 'Ready',
    failed: 'Processing failed',
    hint: 'This material is still processing; AI questions become available when it is ready.',
  },
  actions: {
    open: 'Open material',
    favorite: 'Pin material',
    unfavorite: 'Unpin',
    menu: 'More actions',
    delete: 'Delete material',
  },
  empty: {
    schoolTitle: 'No matching materials',
    schoolDescription: 'Try removing some filters or picking another course.',
    personalTitle: 'You have no personal materials yet',
    personalDescription: 'Upload a file or add a YouTube link to start studying your own way.',
  },
  deleteDialog: {
    title: 'Delete material?',
    description: '“{title}” will be removed from your library.',
    confirm: 'Delete',
    cancel: 'Cancel',
  },
  pagination: { previous: 'Previous', next: 'Next' },
  toasts: {
    favorited: 'Material pinned',
    unfavorited: 'Material unpinned',
    deleted: 'Material deleted',
    actionFailed: 'Action failed, please try again.',
  },
};

const addDocumentVi = {
  title: 'Thêm tài liệu',
  description: 'Bốn cách thêm học liệu: tải tệp, tải video kèm phụ đề, dán link YouTube (kể cả danh sách phát) hoặc lưu bài viết web.',
  methods: { file: 'Tải tệp', video: 'Tải video', youtube: 'Link YouTube', article: 'Bài viết' },
  dropzone: {
    fileTitle: 'Kéo thả tệp vào đây hoặc bấm để chọn',
    fileHint: 'Hỗ trợ PDF, DOCX, PPTX, TXT, MD — tối đa {size}MB.',
    videoTitle: 'Kéo thả video vào đây hoặc bấm để chọn',
    videoHint: 'Hỗ trợ MP4, WEBM, M4V — tối đa {size}MB.',
    subtitleTitle: 'Thêm phụ đề (không bắt buộc): .srt hoặc .vtt',
    subtitleHint: 'Phụ đề giúp bật tính năng bấm vào câu để tua trong trình xem.',
  },
  youtubePlaceholder: 'Dán link video hoặc danh sách phát YouTube...',
  articlePlaceholder: 'Dán link bài viết (blog, tài liệu trực tuyến...)',
  youtubeHint: 'Hệ thống tự nhận mã video và tạo ảnh xem trước. Danh sách phát sẽ cho bạn chọn từng video.',
  articleHint: 'Hệ thống sẽ đọc tiêu đề, mô tả và nội dung chính của bài viết.',
  preview: 'Xem trước',
  playlistTitle: 'Danh sách phát ({count} video)',
  selectAll: 'Chọn tất cả',
  clearAll: 'Bỏ chọn',
  remove: 'Bỏ tệp',
  fields: {
    title: 'Tiêu đề',
    course: 'Môn học',
    coursePlaceholder: 'Chọn môn học',
    chapter: 'Chương',
    chapterPlaceholder: 'Chọn chương',
    noChapter: 'Không thuộc chương nào',
    tags: 'Tag (phân tách bằng dấu phẩy)',
    tagsPlaceholder: 'ví dụ: ôn thi, con trỏ, bài tập',
    difficulty: 'Độ khó',
    description: 'Mô tả',
    descriptionPlaceholder: 'Ghi chú ngắn về tài liệu này...',
    allowAi: 'Cho phép AI học tài liệu này',
    allowAiHint: 'Khi bật, AI có thể trích dẫn tài liệu khi trả lời câu hỏi của bạn.',
    share: 'Chia sẻ cộng đồng (cần duyệt)',
    shareHint: 'Tài liệu sẽ được giảng viên duyệt trước khi hiển thị cho sinh viên khác.',
    shareTeacherOnly: 'Chỉ giảng viên và quản trị viên mới đăng được tài liệu chính thống.',
  },
  processingTitle: 'Tiến trình xử lý AI',
  keepOpenHint: 'Bạn có thể đóng hộp thoại, hệ thống vẫn tiếp tục xử lý.',
  allReady: 'Tất cả tài liệu đã sẵn sàng để hỏi AI.',
  created: 'Đã thêm {count} tài liệu vào thư viện.',
  readyToast: 'Tài liệu “{title}” đã xử lý xong và sẵn sàng.',
  openNow: 'Mở ngay',
  submit: 'Lưu vào thư viện',
  cancel: 'Huỷ',
  close: 'Đóng',
  errors: {
    previewFailed: 'Không đọc được link này, vui lòng kiểm tra lại.',
    courseRequired: 'Vui lòng chọn môn học cho tài liệu.',
    fileRequired: 'Vui lòng chọn tệp tài liệu.',
    videoRequired: 'Vui lòng chọn tệp video.',
    previewRequired: 'Hãy bấm “Xem trước” để hệ thống đọc link trước khi lưu.',
    playlistEmpty: 'Vui lòng chọn ít nhất một video trong danh sách phát.',
    submitFailed: 'Không thêm được tài liệu, vui lòng thử lại.',
  },
};

const addDocumentEn = {
  title: 'Add material',
  description: 'Four ways to add material: upload a file, upload a video with subtitles, paste a YouTube link (playlists included) or save a web article.',
  methods: { file: 'Upload file', video: 'Upload video', youtube: 'YouTube link', article: 'Article' },
  dropzone: {
    fileTitle: 'Drag & drop a file here or click to browse',
    fileHint: 'Supports PDF, DOCX, PPTX, TXT, MD — up to {size}MB.',
    videoTitle: 'Drag & drop a video here or click to browse',
    videoHint: 'Supports MP4, WEBM, M4V — up to {size}MB.',
    subtitleTitle: 'Add subtitles (optional): .srt or .vtt',
    subtitleHint: 'Subtitles enable click-to-seek captions in the player.',
  },
  youtubePlaceholder: 'Paste a YouTube video or playlist link...',
  articlePlaceholder: 'Paste an article link (blog, online docs...)',
  youtubeHint: 'The system detects the video ID and builds a preview. For playlists you can pick individual videos.',
  articleHint: 'The system reads the title, description and main content of the article.',
  preview: 'Preview',
  playlistTitle: 'Playlist ({count} videos)',
  selectAll: 'Select all',
  clearAll: 'Clear',
  remove: 'Remove file',
  fields: {
    title: 'Title',
    course: 'Course',
    coursePlaceholder: 'Choose a course',
    chapter: 'Chapter',
    chapterPlaceholder: 'Choose a chapter',
    noChapter: 'Not part of a chapter',
    tags: 'Tags (comma separated)',
    tagsPlaceholder: 'e.g. exam prep, pointers, homework',
    difficulty: 'Difficulty',
    description: 'Description',
    descriptionPlaceholder: 'A short note about this material...',
    allowAi: 'Let the AI learn this material',
    allowAiHint: 'When enabled, the AI can cite this material when answering your questions.',
    share: 'Share with the community (needs approval)',
    shareHint: 'A lecturer reviews the material before other students can see it.',
    shareTeacherOnly: 'Only lecturers and admins can publish official materials.',
  },
  processingTitle: 'AI processing pipeline',
  keepOpenHint: 'You can close this dialog, processing continues in the background.',
  allReady: 'All materials are ready for AI questions.',
  created: 'Added {count} material(s) to your library.',
  readyToast: '“{title}” is processed and ready.',
  openNow: 'Open now',
  submit: 'Save to library',
  cancel: 'Cancel',
  close: 'Close',
  errors: {
    previewFailed: 'Could not read this link, please check it again.',
    courseRequired: 'Please choose a course for this material.',
    fileRequired: 'Please choose a document file.',
    videoRequired: 'Please choose a video file.',
    previewRequired: 'Click “Preview” so the system reads the link before saving.',
    playlistEmpty: 'Please select at least one video from the playlist.',
    submitFailed: 'Could not add the material, please try again.',
  },
};

const studyVi = {
  session: { recordingHint: 'Thời gian học đang được ghi nhận theo thời gian thực.' },
  reason: {
    user: 'bạn tạm dừng',
    idle: 'không tương tác',
    hiddenTab: 'tab bị ẩn',
    windowBlur: 'cửa sổ mất tiêu điểm',
    videoPaused: 'video đang tạm dừng',
    noInteraction: 'chưa có tương tác',
    otherTabActive: 'tab khác đang học',
    offline: 'mất kết nối',
    sessionEnded: 'phiên đã kết thúc',
  },
};

const studyEn = {
  session: { recordingHint: 'Study time is being tracked in real time.' },
  reason: {
    user: 'you paused',
    idle: 'no interaction',
    hiddenTab: 'tab hidden',
    windowBlur: 'window lost focus',
    videoPaused: 'video paused',
    noInteraction: 'no interaction yet',
    otherTabActive: 'another tab is studying',
    offline: 'offline',
    sessionEnded: 'session ended',
  },
};

for (const [path, patch] of [
  [viPath, { library: libraryVi, addDocument: addDocumentVi, study: studyVi, nav: { bookmarks: 'Ghi nhớ' } }],
  [enPath, { library: libraryEn, addDocument: addDocumentEn, study: studyEn, nav: { bookmarks: 'Bookmarks' } }],
]) {
  const messages = JSON.parse(readFileSync(path, 'utf8'));
  merge(messages, patch);
  writeFileSync(path, `${JSON.stringify(messages, null, 2)}\n`, 'utf8');
  console.log(`Đã cập nhật ${path}`);
}
