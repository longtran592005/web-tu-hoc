'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  BookOpen,
  CheckCircle,
  Clock,
  HelpCircle,
  Inbox,
  MessageSquare,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { ForbiddenView } from '@/components/common/forbidden-view';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { aiService } from '@/services/ai.service';
import { teacherAnalyticsService } from '@/services/teacher-analytics.service';
import type { TeacherInboxItem } from '@/types';

export function TeacherInboxView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('teacher.inbox');
  const tNav = useTranslations('nav');
  const { user, initialized } = useAuth();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [saveToFaq, setSaveToFaq] = useState(false);
  const [assignTargetId, setAssignTargetId] = useState<string>('');

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  // Lấy danh sách hộp thư
  const inboxQuery = useQuery({
    queryKey: ['teacher', 'inbox', statusFilter],
    queryFn: () =>
      aiService.listTeacherInbox(
        statusFilter !== 'all' ? { status: statusFilter as any } : undefined,
      ),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // TEACH-1: danh sách giảng viên để gán xử lý chung qua /teachers/colleagues (không bị 403)
  const teachersQuery = useQuery({
    queryKey: ['teacher', 'inbox', 'colleagues'],
    queryFn: () => teacherAnalyticsService.getColleagues(),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Mốc 7b.1: gán mục hộp thư cho giảng viên khác (trạng thái chuyển sang "đang xử lý")
  const assignMutation = useMutation({
    mutationFn: (payload: { itemId: string; targetTeacherId: string; targetTeacherName: string }) =>
      aiService.assignInboxItem(payload),
    onSuccess: (item) => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'inbox'] });
      setAssignTargetId('');
      toast.success(`Đã chuyển mục này cho ${item.assignedToTeacherName ?? 'giảng viên'} xử lý.`);
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể gán cho giảng viên khác.'),
  });

  // Mốc 7b.1: đổi trạng thái (mới / đang xử lý / đã trả lời / đóng)
  const statusMutation = useMutation({
    mutationFn: (payload: { itemId: string; status: TeacherInboxItem['status'] }) =>
      aiService.updateInboxItemStatus(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'inbox'] });
      toast.success('Đã cập nhật trạng thái xử lý.');
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể đổi trạng thái.'),
  });

  // Gửi trả lời (và tuỳ chọn lưu FAQ)
  const answerMutation = useMutation({
    mutationFn: (payload: { itemId: string; answer: string; saveToFaq: boolean }) =>
      aiService.answerInboxItem(payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'inbox'] });
      toast.success(
        data.promoteToFaq
          ? 'Đã trả lời câu hỏi và lưu vào FAQ thành công! AI sẽ tự động trả lời miễn phí câu này cho các sinh viên khác.'
          : 'Đã gửi câu trả lời cho sinh viên thành công!',
      );
      setSelectedItemId(null);
      setAnswerText('');
      setSaveToFaq(false);
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể gửi câu trả lời.');
    },
  });

  if (initialized && !isTeacherOrAdmin) {
    return <ForbiddenView />;
  }

  const items = inboxQuery.data ?? [];
  const selectedItem = items.find((i) => i.id === selectedItemId);

  const handleSelect = (item: TeacherInboxItem) => {
    setSelectedItemId(item.id);
    setAnswerText(item.answer ?? '');
    setSaveToFaq(item.status === 'promoted-to-faq');
  };

  const handleSend = () => {
    if (!selectedItemId || !answerText.trim()) {
      toast.warning('Vui lòng nhập câu trả lời trước khi gửi.');
      return;
    }
    answerMutation.mutate({
      itemId: selectedItemId,
      answer: answerText.trim(),
      saveToFaq,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.teacher')}
        />

        <div className="flex items-center gap-3">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[170px]">
              <SelectValue placeholder={t('filterStatus')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('all')}</SelectItem>
              <SelectItem value="new">{t('new')}</SelectItem>
              <SelectItem value="in-progress">{tUi('auto-311-dang-xu-ly')}</SelectItem>
              <SelectItem value="answered">{t('answered')}</SelectItem>
              <SelectItem value="promoted-to-faq">{t('promotedToFaq')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* DANH SÁCH CÂU HỎI */}
        <div className="lg:col-span-5 space-y-3">
          {items.map((item) => {
            const isSelected = item.id === selectedItemId;
            const badgeMap: Record<string, React.ReactNode> = {
              new: <Badge variant="destructive">{tUi('auto-039-cho-tra-loi')}</Badge>,
              'in-progress': <Badge variant="outline" className="border-sky-500/60 text-sky-600 dark:text-sky-400">{tUi('auto-311-dang-xu-ly')}</Badge>,
              answered: <Badge variant="secondary">{tUi('auto-316-da-tra-loi')}</Badge>,
              'promoted-to-faq': <Badge variant="default" className="bg-primary/90">{tUi('auto-317-da-vao-faq')}</Badge>,
              closed: <Badge variant="secondary">{tUi('auto-318-da-dong')}</Badge>,
            };
            const badge = badgeMap[item.status] || <Badge variant="secondary">{item.status}</Badge>;

            return (
              <div
                key={item.id}
                onClick={() => handleSelect(item)}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'bg-card hover:bg-muted/50 border-border'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <User className="size-3.5" />
                    <span className="font-medium text-foreground">{item.studentName}</span>
                    <span>•</span>
                    <span>{item.courseName}</span>
                  </div>
                  {badge}
                </div>

                <p className="text-sm font-semibold line-clamp-2 text-foreground mb-2">
                  {item.question}
                </p>

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" />
                    {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                  {item.contextDocumentTitle && (
                    <span className="flex items-center gap-1 truncate max-w-[150px]">
                      <BookOpen className="size-3 shrink-0" />
                      {item.contextDocumentTitle}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {items.length === 0 && (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                <Inbox className="size-10 mx-auto mb-3 opacity-40" />
                <p>{t('empty')}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* NỘI DUNG CHI TIẾT & SOẠN CÂU TRẢ LỜI */}
        <div className="lg:col-span-7">
          {selectedItem ? (
            <Card className="sticky top-6">
              <CardHeader className="border-b pb-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-base font-semibold leading-relaxed">
                      {selectedItem.question}
                    </CardTitle>
                    <CardDescription className="flex items-center gap-2 mt-1">
                      <span>{t('fromStudent', { name: selectedItem.studentName })}</span>
                      <span>•</span>
                      <span>{t('course', { name: selectedItem.courseName })}</span>
                    </CardDescription>
                  </div>
                </div>

                {selectedItem.aiAttempt && (
                  <div className="mt-3 p-3 rounded-lg border border-amber-500/20 bg-amber-500/5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                    <p className="font-semibold flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                      <Sparkles className="size-3.5" />
                      {t('aiAttempt')}
                    </p>
                    <p className="opacity-90">{selectedItem.aiAttempt}</p>
                    {selectedItem.contextDocumentTitle && (
                      <p className="text-[11px] opacity-75">
                        {tUi('auto-234-tai-lieu-tham-chieu')}{' '}{selectedItem.contextDocumentTitle} (Trang {selectedItem.contextPage ?? 1})
                      </p>
                    )}
                  </div>
                )}
              </CardHeader>

              <CardContent className="pt-4 space-y-4">
                {/* Mốc 7b.1: gán cho giảng viên khác + đổi trạng thái xử lý */}
                <div className="grid gap-3 rounded-lg border bg-muted/40 p-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-foreground">{tUi('auto-071-gan-cho-giang-vien-khac')}</p>
                    <div className="flex gap-2">
                      <Select
                        value={assignTargetId}
                        onValueChange={setAssignTargetId}
                        disabled={assignMutation.isPending}
                      >
                        <SelectTrigger className="h-8 w-full text-xs" aria-label={tUi('auto-033-chon-giang-vien-xu-ly')}>
                          <SelectValue placeholder={tUi('auto-034-chon-giang-vien')} />
                        </SelectTrigger>
                        <SelectContent>
                          {(teachersQuery.data ?? [])
                            .filter((candidate) => candidate.id !== selectedItem.assignedToTeacherId)
                            .map((candidate) => (
                              <SelectItem key={candidate.id} value={candidate.id} className="text-xs">
                                {candidate.fullName}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 shrink-0 text-xs"
                        disabled={!assignTargetId || assignMutation.isPending}
                        onClick={() => {
                          const target = (teachersQuery.data ?? []).find(
                            (candidate) => candidate.id === assignTargetId,
                          );
                          if (selectedItemId && target) {
                            assignMutation.mutate({
                              itemId: selectedItemId,
                              targetTeacherId: target.id,
                              targetTeacherName: target.fullName,
                            });
                          }
                        }}
                      >
                        {tUi('auto-070-gan')}</Button>
                    </div>
                    {selectedItem.assignedToTeacherName && (
                      <p className="text-[11px] text-muted-foreground">
                        {tUi('auto-304-dang-phu-trach')}{' '}{selectedItem.assignedToTeacherName}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-foreground">{tUi('auto-230-trang-thai-xu-ly')}</p>
                    <Select
                      value={selectedItem.status}
                      onValueChange={(value) => {
                        if (selectedItemId) {
                          statusMutation.mutate({
                            itemId: selectedItemId,
                            status: value as TeacherInboxItem['status'],
                          });
                        }
                      }}
                      disabled={statusMutation.isPending}
                    >
                      <SelectTrigger className="h-8 w-full text-xs" aria-label={tUi('auto-230-trang-thai-xu-ly')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="new" className="text-xs">{tUi('auto-147-moi')}</SelectItem>
                        <SelectItem value="in-progress" className="text-xs">{tUi('auto-311-dang-xu-ly')}</SelectItem>
                        <SelectItem value="answered" className="text-xs">{tUi('auto-316-da-tra-loi')}</SelectItem>
                        <SelectItem value="closed" className="text-xs">{tUi('auto-318-da-dong')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="teacher-answer-input" className="text-sm font-medium">
                    {tUi('auto-046-cau-tra-loi-cua-giang-vien')}</label>
                  <Textarea
                    id="teacher-answer-input"
                    rows={6}
                    placeholder={t('answerPlaceholder')}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    className="resize-none"
                  />
                </div>

                {/* CHECKBOX LƯU VÀO FAQ (YÊU CẦU 6) */}
                <div className="flex items-start gap-3 p-3 rounded-lg border bg-muted/40">
                  <Checkbox
                    id="save-to-faq-checkbox"
                    checked={saveToFaq}
                    onCheckedChange={(checked) => setSaveToFaq(Boolean(checked))}
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <label
                      htmlFor="save-to-faq-checkbox"
                      className="text-xs font-semibold cursor-pointer text-foreground flex items-center gap-1.5"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      {t('saveToFaq')}
                    </label>
                    <p className="text-[11px] text-muted-foreground">
                      {tUi('auto-104-khi-tich-chon-cau-hoi-va-giai-dap-nay-se-t')}</p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <Button
                    onClick={handleSend}
                    disabled={answerMutation.isPending || !answerText.trim()}
                    className="gap-2"
                  >
                    <Send className="size-4" />
                    {answerMutation.isPending ? 'Đang gửi…' : t('sendAnswer')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="h-full min-h-[350px] grid place-items-center text-center p-8 text-muted-foreground">
              <div>
                <MessageSquare className="size-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm font-medium">{tUi('auto-037-chon-mot-cau-hoi-o-danh-sach-ben-trai-de-x')}</p>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
