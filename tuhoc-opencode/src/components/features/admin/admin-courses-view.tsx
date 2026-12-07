'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  AlertCircle,
  BookOpen,
  FilePen,
  FileQuestion,
  GraduationCap,
  Plus,
  Share2,
  SquareCode,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { adminService } from '@/services';
import { PageHeader } from '@/components/common/page-header';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AdminCourse } from '@/types';

export function AdminCoursesView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('admin.courses');
  const tNav = useTranslations('nav');
  const queryClient = useQueryClient();

  const [deleteTarget, setDeleteTarget] = useState<AdminCourse | null>(null);
  const [conceptTarget, setConceptTarget] = useState<AdminCourse | null>(null);
  const [conceptList, setConceptList] = useState<string[]>([]);
  const [newConceptInput, setNewConceptInput] = useState('');

  const { data: courses = [], isLoading } = useQuery({
    queryKey: ['admin', 'courses'],
    queryFn: () => adminService.listCourses(),
  });

  const assignConceptMutation = useMutation({
    mutationFn: ({ courseId, concepts }: { courseId: string; concepts: string[] }) =>
      adminService.assignCourseConcepts(courseId, concepts),
    onSuccess: (updated) => {
      toast.success(`Đã cập nhật ${updated.conceptCount} khái niệm cho ${updated.shortName}`);
      setConceptTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'courses'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-recent'] });
    },
    onError: () => toast.error('Không thể lưu danh sách khái niệm'),
  });

  const openConceptModal = (course: AdminCourse) => {
    setConceptTarget(course);
    setConceptList(course.concepts ?? []);
    setNewConceptInput('');
  };

  const handleAddConcept = () => {
    const trimmed = newConceptInput.trim();
    if (!trimmed) return;
    if (conceptList.includes(trimmed)) {
      toast.warning('Khái niệm đã tồn tại trong môn này');
      return;
    }
    setConceptList((prev) => [...prev, trimmed]);
    setNewConceptInput('');
  };

  const handleRemoveConcept = (name: string) => {
    setConceptList((prev) => prev.filter((c) => c !== name));
  };

  const deleteMutation = useMutation({
    mutationFn: (courseId: string) => adminService.deleteCourse(courseId),
    onSuccess: (result) => {
      if (result.success) {
        toast.success('Đã xóa học phần thành công.');
        setDeleteTarget(null);
        queryClient.invalidateQueries({ queryKey: ['admin', 'courses'] });
      } else {
        toast.error(result.reason || t('cannotDelete'));
        setDeleteTarget(null);
      }
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        eyebrow={tNav('sections.admin')}
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            <span>{tUi('auto-051-danh-muc-hoc-phan')}{courses.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[110px]">{t('code')}</TableHead>
                  <TableHead>{t('name')}</TableHead>
                  <TableHead>{t('term')}</TableHead>
                  <TableHead className="text-center">{t('students')}</TableHead>
                  <TableHead className="text-center">{tUi('auto-106-khai-niem')}</TableHead>
                  <TableHead className="text-center">{t('documents')}</TableHead>
                  <TableHead className="text-center">{t('quizzes')}</TableHead>
                  <TableHead className="text-center">{t('problems')}</TableHead>
                  <TableHead className="text-center">{t('essays')}</TableHead>
                  <TableHead className="text-right">{tUi('auto-087-hanh-dong')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                      {tUi('auto-307-dang-tai-danh-sach-hoc-phan')}</TableCell>
                  </TableRow>
                ) : courses.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                      {tUi('auto-024-chua-co-hoc-phan-nao')}</TableCell>
                  </TableRow>
                ) : (
                  courses.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-xs font-semibold">{c.code}</TableCell>
                      <TableCell className="font-medium text-sm">
                        {c.name}
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          {c.credit} TC
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{c.term}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="gap-1 text-xs">
                          <Users className="size-3" />
                          {c.studentCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={() => openConceptModal(c)}
                          title={tUi('auto-074-gan-va-quan-ly-khai-niem')}
                        >
                          <Share2 className="size-3 text-primary" />
                          <span>{c.conceptCount ?? c.concepts?.length ?? 0}</span>
                        </Button>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="gap-1 text-xs">
                          <BookOpen className="size-3" />
                          {c.documentCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="gap-1 text-xs">
                          <FileQuestion className="size-3" />
                          {c.quizCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="gap-1 text-xs">
                          <SquareCode className="size-3" />
                          {c.problemCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="gap-1 text-xs">
                          <FilePen className="size-3" />
                          {c.essayCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                          title={t('deleteCourse')}
                          onClick={() => setDeleteTarget(c)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* CONFIRM DELETE COURSE */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={t('deleteConfirmTitle')}
        description={
          deleteTarget
            ? t('deleteConfirmDesc', { name: deleteTarget.name, code: deleteTarget.code })
            : ''
        }
        confirmLabel={tUi('auto-282-xoa-hoc-phan')}
        cancelLabel={tUi('auto-101-huy')}
        destructive
        onConfirm={() => {
          if (deleteTarget) {
            deleteMutation.mutate(deleteTarget.id);
          }
        }}
      />

      {/* MODAL GÁN KHÁI NIỆM CHO MÔN HỌC */}
      <Dialog open={Boolean(conceptTarget)} onOpenChange={(open) => { if (!open) setConceptTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{tUi('auto-072-gan-khai-niem')}{' '}{conceptTarget?.name}</DialogTitle>
            <DialogDescription>
              {tUi('auto-186-quan-ly-danh-sach-cac-khai-niem-then-chot-')}{conceptTarget?.shortName}{tUi('auto-003-cac-khai-niem-nay-dung-de-xay-dung-so-do-t')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder={tUi('auto-168-nhap-ten-khai-niem-moi')}
                value={newConceptInput}
                onChange={(e) => setNewConceptInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddConcept(); } }}
              />
              <Button type="button" onClick={handleAddConcept} className="gap-1 shrink-0">
                <Plus className="size-4" />
                {tUi('auto-210-them')}</Button>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-muted-foreground">
                {tUi('auto-303-dang-co')}{' '}{conceptList.length} {tUi('auto-292-khai-niem')}</div>
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2 border rounded-md">
                {conceptList.map((concept) => (
                  <Badge key={concept} variant="secondary" className="gap-1 py-1 px-2 text-xs">
                    <span>{concept}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveConcept(concept)}
                      className="hover:text-destructive"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setConceptTarget(null)}>
              {tUi('auto-101-huy')}</Button>
            <Button
              onClick={() => {
                if (conceptTarget) {
                  assignConceptMutation.mutate({
                    courseId: conceptTarget.id,
                    concepts: conceptList,
                  });
                }
              }}
              disabled={assignConceptMutation.isPending}
            >
              {assignConceptMutation.isPending ? 'Đang lưu...' : 'Lưu danh sách'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
