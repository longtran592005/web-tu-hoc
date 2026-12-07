'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  Calendar,
  CheckCircle,
  FileCheck,
  FileText,
  LockOpen,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ForbiddenView } from '@/components/common/forbidden-view';
import { PageHeader } from '@/components/common/page-header';
import { ErrorState } from '@/components/common/error-state';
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
import { Textarea } from '@/components/ui/textarea';
import { essaysService } from '@/services/essays.service';
import { coursesService } from '@/services/courses.service';
import type { CreateEssayAssignmentPayload, EssayListItem, EssayReviewItem } from '@/types';

export function TeacherEssaysView() {
  const tUi = useTranslations('sharedUi');
  const tNav = useTranslations('nav');
  const { user, initialized } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'queue' | 'assignments'>('queue');

  // Dialog tạo đề mới
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [newMaxScore, setNewMaxScore] = useState(10);
  const [newMaxSubmissions, setNewMaxSubmissions] = useState(3);
  const [newDeadline, setNewDeadline] = useState('2026-12-31');

  // Confirm dialog mở lại bài nộp
  const [reopenTargetItem, setReopenTargetItem] = useState<EssayReviewItem | null>(null);

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  // Lấy hàng đợi bài nộp
  const queueQuery = useQuery({
    queryKey: ['teacher', 'essays-queue'],
    queryFn: () => essaysService.listReviewQueue(),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Lấy danh sách đề bài
  const assignmentsQuery = useQuery({
    queryKey: ['teacher', 'essay-assignments'],
    queryFn: () => essaysService.listAssignments({}),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Mutation mở lại bài nộp
  const reopenMutation = useMutation({
    mutationFn: (submissionId: string) => essaysService.reopenSubmission(submissionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'essays-queue'] });
      toast.success('Đã mở lại lượt nộp bài tự luận cho sinh viên.');
      setReopenTargetItem(null);
    },
    onError: () => toast.error('Không thể mở lại bài nộp.'),
  });

  // Mốc 7b.1: môn học để gán đề
  const coursesQuery = useQuery({
    queryKey: ['teacher', 'essay-courses'],
    queryFn: () => coursesService.list(),
    enabled: Boolean(user && isTeacherOrAdmin),
  });
  const [newCourseId, setNewCourseId] = useState<string>('');

  // Mốc 7b.1: tạo đề bài tự luận thật — đề + rubric 4 tiêu chí chuẩn + hạn nộp + số lần nộp lại
  const createAssignmentMutation = useMutation({
    mutationFn: (payload: CreateEssayAssignmentPayload) => essaysService.createAssignment(payload),
    onSuccess: (essay) => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'essay-assignments'] });
      toast.success(
        `Đã tạo đề "${essay.title}" (thang ${essay.maxScore} điểm, rubric ${essay.rubric.length} tiêu chí, tối đa ${essay.maxSubmissions} lần nộp).`,
      );
      setShowCreateModal(false);
      setNewTitle('');
      setNewPrompt('');
      setNewCourseId('');
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể tạo đề bài tự luận.'),
  });

  if (initialized && !isTeacherOrAdmin) {
    return <ForbiddenView />;
  }

  if (queueQuery.error || assignmentsQuery.error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={tUi('auto-183-quan-ly-bai-tu-luan-rubric')}
          description={tUi('auto-207-thiet-lap-tieu-chi-cham-rubric-gioi-han-no')}
          eyebrow={tNav('sections.teacher')}
        />
        <ErrorState
          title={tUi('auto-183-quan-ly-bai-tu-luan-rubric')}
          error={queueQuery.error || assignmentsQuery.error}
          onRetry={() => {
            void queueQuery.refetch();
            void assignmentsQuery.refetch();
          }}
        />
      </div>
    );
  }

  const queue = queueQuery.data ?? [];
  const assignments = assignmentsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={tUi('auto-183-quan-ly-bai-tu-luan-rubric')}
          description={tUi('auto-207-thiet-lap-tieu-chi-cham-rubric-gioi-han-no')}
          eyebrow={tNav('sections.teacher')}
        />

        <div className="flex items-center gap-3">
          <Button
            variant={activeTab === 'queue' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('queue')}
            className="h-9 text-xs gap-1.5"
          >
            <FileCheck className="size-3.5" />
            {tUi('auto-083-hang-doi-cham')}{queue.length})
          </Button>

          <Button
            variant={activeTab === 'assignments' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('assignments')}
            className="h-9 text-xs gap-1.5"
          >
            <FileText className="size-3.5" />
            {tUi('auto-056-danh-sach-de')}{assignments.length})
          </Button>

          <Button size="sm" onClick={() => setShowCreateModal(true)} className="gap-1.5 h-9 text-xs">
            <Plus className="size-4" />
            {tUi('auto-245-tao-de-tu-luan-moi')}</Button>
        </div>
      </div>

      {activeTab === 'queue' ? (
        <div className="space-y-3">
          <h3 className="font-semibold text-sm">{tUi('auto-052-danh-sach-bai-tu-luan-can-xu-ly-da-cham')}</h3>
          <div className="grid gap-3">
            {queue.map((item) => (
              <Card key={item.submissionId} className="p-4 border">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{item.studentName}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {item.studentCode} • {item.className}
                      </Badge>
                      <Badge
                        variant={item.status === 'graded' ? 'default' : 'secondary'}
                        className="text-[10px]"
                      >
                        {item.status === 'graded' ? 'Đã chốt điểm' : 'Chờ chấm'}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {tUi('auto-008-bai-nop-lan')}{' '}{item.version} • {item.wordCount} {tUi('auto-301-tu-diem-ai-tham-khao')}{' '}
                      {item.aiScore !== undefined ? `${item.aiScore}/10` : 'Chưa chấm AI'}
                      {item.finalScore !== undefined && (
                        <strong className="text-primary ml-2">{tUi('auto-313-diem-gv')}{' '}{item.finalScore}/10</strong>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs gap-1.5 text-amber-600 dark:text-amber-400"
                      onClick={() => setReopenTargetItem(item)}
                    >
                      <LockOpen className="size-3.5" />
                      {tUi('auto-150-mo-lai-bai-nop')}</Button>
                  </div>
                </div>
              </Card>
            ))}

            {queue.length === 0 && (
              <div className="py-12 text-center text-muted-foreground bg-muted/20 rounded-lg">
                <CheckCircle className="size-10 mx-auto mb-2 text-emerald-500 opacity-60" />
                <p className="text-sm font-medium">{tUi('auto-084-hang-doi-cham-trong-khong-co-bai-nop-nao-d')}</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {assignments.map((ass) => (
            <Card key={ass.id} className="flex flex-col justify-between hover:border-primary/40 transition-colors">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <Badge variant="outline" className="text-[10px]">
                    {ass.courseName}
                  </Badge>
                  <span className="text-[11px] font-semibold text-primary">Thang {ass.maxScore} {tUi('auto-334-diem')}</span>
                </div>
                <CardTitle className="text-base font-semibold">{ass.title}</CardTitle>
                <CardDescription className="line-clamp-2 text-xs">{ass.promptSnippet}</CardDescription>
              </CardHeader>

              <CardContent className="pt-0">
                <div className="flex items-center justify-between text-xs text-muted-foreground border-t pt-3 mb-3">
                  <span className="flex items-center gap-1">
                    <Calendar className="size-3" /> {tUi('auto-091-han')}{' '}{new Date(ass.deadline ?? ass.dueDate).toLocaleDateString('vi-VN')}
                  </span>
                  <span>{tUi('auto-260-toi-da')}{' '}{ass.maxSubmissions ?? 3} {tUi('auto-296-lan-nop')}</span>
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/30 p-2 rounded">
                  <span>Rubric: {ass.rubricCriteriaCount ?? 4} {tUi('auto-299-tieu-chi-chuan-hoa')}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* MODAL TẠO ĐỀ TỰ LUẬN MỚI */}
      <Dialog open={showCreateModal} onOpenChange={setShowCreateModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">{tUi('auto-244-tao-de-bai-tu-luan-moi')}</DialogTitle>
            <DialogDescription>{tUi('auto-209-thiet-lap-de-bai-thang-diem-va-han-nop-bai')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">{tUi('auto-221-tieu-de-de-bai')}</Label>
              <Input
                placeholder={tUi('auto-268-vi-du-phan-tich-mo-hinh-tcp-ip-va-mo-hinh-')}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{tUi('auto-285-yeu-cau-noi-dung-prompt')}</Label>
              <Textarea
                placeholder={tUi('auto-140-mo-ta-chi-tiet-yeu-cau-sinh-vien-can-trinh')}
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                className="text-xs h-20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-201-thang-diem-toi-da')}</Label>
                <Input
                  type="number"
                  value={newMaxScore}
                  onChange={(e) => setNewMaxScore(Number(e.target.value))}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-198-so-lan-nop-lai-toi-da')}</Label>
                <Input
                  type="number"
                  value={newMaxSubmissions}
                  onChange={(e) => setNewMaxSubmissions(Number(e.target.value))}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{tUi('auto-089-han-chot-nop-bai')}</Label>
              <Input
                type="date"
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{tUi('auto-073-gan-mon-hoc')}</Label>
              <Select value={newCourseId} onValueChange={setNewCourseId}>
                <SelectTrigger className="h-8 text-xs" aria-label={tUi('auto-144-mon-hoc-cua-de')}>
                  <SelectValue placeholder={tUi('auto-036-chon-mon-hoc')} />
                </SelectTrigger>
                <SelectContent>
                  {(coursesQuery.data ?? []).map((course) => (
                    <SelectItem key={course.id} value={course.id} className="text-xs">
                      {course.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Rubric</Label>
              <p className="text-[11px] text-muted-foreground leading-relaxed border rounded p-2 bg-muted/30">
                {tUi('auto-190-rubric-chuan-4-tieu-chi-thay-doi-sau-khi-l')}{' '}{newMaxScore} {tUi('auto-335-diem')}</p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setShowCreateModal(false)}>
              {tUi('auto-101-huy')}</Button>
            <Button
              size="sm"
              disabled={!newTitle.trim() || !newPrompt.trim() || !newCourseId || createAssignmentMutation.isPending}
              onClick={() => {
                createAssignmentMutation.mutate({
                  title: newTitle.trim(),
                  description: newPrompt.trim(),
                  courseId: newCourseId,
                  maxScore: newMaxScore,
                  maxSubmissions: newMaxSubmissions,
                  dueDate: new Date(newDeadline + 'T18:00:00').toISOString(),
                });
              }}
            >
              {createAssignmentMutation.isPending ? 'Đang lưu…' : 'Lưu đề bài'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CONFIRM DIALOG 5: MỞ LẠI BÀI TỰ LUẬN CHO SINH VIÊN */}
      <ConfirmDialog
        open={Boolean(reopenTargetItem)}
        onOpenChange={(open) => { if (!open) setReopenTargetItem(null); }}
        title={tUi('auto-277-xac-nhan-mo-lai-luot-nop-bai-tu-luan')}
        description={`Bạn có chắc muốn mở lại lượt nộp cho sinh viên "${reopenTargetItem?.studentName}" (${reopenTargetItem?.studentCode})? Sinh viên sẽ được phép chỉnh sửa và nộp lại bản mới.`}
        confirmLabel={tUi('auto-149-mo-lai-bai')}
        cancelLabel={tUi('auto-101-huy')}
        onConfirm={() => { if (reopenTargetItem) reopenMutation.mutate(reopenTargetItem.submissionId); }}
      />
    </div>
  );
}
