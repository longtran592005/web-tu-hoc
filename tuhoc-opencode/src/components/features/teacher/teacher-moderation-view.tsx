'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Filter,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { contributionsService } from '@/services/contributions.service';
import type { Contribution } from '@/types';

export function TeacherModerationView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('teacher.moderation');
  const tNav = useTranslations('nav');
  const { user, initialized } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [selectedContribution, setSelectedContribution] = useState<Contribution | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  // Trạng thái ConfirmDialog (Yêu cầu 5)
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
  const [rejectConfirmOpen, setRejectConfirmOpen] = useState(false);

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  // Lấy danh sách đóng góp
  const contributionsQuery = useQuery({
    queryKey: ['teacher', 'moderation', activeTab],
    queryFn: () =>
      contributionsService.list({
        status: activeTab === 'pending' ? 'pending' : activeTab === 'approved' ? 'approved' : 'all',
      }),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Đột biến duyệt
  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      contributionsService.approve(id, reviewNote ? { note: reviewNote } : undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'moderation'] });
      toast.success('Đã duyệt tài liệu và cấp 40 XP cho tác giả thành công!');
      setApproveConfirmOpen(false);
      setSelectedContribution(null);
      setReviewNote('');
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể duyệt tài liệu.');
    },
  });

  // Đột biến từ chối
  const rejectMutation = useMutation({
    mutationFn: (payload: { id: string; note: string }) =>
      contributionsService.reject(payload.id, { note: payload.note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'moderation'] });
      toast.success('Đã từ chối tài liệu đóng góp.');
      setRejectConfirmOpen(false);
      setSelectedContribution(null);
      setReviewNote('');
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể từ chối tài liệu.');
    },
  });

  if (initialized && !isTeacherOrAdmin) {
    return <ForbiddenView />;
  }

  const items = contributionsQuery.data ?? [];

  // Tự duyệt bị chặn (Yêu cầu 4)
  const isSelfContributor = Boolean(
    selectedContribution && user && selectedContribution.contributor.id === user.id,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.teacher')}
        />

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
          <TabsList>
            <TabsTrigger value="pending">{t('pendingTab')}</TabsTrigger>
            <TabsTrigger value="approved">{t('approvedTab')}</TabsTrigger>
            <TabsTrigger value="rejected">{t('rejectedTab')}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* DANH SÁCH HỌC LIỆU ĐÓNG GÓP */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const isMine = user && item.contributor.id === user.id;

          return (
            <Card key={item.id} className="flex flex-col justify-between hover:border-primary/40 transition-colors">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <Badge variant="outline" className="text-[11px] font-normal">
                    {item.courseName}
                  </Badge>
                  {isMine && (
                    <Badge variant="secondary" className="text-[10px] text-amber-600 bg-amber-500/10">
                      {tUi('auto-007-bai-cua-ban')}</Badge>
                  )}
                </div>
                <CardTitle className="text-base font-semibold line-clamp-2">
                  {item.title}
                </CardTitle>
                <CardDescription className="line-clamp-2 text-xs">
                  {item.description || 'Không có mô tả chi tiết.'}
                </CardDescription>
              </CardHeader>

              <CardContent className="pt-0">
                <div className="flex items-center justify-between text-xs text-muted-foreground border-t pt-3 mb-3">
                  <span className="flex items-center gap-1 font-medium text-foreground">
                    <User className="size-3.5" />
                    {item.contributor.fullName}
                  </span>
                  <span>{new Date(item.createdAt).toLocaleDateString('vi-VN')}</span>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs"
                    onClick={() => {
                      setSelectedContribution(item);
                      setReviewNote(item.reviewNote ?? '');
                    }}
                  >
                    <Eye className="size-3.5 mr-1.5" />
                    {tUi('auto-270-xem-xu-ly')}</Button>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {items.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            <ShieldCheck className="size-12 mx-auto mb-3 opacity-30 text-primary" />
            <p className="text-sm font-medium">{tUi('auto-078-hien-khong-co-hoc-lieu-nao-trong-muc-nay')}</p>
          </div>
        )}
      </div>

      {/* MODAL XỬ LÝ HỌC LIỆU */}
      <Dialog open={Boolean(selectedContribution)} onOpenChange={(open) => !open && setSelectedContribution(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              {tUi('auto-284-xu-ly-duyet')}{' '}{selectedContribution?.title}
            </DialogTitle>
            <DialogDescription>
              {tUi('auto-320-dong-gop-boi')}{' '}<strong>{selectedContribution?.contributor.fullName}</strong> {tUi('auto-287-cho-mon')}{' '}{selectedContribution?.courseName}
            </DialogDescription>
          </DialogHeader>

          {selectedContribution && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-lg bg-muted/40 text-xs space-y-1.5">
                <p className="text-muted-foreground">{tUi('auto-141-mo-ta-tai-lieu')}</p>
                <p className="text-foreground">{selectedContribution.description || 'Không có mô tả.'}</p>
                {selectedContribution.fileUrl && (
                  <p className="text-primary font-medium truncate pt-1">
                    {tUi('auto-121-lien-ket-tep')}{' '}<a href={selectedContribution.fileUrl} target="_blank" rel="noreferrer" className="underline">{selectedContribution.fileUrl}</a>
                  </p>
                )}
              </div>

              {/* CẢNH BÁO TỰ DUYỆT BỊ CHẶN (YÊU CẦU 4) */}
              {isSelfContributor && (
                <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-start gap-2">
                  <ShieldAlert className="size-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">{t('selfReviewBlocked')}</p>
                    <p className="opacity-90">{tUi('auto-093-he-thong-bao-dam-tinh-minh-bach-bang-cach-')}</p>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="review-note-input" className="text-xs font-medium">
                  {tUi('auto-064-ghi-chu-phan-hoi-ly-do-tuy-chon-khi-duyet-')}</label>
                <Textarea
                  id="review-note-input"
                  placeholder={t('notePlaceholder')}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  rows={3}
                  className="resize-none text-xs"
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedContribution(null)}
            >
              {tUi('auto-319-dong')}</Button>

            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                if (!reviewNote.trim()) {
                  toast.warning('Vui lòng ghi rõ lý do từ chối vào ô ghi chú.');
                  return;
                }
                setRejectConfirmOpen(true);
              }}
              disabled={rejectMutation.isPending}
              className="gap-1.5"
            >
              <XCircle className="size-4" />
              {t('reject')}
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => setApproveConfirmOpen(true)}
                    disabled={isSelfContributor || approveMutation.isPending}
                    className="gap-1.5"
                  >
                    <CheckCircle2 className="size-4" />
                    {t('approve')}
                  </Button>
                </span>
              </TooltipTrigger>
              {isSelfContributor && (
                <TooltipContent side="top">
                  {t('selfReviewBlocked')}
                </TooltipContent>
              )}
            </Tooltip>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HỘP THOẠI XÁC NHẬN DUYỆT (CONFIRM DIALOG #31) */}
      <ConfirmDialog
        open={approveConfirmOpen}
        onOpenChange={setApproveConfirmOpen}
        title={tUi('auto-058-duyet-tai-lieu-dong-gop')}
        description={tUi('auto-096-hoc-lieu-se-duoc-xuat-ban-cong-khai-len-th')}
        onConfirm={() => {
          if (selectedContribution) {
            approveMutation.mutate(selectedContribution.id);
          }
        }}
        confirmLabel={tUi('auto-276-xac-nhan-duyet')}
        cancelLabel={tUi('auto-101-huy')}
        loading={approveMutation.isPending}
      />

      {/* HỘP THOẠI XÁC NHẬN TỪ CHỐI (CONFIRM DIALOG #32) */}
      <ConfirmDialog
        open={rejectConfirmOpen}
        onOpenChange={setRejectConfirmOpen}
        title={tUi('auto-265-tu-choi-tai-lieu-dong-gop')}
        description={tUi('auto-233-tai-lieu-se-khong-duoc-xuat-ban-len-thu-vi')}
        onConfirm={() => {
          if (selectedContribution) {
            rejectMutation.mutate({
              id: selectedContribution.id,
              note: reviewNote.trim(),
            });
          }
        }}
        confirmLabel={tUi('auto-263-tu-choi')}
        cancelLabel={tUi('auto-101-huy')}
        destructive
        loading={rejectMutation.isPending}
      />
    </div>
  );
}
