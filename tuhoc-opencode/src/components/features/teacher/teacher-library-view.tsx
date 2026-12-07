'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  BookOpen,
  Eye,
  EyeOff,
  FolderOpen,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { useAuth } from '@/hooks/use-auth';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ForbiddenView } from '@/components/common/forbidden-view';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { documentsService } from '@/services/documents.service';
import { knowledgeService } from '@/services/knowledge.service';
import { coursesService } from '@/services/courses.service';
import type { DocumentSummary, DocumentVersion, OfficialLevel } from '@/types';

export function TeacherLibraryView() {
  const tUi = useTranslations('sharedUi');
  const tNav = useTranslations('nav');
  const t = useTranslations('teacher.library');
  const { user, initialized } = useAuth();
  const queryClient = useQueryClient();

  const [selectedCourse, setSelectedCourse] = useState<string>('all');
  const [filterNoNotes, setFilterNoNotes] = useState(false);
  const [search, setSearch] = useState('');

  // Dialog xác nhận ẩn/hiện
  const [toggleTargetDoc, setToggleTargetDoc] = useState<DocumentSummary | null>(null);
  // Dialog xác nhận xoá
  const [deleteTargetDoc, setDeleteTargetDoc] = useState<DocumentSummary | null>(null);

  // Mốc 7b.1: dialog quản trị học liệu chính thống (mức + chương + phiên bản)
  const [metadataTargetDoc, setMetadataTargetDoc] = useState<DocumentSummary | null>(null);
  const [draftOfficialLevel, setDraftOfficialLevel] = useState<OfficialLevel>('reference');
  const [draftChapterId, setDraftChapterId] = useState<string>('none');
  const [draftConceptIds, setDraftConceptIds] = useState<string[]>([]);
  const [versionNote, setVersionNote] = useState('');

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  // Danh sách môn học
  const coursesQuery = useQuery({
    queryKey: ['teacher', 'courses'],
    queryFn: () => coursesService.list(),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Danh sách tài liệu chính thức
  const documentsQuery = useQuery({
    queryKey: ['teacher', 'documents', selectedCourse, search, filterNoNotes],
    queryFn: async () => {
      if (filterNoNotes) {
        return { items: await documentsService.listWithoutLectureNotes(), total: 0, page: 1, pageSize: 50 };
      }
      return documentsService.list({
        courseId: selectedCourse !== 'all' ? selectedCourse : undefined,
        search: search.trim() || undefined,
      });
    },
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Đổi trạng thái ẩn/hiện
  const toggleVisibilityMutation = useMutation({
    mutationFn: (docId: string) => documentsService.toggleVisibility(docId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'documents'] });
      toast.success(
        updated.isVisibleToStudents
          ? t('toggleSuccessShow')
          : t('toggleSuccessHide'),
      );
      setToggleTargetDoc(null);
    },
    onError: () => toast.error(t('toggleError')),
  });

  // Thử lại xử lý trích xuất
  const retryMutation = useMutation({
    mutationFn: (docId: string) => documentsService.retryProcessing(docId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'documents'] });
      toast.success(t('retrySuccess'));
    },
    onError: () => toast.error(t('retryError')),
  });

  // Xoá tài liệu
  const deleteMutation = useMutation({
    mutationFn: (docId: string) => documentsService.remove(docId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'documents'] });
      toast.success(t('deleteSuccess'));
      setDeleteTargetDoc(null);
    },
    onError: () => toast.error(t('deleteError')),
  });

  // Mốc 7b.1: chương của môn hiện chọn trong dialog chính thống
  const metadataOpen = Boolean(metadataTargetDoc);
  const chaptersQuery = useQuery({
    queryKey: ['teacher', 'documents', 'chapters', metadataTargetDoc?.courseId],
    queryFn: () => coursesService.getChapters(metadataTargetDoc!.courseId),
    enabled: metadataOpen,
  });
  const versionsQuery = useQuery({
    queryKey: ['teacher', 'documents', 'versions', metadataTargetDoc?.id],
    queryFn: () => documentsService.listVersions(metadataTargetDoc!.id),
    enabled: metadataOpen,
  });
  // Mốc 7b.1: khái niệm của môn để gán học liệu vào sơ đồ kiến thức
  const conceptsQuery = useQuery({
    queryKey: ['teacher', 'documents', 'concepts', metadataTargetDoc?.courseId],
    queryFn: () => knowledgeService.listConcepts(metadataTargetDoc!.courseId),
    enabled: metadataOpen,
  });

  // Khi mở dialog: nạp sẵn các khái niệm đã gán cho tài liệu này
  useEffect(() => {
    if (!metadataOpen || !metadataTargetDoc || !conceptsQuery.data) return;
    setDraftConceptIds(
      conceptsQuery.data.filter((concept) => concept.documentIds.includes(metadataTargetDoc.id)).map((concept) => concept.id),
    );
  }, [metadataOpen, metadataTargetDoc, conceptsQuery.data]);

  // Mốc 7b.1: lưu metadata chính thống (mức bắt buộc/tham khảo + gán chương + khái niệm)
  const metadataMutation = useMutation({
    mutationFn: async (payload: {
      documentId: string;
      officialLevel?: OfficialLevel;
      chapterId?: string | null;
      conceptIds?: string[];
    }) => {
      const updated = await documentsService.setOfficialMetadata({
        documentId: payload.documentId,
        officialLevel: payload.officialLevel,
        chapterId: payload.chapterId === 'none' ? null : payload.chapterId,
      });
      if (payload.conceptIds && knowledgeService.setDocumentConcepts) {
        await knowledgeService.setDocumentConcepts({ documentId: payload.documentId, conceptIds: payload.conceptIds });
      }
      return updated;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'documents'] });
      queryClient.invalidateQueries({ queryKey: ['teacher', 'documents', 'versions'] });
      toast.success(`Đã cập nhật học liệu chính thống "${updated.title}".`);
      setMetadataTargetDoc(null);
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể cập nhật metadata chính thống.'),
  });

  // Mốc 7b.1: đăng phiên bản mới (tăng x.y + ghi nhật ký)
  const publishVersionMutation = useMutation({
    mutationFn: (payload: { documentId: string; note: string }) => documentsService.publishVersion(payload),
    onSuccess: (record) => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'documents'] });
      queryClient.invalidateQueries({ queryKey: ['teacher', 'documents', 'versions'] });
      toast.success(`Đã đăng bản ${record.version} vào nhật ký phiên bản.`);
      setVersionNote('');
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể đăng phiên bản mới.'),
  });

  const openMetadataDialog = (doc: DocumentSummary) => {
    setMetadataTargetDoc(doc);
    setDraftOfficialLevel(doc.officialLevel ?? 'reference');
    setDraftChapterId('none');
    setDraftConceptIds([]);
    setVersionNote('');
  };

  if (initialized && !isTeacherOrAdmin) {
    return <ForbiddenView />;
  }

  const courses = coursesQuery.data ?? [];
  const documents = documentsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.teacher')}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Input
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-48 h-9 text-xs"
          />

          <Select value={selectedCourse} onValueChange={setSelectedCourse}>
            <SelectTrigger className="w-[150px] h-9 text-xs">
              <SelectValue placeholder={t('allCourses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allCourses')}</SelectItem>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant={filterNoNotes ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterNoNotes(!filterNoNotes)}
            className="h-9 text-xs gap-1.5"
          >
            <Video className="size-3.5" />
            {t('noLectureNotes')}
          </Button>

          <Link href="/library">
            <Button size="sm" className="gap-1.5 h-9 text-xs">
              <Plus className="size-4" />
              {t('addLecture')}
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {documents.map((doc) => (
          <Card key={doc.id} className="flex flex-col justify-between hover:border-primary/40 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline" className="text-[10px]">
                    {doc.courseName ?? 'Môn học'}
                  </Badge>
                  {doc.version && (
                    <Badge variant="secondary" className="text-[10px]">
                      v{doc.version}
                    </Badge>
                  )}
                  {doc.officialLevel && (
                    <Badge variant={doc.officialLevel === 'required' ? 'destructive' : 'secondary'} className="text-[10px]">
                      {doc.officialLevel === 'required' ? t('officialRequired') : t('officialReference')}
                    </Badge>
                  )}
                  {doc.isSample && (
                    <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-600 dark:text-amber-400">
                      {t('sampleData')}
                    </Badge>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground">{doc.durationSeconds ? t('minutes', { count: Math.round(doc.durationSeconds / 60) }) : t('pages', { count: doc.pageCount ?? 1 })}</span>
              </div>
              <CardTitle className="text-base font-semibold line-clamp-2">
                {doc.title}
              </CardTitle>
              <CardDescription className="line-clamp-2 text-xs">
                {doc.chapterTitle ? t('chapterPrefix', { title: doc.chapterTitle }) : t('generalReference')}
              </CardDescription>
            </CardHeader>

            <CardContent className="pt-0">
              <div className="flex items-center justify-between text-xs text-muted-foreground border-t pt-3 mb-3">
                <span className="font-mono text-[11px]">{t('resourceType', { type: doc.resourceType.toUpperCase() })}</span>
                <span className="flex items-center gap-1">
                  {doc.isVisibleToStudents ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">{t('visible')}</span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 font-medium">{t('hidden')}</span>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Link href={`/documents/${doc.id}`} className="flex-1">
                  <Button variant="outline" size="sm" className="w-full text-xs gap-1.5">
                    <BookOpen className="size-3.5" />
                    {t('editContent')}
                  </Button>
                </Link>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  title={t('officialAdmin')}
                  onClick={() => openMetadataDialog(doc)}
                >
                  <ShieldCheck className="size-3.5" />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  title={t('retryProcessing')}
                  onClick={() => retryMutation.mutate(doc.id)}
                >
                  <RefreshCw className="size-3.5" />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  title={doc.isVisibleToStudents ? t('hideFromStudents') : t('showToStudents')}
                  onClick={() => setToggleTargetDoc(doc)}
                >
                  {doc.isVisibleToStudents ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                  title={t('deleteDoc')}
                  onClick={() => setDeleteTargetDoc(doc)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {documents.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            <FolderOpen className="size-12 mx-auto mb-3 opacity-30 text-primary" />
            <p className="text-sm font-medium">{t('empty')}</p>
          </div>
        )}
      </div>

      {/* CONFIRM DIALOG 1: ẨN / HIỆN HỌC LIỆU */}
      <ConfirmDialog
        open={Boolean(toggleTargetDoc)}
        onOpenChange={(open) => { if (!open) setToggleTargetDoc(null); }}
        title={t('toggleVisibilityTitle')}
        description={
          toggleTargetDoc?.isVisibleToStudents
            ? t('toggleVisibilityHideDesc', { title: toggleTargetDoc?.title ?? '' })
            : t('toggleVisibilityShowDesc', { title: toggleTargetDoc?.title ?? '' })
        }
        confirmLabel={t('saveChanges')}
        cancelLabel={tUi('auto-101-huy')}
        onConfirm={() => { if (toggleTargetDoc) toggleVisibilityMutation.mutate(toggleTargetDoc.id); }}
      />

      {/* CONFIRM DIALOG 2: XOÁ HỌC LIỆU */}
      <ConfirmDialog
        open={Boolean(deleteTargetDoc)}
        onOpenChange={(open) => { if (!open) setDeleteTargetDoc(null); }}
        title={t('deleteDocTitle')}
        description={t('deleteDocDesc', { title: deleteTargetDoc?.title ?? '' })}
        confirmLabel={t('deleteDoc')}
        cancelLabel={tUi('auto-101-huy')}
        destructive
        onConfirm={() => { if (deleteTargetDoc) deleteMutation.mutate(deleteTargetDoc.id); }}
      />

      {/* Mốc 7b.1: DIALOG QUẢN TRỊ HỌC LIỆU CHÍNH THỐNG */}
      <Dialog open={metadataOpen} onOpenChange={(open) => { if (!open) setMetadataTargetDoc(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('adminDialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('adminDialogDesc')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="official-level-select">{t('levelLabel')}</Label>
              <Select value={draftOfficialLevel} onValueChange={(value) => setDraftOfficialLevel(value as OfficialLevel)}>
                <SelectTrigger id="official-level-select" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="required" className="text-xs">{t('officialRequired')}</SelectItem>
                  <SelectItem value="reference" className="text-xs">{t('officialReference')}</SelectItem>
                  <SelectItem value="optional" className="text-xs">{tUi('auto-231-tuy-chon-bo-huy-hieu')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="chapter-select">{t('chapterLabel')}</Label>
              <Select value={draftChapterId} onValueChange={setDraftChapterId}>
                <SelectTrigger id="chapter-select" className="h-9 text-xs">
                  <SelectValue placeholder={t('chapterLabel')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="text-xs">{t('noChapter')}</SelectItem>
                  {(chaptersQuery.data ?? []).map((chapter) => (
                    <SelectItem key={chapter.id} value={chapter.id} className="text-xs">
                      {t('chapterPrefix', { title: `${chapter.index}: ${chapter.title}` })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t('conceptsLabel')}</Label>
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border p-2">
                {(conceptsQuery.data ?? []).map((concept) => (
                  <label key={concept.id} className="flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-primary"
                      checked={draftConceptIds.includes(concept.id)}
                      onChange={(event) =>
                        setDraftConceptIds((previous) =>
                          event.target.checked
                            ? [...previous, concept.id]
                            : previous.filter((id) => id !== concept.id),
                        )
                      }
                    />
                    <span>{concept.name}</span>
                  </label>
                ))}
                {conceptsQuery.data && conceptsQuery.data.length === 0 && (
                  <p className="text-xs text-muted-foreground">{t('noConcepts')}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="version-note-input">{t('publishNewVersion')}</Label>
              <div className="flex gap-2">
                <Input
                  id="version-note-input"
                  placeholder={t('versionNotePlaceholder')}
                  value={versionNote}
                  onChange={(event) => setVersionNote(event.target.value)}
                  className="text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 text-xs"
                  disabled={versionNote.trim().length < 3 || publishVersionMutation.isPending}
                  onClick={() => {
                    if (metadataTargetDoc) {
                      publishVersionMutation.mutate({ documentId: metadataTargetDoc.id, note: versionNote });
                    }
                  }}
                >
                  {t('publishNewVersion')}
                </Button>
              </div>
              {(versionsQuery.data ?? []).length > 0 ? (
                <div className="max-h-24 space-y-1 overflow-y-auto rounded border p-2 text-[11px] text-muted-foreground">
                  {(versionsQuery.data ?? []).map((record: DocumentVersion & { documentId?: string }) => (
                    <p key={record.id}>
                      {record.isCurrent ? <strong className="text-foreground">{t('currentVersionBadge')}</strong> : 'Bản cũ'} · v{record.version} — {record.note}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t('noVersions')}</p>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" size="sm" onClick={() => setMetadataTargetDoc(null)}>
              {tUi('auto-101-huy')}</Button>
            <Button
              size="sm"
              disabled={metadataMutation.isPending}
              onClick={() => {
                if (metadataTargetDoc) {
                  metadataMutation.mutate({
                    documentId: metadataTargetDoc.id,
                    officialLevel: draftOfficialLevel,
                    chapterId: draftChapterId,
                    conceptIds: draftConceptIds,
                  });
                }
              }}
            >
              {metadataMutation.isPending ? t('publishing') : t('saveChanges')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
