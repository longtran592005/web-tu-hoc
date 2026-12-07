'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileQuestion,
  HelpCircle,
  Plus,
  Sparkles,
  Trash2,
  Upload,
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { quizService } from '@/services/quiz.service';
import { parseQuestionCsv, type QuestionCsvImportResult } from '@/lib/csv-import';
import type { QuestionBank, QuestionQualityStat, QuizQuestion } from '@/types';

export function TeacherQuestionsView() {
  const tUi = useTranslations('sharedUi');
  const tNav = useTranslations('nav');
  const tQuestions = useTranslations('teacher.questions');
  const { user, initialized } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'banks' | 'ai-queue'>('banks');

  /* Mốc 7b.1: thống kê chất lượng câu hỏi */
  const [showQualityStats, setShowQualityStats] = useState(false);

  // Dialog thêm thủ công
  const [showAddManual, setShowAddManual] = useState(false);
  const [newQuestionContent, setNewQuestionContent] = useState('');
  const [newOptionA, setNewOptionA] = useState('');
  const [newOptionB, setNewOptionB] = useState('');
  const [newOptionC, setNewOptionC] = useState('');
  const [newOptionD, setNewOptionD] = useState('');
  const [correctOptionIdx, setCorrectOptionIdx] = useState(0);
  const [newExplanation, setNewExplanation] = useState('');

  // Dialog Import CSV
  const [showImportCsv, setShowImportCsv] = useState(false);
  const [csvRawText, setCsvRawText] = useState('');
  const [csvPreview, setCsvPreview] = useState<QuestionCsvImportResult | null>(null);

  // Dialog xoá ngân hàng
  const [deleteBankTarget, setDeleteBankTarget] = useState<QuestionBank | null>(null);

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  // Lấy danh sách ngân hàng câu hỏi
  const banksQuery = useQuery({
    queryKey: ['teacher', 'question-banks'],
    queryFn: () => quizService.listBanks(),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Hàng đợi duyệt câu hỏi AI sinh sẵn
  const aiQueueQuery = useQuery({
    queryKey: ['teacher', 'ai-question-queue'],
    queryFn: () => (quizService.listAiGeneratedQuestions ? quizService.listAiGeneratedQuestions() : []),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Duyệt/từ chối câu AI sinh
  const reviewAiMutation = useMutation({
    mutationFn: ({ questionId, approved }: { questionId: string; approved: boolean }) =>
      quizService.reviewAiQuestion!(questionId, approved),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'ai-question-queue'] });
      toast.success(vars.approved ? 'Đã duyệt câu hỏi AI sinh vào ngân hàng.' : 'Đã từ chối câu hỏi AI sinh.');
    },
    onError: () => toast.error('Không thể cập nhật trạng thái câu hỏi.'),
  });

  // Mốc 7b.1: thống kê tỉ lệ đúng từng câu — phát hiện câu hỏi tệ
  const qualityQuery = useQuery({
    queryKey: ['teacher', 'question-quality-stats'],
    queryFn: () => quizService.getQuestionQualityStats!(),
    enabled: Boolean(user && isTeacherOrAdmin) && showQualityStats,
  });

  // Thêm câu hỏi thủ công
  const addQuestionMutation = useMutation({
    mutationFn: (payload: Partial<QuizQuestion>) => quizService.createQuestion!(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'question-banks'] });
      toast.success('Đã thêm câu hỏi trắc nghiệm mới thành công!');
      setShowAddManual(false);
      setNewQuestionContent('');
      setNewOptionA('');
      setNewOptionB('');
      setNewOptionC('');
      setNewOptionD('');
      setNewExplanation('');
    },
    onError: () => toast.error('Không thể tạo câu hỏi.'),
  });

  // Xoá ngân hàng
  const removeBankMutation = useMutation({
    mutationFn: (bankId: string) => quizService.removeBank!(bankId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'question-banks'] });
      toast.success('Đã xóa ngân hàng câu hỏi.');
      setDeleteBankTarget(null);
    },
    onError: () => toast.error('Không thể xóa ngân hàng câu hỏi.'),
  });

  const handleParseCsv = (content: string) => {
    setCsvRawText(content);
    if (!content.trim()) {
      setCsvPreview(null);
      return;
    }
    const result = parseQuestionCsv(content);
    setCsvPreview(result);
  };

  const handleApplyCsv = () => {
    if (!csvPreview || csvPreview.imported.length === 0) {
      toast.error('Không có câu hỏi hợp lệ nào để import.');
      return;
    }
    // Import các câu hợp lệ
    csvPreview.imported.forEach((q) => {
      quizService.createQuestion!({
        content: q.content,
        options: q.options.map((opt, i) => ({ id: `opt_${i}`, label: opt, isCorrect: i === q.correctIndex })),
        explanation: q.explanation,
        createdBy: 'import',
      });
    });
    queryClient.invalidateQueries({ queryKey: ['teacher', 'question-banks'] });
    toast.success(`Đã import thành công ${csvPreview.imported.length} câu hỏi vào ngân hàng!`);
    setShowImportCsv(false);
    setCsvRawText('');
    setCsvPreview(null);
  };

  if (initialized && !isTeacherOrAdmin) {
    return <ForbiddenView />;
  }

  const banks = banksQuery.data ?? [];
  const aiQueue = aiQueueQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={tUi('auto-158-ngan-hang-cau-hoi-trac-nghiem')}
          description={tUi('auto-184-quan-ly-cau-hoi-import-csv-co-xem-truoc-ba')}
          eyebrow={tNav('sections.teacher')}
          actions={<Badge variant="outline" className="border-amber-500/50 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30">{tQuestions('simulatedBadge')}</Badge>}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Input
            placeholder={tUi('auto-237-tim-kiem-cau-hoi')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-48 h-9 text-xs"
          />

          <Button
            variant={activeTab === 'ai-queue' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab(activeTab === 'ai-queue' ? 'banks' : 'ai-queue')}
            className="h-9 text-xs gap-1.5"
          >
            <Bot className="size-3.5" />
            {tUi('auto-082-hang-doi-ai')}{aiQueue.length})
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowImportCsv(true)}
            className="gap-1.5 h-9 text-xs"
          >
            <Upload className="size-3.5" />
            Import CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowQualityStats(true)}
            className="gap-1.5 h-9 text-xs"
          >
            <AlertTriangle className="size-3.5" />
            {tUi('auto-032-chat-luong-cau-hoi')}</Button>

          <Button
            size="sm"
            onClick={() => setShowAddManual(true)}
            className="gap-1.5 h-9 text-xs"
          >
            <Plus className="size-4" />
            {tUi('auto-211-them-cau-hoi')}</Button>
        </div>
      </div>

      {activeTab === 'banks' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {banks.map((bank) => {
            // Tỷ lệ đúng (accuracyRate) từ accuracyPercent (tháng điểm 0-100)
            const accuracyRate = bank.accuracyPercent ?? 75;
            const isLowAccuracy = accuracyRate < 30;

            return (
              <Card key={bank.id} className="flex flex-col justify-between hover:border-primary/40 transition-colors">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                    <Badge variant="outline" className="text-[10px]">
                      {bank.courseName}
                    </Badge>
                    {(bank.isSample ?? true) && (
                      <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-600 dark:text-amber-400">
                        {tQuestions('sampleData')}
                      </Badge>
                    )}
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-primary">{bank.questionCount} {tUi('auto-288-cau')}</span>
                      {isLowAccuracy && (
                        <Badge variant="destructive" className="text-[10px] gap-1">
                          <AlertTriangle className="size-3" /> {tUi('auto-258-ti-le-dung-thap')}{accuracyRate}%)
                        </Badge>
                      )}
                    </div>
                  </div>
                  <CardTitle className="text-base font-semibold">{bank.title}</CardTitle>
                  <CardDescription className="line-clamp-2 text-xs">
                    {bank.description || 'Ngân hàng câu hỏi trắc nghiệm ôn tập và kiểm tra định kỳ.'}
                  </CardDescription>
                </CardHeader>

                <CardContent className="pt-0">
                  <div className="flex items-center justify-between text-xs text-muted-foreground border-t pt-3 mb-3">
                    <span>{tUi('auto-332-do-kho')}{' '}{bank.difficulty}</span>
                    <span className="font-medium text-foreground">
                      {tUi('auto-259-ti-le-dat')}{' '}{accuracyRate}%
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="flex-1 text-xs gap-1.5">
                      <FileQuestion className="size-3.5" />
                      Xem {bank.questionCount} {tUi('auto-289-cau-hoi')}</Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                      onClick={() => setDeleteBankTarget(bank)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {banks.length === 0 && (
            <div className="col-span-full py-12 text-center text-muted-foreground">
              <HelpCircle className="size-12 mx-auto mb-3 opacity-30 text-primary" />
              <p className="text-sm font-medium">{tUi('auto-025-chua-co-ngan-hang-cau-hoi-nao')}</p>
            </div>
          )}
        </div>
      ) : (
        /* HÀNG ĐỢI DUYỆT CÂU HỎI AI SINH SẴN */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              {tUi('auto-044-cau-hoi-do-ai-de-xuat-cho-duyet')}{aiQueue.length})
            </h3>
          </div>

          <div className="grid gap-3">
            {aiQueue.map((q) => (
              <Card key={q.id} className="p-4 border">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="text-[10px]">
                        {q.topic}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {tUi('auto-332-do-kho')}{' '}{q.difficulty}
                      </Badge>
                    </div>
                    <p className="font-medium text-sm text-foreground">{q.content}</p>
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground pt-1">
                      {q.options.map((opt, i) => (
                        <div
                          key={opt.id}
                          className={`p-2 rounded border ${
                            opt.isCorrect ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-medium' : 'bg-muted/30'
                          }`}
                        >
                          {String.fromCharCode(65 + i)}. {opt.label} {opt.isCorrect && '✓ (Đáp án đúng)'}
                        </div>
                      ))}
                    </div>
                    {q.explanation && (
                      <p className="text-xs text-muted-foreground bg-muted/40 p-2 rounded italic">
                        <strong>{tUi('auto-067-giai-thich')}</strong> {q.explanation}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="default"
                      className="text-xs gap-1"
                      onClick={() => reviewAiMutation.mutate({ questionId: q.id, approved: true })}
                    >
                      <CheckCircle2 className="size-3.5" />
                      {tUi('auto-057-duyet-cau-nay')}</Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs gap-1 text-destructive hover:text-destructive"
                      onClick={() => reviewAiMutation.mutate({ questionId: q.id, approved: false })}
                    >
                      <XCircle className="size-3.5" />
                      {tUi('auto-263-tu-choi')}</Button>
                  </div>
                </div>
              </Card>
            ))}

            {aiQueue.length === 0 && (
              <div className="py-12 text-center text-muted-foreground bg-muted/20 rounded-lg">
                <CheckCircle2 className="size-10 mx-auto mb-2 text-emerald-500 opacity-60" />
                <p className="text-sm font-medium">{tUi('auto-085-hang-doi-trong-tat-ca-cau-hoi-do-ai-de-xua')}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL THÊM CÂU HỎI THỦ CÔNG */}
      <Dialog open={showAddManual} onOpenChange={setShowAddManual}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">{tUi('auto-212-them-cau-hoi-trac-nghiem-moi')}</DialogTitle>
            <DialogDescription>{tUi('auto-006-bien-soan-cau-hoi-va-thiet-lap-4-phuong-an')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-medium">{tUi('auto-171-noi-dung-cau-hoi')}</Label>
              <Textarea
                placeholder={tUi('auto-167-nhap-noi-dung-cau-hoi')}
                value={newQuestionContent}
                onChange={(e) => setNewQuestionContent(e.target.value)}
                className="text-xs h-20"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-176-phuong-an-a')}{' '}{correctOptionIdx === 0 && '★ (Đúng)'}</Label>
                <Input value={newOptionA} onChange={(e) => setNewOptionA(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-177-phuong-an-b')}{' '}{correctOptionIdx === 1 && '★ (Đúng)'}</Label>
                <Input value={newOptionB} onChange={(e) => setNewOptionB(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-178-phuong-an-c')}{' '}{correctOptionIdx === 2 && '★ (Đúng)'}</Label>
                <Input value={newOptionC} onChange={(e) => setNewOptionC(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-179-phuong-an-d')}{' '}{correctOptionIdx === 3 && '★ (Đúng)'}</Label>
                <Input value={newOptionD} onChange={(e) => setNewOptionD(e.target.value)} className="h-8 text-xs" />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{tUi('auto-314-dap-an-dung')}</Label>
              <div className="flex gap-2">
                {['A', 'B', 'C', 'D'].map((letter, idx) => (
                  <Button
                    key={letter}
                    type="button"
                    variant={correctOptionIdx === idx ? 'default' : 'outline'}
                    size="sm"
                    className="flex-1 h-8 text-xs"
                    onClick={() => setCorrectOptionIdx(idx)}
                  >
                    {tUi('auto-175-phuong-an')}{' '}{letter}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">{tUi('auto-066-giai-thich-dap-an')}</Label>
              <Input
                placeholder={tUi('auto-065-giai-thich-vi-sao-phuong-an-nay-dung')}
                value={newExplanation}
                onChange={(e) => setNewExplanation(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setShowAddManual(false)}>
              {tUi('auto-101-huy')}</Button>
            <Button
              size="sm"
              disabled={!newQuestionContent.trim() || !newOptionA.trim() || !newOptionB.trim()}
              onClick={() => {
                const options = [
                  { id: 'opt_a', label: newOptionA, isCorrect: correctOptionIdx === 0 },
                  { id: 'opt_b', label: newOptionB, isCorrect: correctOptionIdx === 1 },
                  { id: 'opt_c', label: newOptionC, isCorrect: correctOptionIdx === 2 },
                  { id: 'opt_d', label: newOptionD, isCorrect: correctOptionIdx === 3 },
                ].filter((o) => o.label.trim().length > 0);

                addQuestionMutation.mutate({
                  content: newQuestionContent.trim(),
                  options,
                  explanation: newExplanation.trim(),
                  createdBy: 'teacher',
                });
              }}
            >
              {tUi('auto-124-luu-cau-hoi')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL IMPORT CSV CÓ XEM TRƯỚC VÀ BÁO DÒNG LỖI */}
      <Dialog open={showImportCsv} onOpenChange={setShowImportCsv}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">{tUi('auto-102-import-cau-hoi-trac-nghiem-tu-csv')}</DialogTitle>
            <DialogDescription>
              {tUi('auto-330-dinh-dang-courseid-chapter-content-options')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <Textarea
              placeholder={tUi('auto-341-placeholder-csv-example')}
              value={csvRawText}
              onChange={(e) => handleParseCsv(e.target.value)}
              className="font-mono text-xs h-28"
            />

            {csvPreview && (
              <div className="space-y-3 border rounded-lg p-3 bg-muted/20">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">{tUi('auto-119-ket-qua-kiem-tra-du-lieu')}</span>
                  <div className="flex gap-2">
                    <Badge variant="outline" className="text-emerald-600">
                      {tUi('auto-100-hop-le')}{' '}{csvPreview.imported.length} {tUi('auto-288-cau')}</Badge>
                    {csvPreview.errors.length > 0 && (
                      <Badge variant="destructive">{tUi('auto-129-loi')}{' '}{csvPreview.errors.length} {tUi('auto-291-dong')}</Badge>
                    )}
                  </div>
                </div>

                {/* BÁO DÒNG LỖI CHI TIẾT */}
                {csvPreview.errors.length > 0 && (
                  <div className="rounded border border-destructive/30 bg-destructive/5 p-2.5 space-y-1">
                    <p className="font-semibold text-destructive text-[11px] flex items-center gap-1">
                      <AlertTriangle className="size-3.5" /> {tUi('auto-041-cac-dong-bi-loi-trong-tep-csv')}</p>
                    <ul className="list-disc list-inside text-[11px] text-destructive/90 space-y-0.5">
                      {csvPreview.errors.map((err, i) => (
                        <li key={i}>
                          {tUi('auto-060-dong')}{' '}{err.row} {err.field ? `[trường ${err.field}]` : ''}: {err.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* XEM TRƯỚC CÂU HỢP LỆ */}
                {csvPreview.imported.length > 0 && (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    <p className="font-semibold text-muted-foreground text-[11px]">{tUi('auto-273-xem-truoc-du-lieu-hop-le')}</p>
                    {csvPreview.imported.map((item, idx) => (
                      <div key={idx} className="p-2 rounded bg-background border text-[11px]">
                        <p className="font-medium text-foreground">{idx + 1}. {item.content}</p>
                        <p className="text-muted-foreground text-[10px]">
                          {tUi('auto-180-phuong-an')}{' '}{item.options.join(' | ')} {tUi('auto-002-dung')}{' '}{item.options[item.correctIndex]})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setShowImportCsv(false)}>
              {tUi('auto-319-dong')}</Button>
            <Button
              size="sm"
              disabled={!csvPreview || csvPreview.imported.length === 0}
              onClick={handleApplyCsv}
            >
              {tUi('auto-222-tien-hanh-import')}{csvPreview?.imported.length ?? 0} {tUi('auto-290-cau')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CONFIRM DIALOG 3: XOÁ NGÂN HÀNG CÂU HỎI */}
      <ConfirmDialog
        open={Boolean(deleteBankTarget)}
        onOpenChange={(open) => { if (!open) setDeleteBankTarget(null); }}
        title={tUi('auto-279-xac-nhan-xoa-ngan-hang-cau-hoi')}
        description={`Bạn có chắc muốn xóa ngân hàng "${deleteBankTarget?.title}"? Tất cả câu hỏi trong ngân hàng này sẽ bị gỡ bỏ.`}
        confirmLabel={tUi('auto-283-xoa-ngan-hang')}
        cancelLabel={tUi('auto-101-huy')}
        destructive
        onConfirm={() => { if (deleteBankTarget) removeBankMutation.mutate(deleteBankTarget.id); }}
      />

      {/* Mốc 7b.1: DIALOG THỐNG KÊ CHẤT LƯỢNG CÂU HỎI */}
      <Dialog open={showQualityStats} onOpenChange={setShowQualityStats}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{tUi('auto-216-thong-ke-chat-luong-cau-hoi')}</DialogTitle>
            <DialogDescription>
              {tUi('auto-045-cau-nghi-ngo-te-it-nhat-8-luot-lam-nhung-t')}</DialogDescription>
          </DialogHeader>
          {qualityQuery.isLoading ? (
            <p className="py-8 text-center text-xs text-muted-foreground">{tUi('auto-305-dang-thong-ke')}</p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {(qualityQuery.data?.items ?? []).slice(0, 40).map((stat: QuestionQualityStat) => (
                <div
                  key={stat.questionId}
                  className={`flex items-start gap-3 rounded border p-2 text-xs ${
                    stat.suspectedBad ? 'border-destructive/50 bg-destructive/5' : 'border-border'
                  }`}
                >
                  <div className="flex-1 space-y-0.5">
                    <p className="font-medium line-clamp-2 text-foreground">{stat.content}</p>
                    <p className="text-muted-foreground">
                      {stat.bankName} · {stat.attempts} {tUi('auto-295-luot')}{' '}{stat.correctPercent}{tUi('auto-001-dung')}{' '}
                      {stat.createdBy === 'ai' ? 'AI sinh' : stat.createdBy === 'import' ? 'Import CSV' : 'Soạn tay'}
                      {!stat.approved && ' · chưa duyệt'}
                    </p>
                  </div>
                  {stat.suspectedBad ? (
                    <Badge variant="destructive" className="shrink-0 gap-1 text-[10px]">
                      <AlertTriangle className="size-3" /> {tUi('auto-154-nghi-ngo-qua-kho')}</Badge>
                  ) : stat.suspicion === 'too-easy' ? (
                    <Badge variant="secondary" className="shrink-0 text-[10px]">{tUi('auto-181-qua-de')}</Badge>
                  ) : (
                    <CheckCircle2 className="mt-1 size-3.5 shrink-0 text-emerald-600" />
                  )}
                </div>
              ))}
              {(qualityQuery.data?.items ?? []).length === 0 && (
                <p className="py-8 text-center text-xs text-muted-foreground">{tUi('auto-023-chua-co-du-lieu-thong-ke')}</p>
              )}
            </div>
          )}
          {qualityQuery.data?.simulatedNote && (
            <p className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-300">
              {tUi('auto-155-nguon-luot-lam')}{' '}{qualityQuery.data.simulatedNote}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setShowQualityStats(false)}>
              {tUi('auto-319-dong')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
