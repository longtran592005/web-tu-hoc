'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Cpu,
  Database,
  Eye,
  EyeOff,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Terminal,
  Trash2,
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
import { codeService } from '@/services/code.service';
import { judgeProvider } from '@/services/judge';
import type { CodeProblem, CodeProblemDetail, TestCase } from '@/types';

export function TeacherProblemsView() {
  const tUi = useTranslations('sharedUi');
  const tNav = useTranslations('nav');
  const { user, initialized } = useAuth();
  const queryClient = useQueryClient();

  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [viewProblemId, setViewProblemId] = useState<string | null>(null);

  // Dialog tạo bài mới
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newDifficulty, setNewDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [newLanguage, setNewLanguage] = useState<'c' | 'sql' | 'javascript'>('c');
  const [newStatement, setNewStatement] = useState('');
  const [newSolutionCode, setNewSolutionCode] = useState('');

  // Bộ test case đang tạo
  const [testCases, setTestCases] = useState<Array<{ input: string; expectedOutput: string; isHidden: boolean }>>([
    { input: '1 2', expectedOutput: '3', isHidden: false },
    { input: '100 200', expectedOutput: '300', isHidden: true }, // Luôn có test ẩn
  ]);

  // Dialog xóa bài code
  const [deleteTargetProblem, setDeleteTargetProblem] = useState<CodeProblem | null>(null);

  // Mốc 7b.1: chế độ sửa bài (null = tạo mới)
  const [editingProblemId, setEditingProblemId] = useState<string | null>(null);

  // Mốc 7b.1: kết quả chạy thử qua JudgeProvider (đẩy thật, có nhãn chấm thật/mô phỏng)
  const [judgeSummary, setJudgeSummary] = useState<string | null>(null);
  const [judging, setJudging] = useState(false);
  const [detailJudgeSummary, setDetailJudgeSummary] = useState<string | null>(null);
  const [detailJudging, setDetailJudging] = useState(false);

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  // Lấy danh sách bài tập code
  const problemsQuery = useQuery({
    queryKey: ['teacher', 'problems', selectedDifficulty, search],
    queryFn: () =>
      codeService.listProblems({
        difficulty: selectedDifficulty !== 'all' ? (selectedDifficulty as any) : undefined,
        search: search.trim() || undefined,
      }),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  // Lấy chi tiết bài kèm TEST ẨN VÀ LỜI GIẢI
  const detailQuery = useQuery({
    queryKey: ['teacher', 'problem-detail', viewProblemId],
    queryFn: () => codeService.getProblemForTeacher!(viewProblemId!),
    enabled: Boolean(viewProblemId && isTeacherOrAdmin && codeService.getProblemForTeacher),
  });

  // Mutation tạo bài code mới
  const createMutation = useMutation({
    mutationFn: (payload: Partial<CodeProblemDetail>) => codeService.createProblem!(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'problems'] });
      toast.success('Đã tạo bài luyện code mới thành công!');
      setShowCreateModal(false);
      setNewTitle('');
      setNewStatement('');
      setNewSolutionCode('');
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể tạo bài tập code.'),
  });

  // Mốc 7b.1: sửa bài đã lưu (bắt buộc còn ≥1 test ẩn — kiểm tra ở mock + UI)
  const updateMutation = useMutation({
    mutationFn: ({ problemId, payload }: { problemId: string; payload: Partial<CodeProblemDetail> }) =>
      codeService.updateProblem!(problemId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'problems'] });
      queryClient.invalidateQueries({ queryKey: ['teacher', 'problem-detail'] });
      toast.success('Đã cập nhật bài luyện code.');
      setShowCreateModal(false);
      setEditingProblemId(null);
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể cập nhật bài tập code.'),
  });

  // Mốc 7b.1: xóa bài (chỉ chạy sau ConfirmDialog)
  const removeProblemMutation = useMutation({
    mutationFn: (problemId: string) => codeService.removeProblem!(problemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher', 'problems'] });
      toast.success('Đã xóa bài luyện code.');
      setDeleteTargetProblem(null);
      setViewProblemId(null);
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể xóa bài luyện code.'),
  });

  const handleCreateProblem = () => {
    if (!newTitle.trim() || !newStatement.trim()) {
      toast.error('Vui lòng nhập tên bài và đề bài.');
      return;
    }
    // BẮT BUỘC KIỂM TRA PHẢI CÓ ÍT NHẤT 1 TEST CASE ẨN
    const hasHiddenTest = testCases.some((tc) => tc.isHidden);
    if (!hasHiddenTest) {
      toast.error('Bài code phải có ít nhất 1 test case ẩn (hidden) để chống gian lận.');
      return;
    }

    const payload: Partial<CodeProblemDetail> = {
      title: newTitle.trim(),
      topic: newTopic.trim() || 'Thuật toán cơ bản',
      difficulty: newDifficulty,
      languages: [newLanguage],
      statement: newStatement.trim(),
      testCases: testCases as TestCase[],
      solutionCode: newSolutionCode.trim() ? [{ language: newLanguage, code: newSolutionCode.trim() }] : [],
    };

    if (editingProblemId) {
      updateMutation.mutate({ problemId: editingProblemId, payload });
      return;
    }
    createMutation.mutate(payload);
  };

  /** Mốc 7b.1: mở form tạo mới (reset mọi trường + không ở chế độ sửa) */
  const openCreateModal = () => {
    setEditingProblemId(null);
    setNewTitle('');
    setNewTopic('');
    setNewStatement('');
    setNewSolutionCode('');
    setNewDifficulty('medium');
    setNewLanguage('c');
    setTestCases([
      { input: '1 2', expectedOutput: '3', isHidden: false },
      { input: '100 200', expectedOutput: '300', isHidden: true },
    ]);
    setJudgeSummary(null);
    setShowCreateModal(true);
  };

  /** Mốc 7b.1: nạp bài đã lưu vào form để sửa (kèm test ẩn + lời giải của giảng viên) */
  const openEditModal = (problem: CodeProblemDetail) => {
    setEditingProblemId(problem.id);
    setNewTitle(problem.title);
    setNewTopic(problem.topic);
    setNewStatement(problem.statement);
    setNewSolutionCode(problem.solutionCode?.[0]?.code ?? '');
    setNewDifficulty(problem.difficulty);
    setNewLanguage((problem.languages[0] ?? 'c') as 'c' | 'sql' | 'javascript');
    setTestCases(
      problem.testCases.map((testCase) => ({
        input: testCase.input,
        expectedOutput: testCase.expectedOutput,
        isHidden: testCase.isHidden,
      })),
    );
    setJudgeSummary(null);
    setViewProblemId(null);
    setShowCreateModal(true);
  };

  const handleTestRunJudge = async () => {
    if (!testCases.some((tc) => tc.isHidden)) {
      toast.error('Quy tắc chất lượng: Bài phải có ít nhất 1 test case ẩn.');
      return;
    }
    if (!newSolutionCode.trim()) {
      toast.error('Cần nhập mã nguồn giải mẫu (Solution Code) để chạy thử bộ test.');
      return;
    }
    setJudging(true);
    setJudgeSummary(null);
    try {
      /* Quy tắc bắt buộc ≥1 test ẩn đã kiểm ở trên; lưu bài trước (JudgeProvider tra bài theo id)
         rồi gọi tầng chấm thực tế — đúng luồng sẽ chạy trên bản lưu, không phải mô phỏng UX. */
      const created = await codeService.createProblem!({
        title: newTitle.trim() || 'Bài luyện code (chạy thử)',
        topic: newTopic.trim() || 'Thuật toán cơ bản',
        difficulty: newDifficulty,
        languages: [newLanguage],
        statement: newStatement.trim() || 'Mô tả bài toán',
        testCases: testCases.map((tc, index) => ({
          id: `tc_trial_${index}`,
          problemId: 'runtime',
          index,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          isHidden: tc.isHidden,
          weight: 1,
          timeLimitMs: 4000,
          memoryLimitMb: 256,
        })),
        solutionCode: newSolutionCode.trim() ? [{ language: newLanguage, code: newSolutionCode.trim() }] : [],
      });
      const result = await judgeProvider.submit({
        problemId: created.id,
        language: newLanguage,
        code: newSolutionCode.trim(),
        mode: 'submit',
      });
      const judgeLabel = result.simulated ? 'chấm mô phỏng (demo)' : 'chấm thật';
      setJudgeSummary(`${result.passedCount}/${result.totalCount} test đạt · ${judgeLabel}`);
      if (result.passedCount === result.totalCount) {
        toast.success(`JudgeProvider: ${result.passedCount}/${result.totalCount} test đạt (${judgeLabel}). Bài đã được lưu.`);
      } else {
        toast.warning(`JudgeProvider: chỉ ${result.passedCount}/${result.totalCount} test đạt — kiểm tra lại test case hoặc lời giải.`);
      }
      queryClient.invalidateQueries({ queryKey: ['teacher', 'problems'] });
    } catch (err: any) {
      toast.error(err?.message || 'Không thể chạy thử bộ test qua JudgeProvider.');
    } finally {
      setJudging(false);
    }
  };

  /** Mốc 7b.1: chạy thử bộ test của bài ĐÃ LƯU qua JudgeProvider (dùng lời giải mẫu của bài) */
  const handleTrialRunDetail = async () => {
    if (!detail) return;
    const language = detail.languages[0] ?? 'c';
    const solution = detail.solutionCode?.[0]?.code ?? '';
    if (!solution.trim()) {
      toast.error('Bài này chưa có lời giải mẫu (Solution Code) — hãy cập nhật rồi chạy thử.');
      return;
    }
    setDetailJudging(true);
    setDetailJudgeSummary(null);
    try {
      const result = await judgeProvider.submit({ problemId: detail.id, language, code: solution, mode: 'submit' });
      const judgeLabel = result.simulated ? 'chấm mô phỏng (demo)' : 'chấm thật';
      setDetailJudgeSummary(`${result.passedCount}/${result.totalCount} test đạt · ${judgeLabel}`);
      if (result.passedCount === result.totalCount) {
        toast.success(`JudgeProvider: ${result.passedCount}/${result.totalCount} test đạt (${judgeLabel}).`);
      } else {
        toast.warning(`JudgeProvider: chỉ ${result.passedCount}/${result.totalCount} test đạt — kiểm tra lại test case hoặc lời giải.`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Không thể chạy thử bộ test qua JudgeProvider.');
    } finally {
      setDetailJudging(false);
    }
  };

  if (initialized && !isTeacherOrAdmin) {
    return <ForbiddenView />;
  }

  if (problemsQuery.error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={tUi('auto-182-quan-ly-bai-luyen-code')}
          description={tUi('auto-206-thiet-lap-bai-tap-kiem-tra-bat-buoc-co-tes')}
          eyebrow={tNav('sections.teacher')}
        />
        <ErrorState
          title={tUi('auto-182-quan-ly-bai-luyen-code')}
          error={problemsQuery.error}
          onRetry={() => void problemsQuery.refetch()}
        />
      </div>
    );
  }

  const problems = problemsQuery.data ?? [];
  const detail = detailQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={tUi('auto-182-quan-ly-bai-luyen-code')}
          description={tUi('auto-206-thiet-lap-bai-tap-kiem-tra-bat-buoc-co-tes')}
          eyebrow={tNav('sections.teacher')}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Input
            placeholder={tUi('auto-236-tim-kiem-bai-tap')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-48 h-9 text-xs"
          />

          <Select value={selectedDifficulty} onValueChange={setSelectedDifficulty}>
            <SelectTrigger className="w-[130px] h-9 text-xs">
              <SelectValue placeholder={tUi('auto-331-do-kho')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tUi('auto-252-tat-ca-do-kho')}</SelectItem>
              <SelectItem value="easy">{tUi('auto-061-de')}</SelectItem>
              <SelectItem value="medium">{tUi('auto-226-trung-binh')}</SelectItem>
              <SelectItem value="hard">{tUi('auto-108-kho')}</SelectItem>
            </SelectContent>
          </Select>

          <Button size="sm" onClick={openCreateModal} className="gap-1.5 h-9 text-xs">
            <Plus className="size-4" />
            {tUi('auto-243-tao-bai-luyen-code')}</Button>
        </div>
      </div>

      {/* DANH SÁCH BÀI TẬP */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {problems.map((prob) => {
          const isSql = prob.languages.includes('sql');
          const isJs = prob.languages.includes('javascript');
          const isC = prob.languages.includes('c') || prob.languages.includes('cpp');

          return (
            <Card key={prob.id} className="flex flex-col justify-between hover:border-primary/40 transition-colors">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <Badge variant={prob.difficulty === 'hard' ? 'destructive' : 'secondary'} className="text-[10px]">
                      {prob.difficulty === 'easy' ? 'Dễ' : prob.difficulty === 'medium' ? 'Trung bình' : 'Khó'}
                    </Badge>

                    {/* NHÃN CHẤM THẬT / MÔ PHỎNG */}
                    {isSql && (
                      <Badge variant="outline" className="text-[10px] text-blue-600 gap-1">
                        <Database className="size-3" /> {tUi('auto-031-cham-that-sql-js')}</Badge>
                    )}
                    {isJs && (
                      <Badge variant="outline" className="text-[10px] text-emerald-600 gap-1">
                        <Cpu className="size-3" /> {tUi('auto-030-cham-that-worker')}</Badge>
                    )}
                    {isC && (
                      <Badge variant="outline" className="text-[10px] text-amber-600 gap-1">
                        <Terminal className="size-3" /> {tUi('auto-029-cham-mo-phong')}</Badge>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground">{prob.languages.join(', ')}</span>
                </div>
                <CardTitle className="text-base font-semibold">{prob.title}</CardTitle>
                <CardDescription className="line-clamp-2 text-xs">{prob.topic}</CardDescription>
              </CardHeader>

              <CardContent className="pt-0">
                <div className="flex items-center justify-between text-xs text-muted-foreground border-t pt-3 mb-3">
                  <span>{tUi('auto-259-ti-le-dat')}{' '}{prob.acceptanceRate ?? 100}%</span>
                  <span className="font-medium text-foreground">{tUi('auto-004-100-diem')}</span>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 text-xs gap-1.5"
                    onClick={() => setViewProblemId(prob.id)}
                  >
                    <Eye className="size-3.5" />
                    {tUi('auto-272-xem-test-an-loi-giai')}</Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                    onClick={() => setDeleteTargetProblem(prob)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {problems.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            <Code2 className="size-12 mx-auto mb-3 opacity-30 text-primary" />
            <p className="text-sm font-medium">{tUi('auto-115-khong-tim-thay-bai-luyen-code-nao-phu-hop')}</p>
          </div>
        )}
      </div>

      {/* MODAL TẠO BÀI LUYỆN CODE VỚI VALIDATION BẮT BUỘC ÍT NHẤT 1 TEST CASE ẨN */}
      <Dialog open={showCreateModal} onOpenChange={setShowCreateModal}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              {editingProblemId ? 'Sửa bài luyện code' : 'Tạo bài luyện code mới'}
            </DialogTitle>
            <DialogDescription>
              {tUi('auto-208-thiet-lap-de-bai-va-bo-du-lieu-kiem-thu-qu')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-220-tieu-de-bai')}</Label>
                <Input
                  placeholder={tUi('auto-269-vi-du-tinh-tong-mang-hai-chieu')}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-040-chu-de')}</Label>
                <Input
                  placeholder={tUi('auto-267-vi-du-cau-truc-du-lieu')}
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-331-do-kho')}</Label>
                <Select value={newDifficulty} onValueChange={(v: any) => setNewDifficulty(v)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="easy">{tUi('auto-061-de')}</SelectItem>
                    <SelectItem value="medium">{tUi('auto-226-trung-binh')}</SelectItem>
                    <SelectItem value="hard">{tUi('auto-108-kho')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">{tUi('auto-159-ngon-ngu-chinh')}</Label>
                <Select value={newLanguage} onValueChange={(v: any) => setNewLanguage(v)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="c">{tUi('auto-015-c-c-cham-mo-phong')}</SelectItem>
                    <SelectItem value="sql">{tUi('auto-192-sql-cham-that-sql-js')}</SelectItem>
                    <SelectItem value="javascript">{tUi('auto-103-javascript-cham-that-worker')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{tUi('auto-142-mo-ta-de-bai')}</Label>
              <Textarea
                placeholder={tUi('auto-166-nhap-mo-ta-bai-toan-dinh-dang-dau-vao-va-d')}
                value={newStatement}
                onChange={(e) => setNewStatement(e.target.value)}
                className="text-xs h-20 font-sans"
              />
            </div>

            {/* QUẢN LÝ BỘ TEST CASES */}
            <div className="space-y-2 border rounded-lg p-3 bg-muted/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-xs">{tUi('auto-012-bo-test-cases')}{testCases.length})</span>
                  {testCases.some((tc) => tc.isHidden) ? (
                    <Badge variant="outline" className="text-emerald-600 text-[10px] gap-1">
                      <CheckCircle2 className="size-3" /> {tUi('auto-324-dat-yeu-cau-co-test-an')}</Badge>
                  ) : (
                    <Badge variant="destructive" className="text-[10px] gap-1">
                      <AlertCircle className="size-3" /> {tUi('auto-009-bat-buoc-phai-co-it-nhat-1-test-an')}</Badge>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px] gap-1"
                  onClick={() =>
                    setTestCases([
                      ...testCases,
                      { input: '', expectedOutput: '', isHidden: true },
                    ])
                  }
                >
                  <Plus className="size-3" /> {tUi('auto-213-them-test')}</Button>
              </div>

              {testCases.map((tc, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center text-[11px] bg-background p-2 rounded border">
                  <span className="col-span-1 font-mono text-muted-foreground">#{idx + 1}</span>
                  <Input
                    placeholder="Input"
                    value={tc.input}
                    onChange={(e) => {
                      const updated = [...testCases];
                      updated[idx]!.input = e.target.value;
                      setTestCases(updated);
                    }}
                    className="col-span-4 h-7 text-[11px] font-mono"
                  />
                  <Input
                    placeholder="Expected Output"
                    value={tc.expectedOutput}
                    onChange={(e) => {
                      const updated = [...testCases];
                      updated[idx]!.expectedOutput = e.target.value;
                      setTestCases(updated);
                    }}
                    className="col-span-4 h-7 text-[11px] font-mono"
                  />
                  <Button
                    type="button"
                    variant={tc.isHidden ? 'default' : 'outline'}
                    size="sm"
                    className="col-span-2 h-7 text-[10px] px-1"
                    onClick={() => {
                      const updated = [...testCases];
                      updated[idx]!.isHidden = !updated[idx]!.isHidden;
                      setTestCases(updated);
                    }}
                  >
                    {tc.isHidden ? 'Test ẩn' : 'Công khai'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="col-span-1 h-7 p-0 text-destructive"
                    onClick={() => setTestCases(testCases.filter((_, i) => i !== idx))}
                  >
                    ×
                  </Button>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{tUi('auto-136-ma-nguon-giai-mau-solution-code')}</Label>
              <Textarea
                placeholder={tUi('auto-165-nhap-code-giai-mau-de-kiem-tra-bo-test')}
                value={newSolutionCode}
                onChange={(e) => setNewSolutionCode(e.target.value)}
                className="font-mono text-xs h-20"
              />
            </div>
          </div>

          <DialogFooter className="flex flex-col items-stretch gap-2 sm:justify-between w-full">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestRunJudge}
                disabled={judging}
                className="gap-1.5 text-xs text-primary"
              >
                <Play className="size-3.5" />
                {judging ? 'JudgeProvider đang chấm…' : 'Chạy thử bộ test (JudgeProvider)'}
              </Button>
              {judgeSummary && (
                <Badge variant="secondary" className="text-[10px]">{judgeSummary}</Badge>
              )}
            </div>

            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowCreateModal(false)}>
                {tUi('auto-101-huy')}</Button>
              <Button size="sm" onClick={handleCreateProblem}>
                {tUi('auto-123-luu-bai-tap')}</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL XEM TEST ẨN VÀ LỜI GIẢI DÀNH CHO GIẢNG VIÊN */}
      <Dialog open={Boolean(viewProblemId)} onOpenChange={(open) => !open && setViewProblemId(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" />
              <DialogTitle className="text-base font-semibold">
                {detail?.title ?? 'Chi tiết bài luyện code'}
              </DialogTitle>
            </div>
            <DialogDescription>
              {tUi('auto-105-khu-vuc-danh-rieng-cho-giang-vien-quan-tri')}</DialogDescription>
          </DialogHeader>

          {detail ? (
            <div className="space-y-4 py-2 text-xs">
              <div>
                <h4 className="font-semibold text-sm mb-1 text-foreground">{tUi('auto-328-de-bai')}</h4>
                <p className="text-muted-foreground leading-relaxed">{detail.statement}</p>
              </div>

              {/* BỘ TEST CASE (BAO GỒM TEST ẨN) */}
              <div>
                <h4 className="font-semibold text-sm mb-2 text-foreground flex items-center justify-between">
                  <span>{tUi('auto-013-bo-du-lieu-kiem-thu-test-cases')}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {detail.testCases?.length ?? 0} tests ({detail.testCases?.filter((t) => t.isHidden).length ?? 0} {tUi('auto-337-an')}</Badge>
                </h4>
                <div className="space-y-2">
                  {detail.testCases?.map((tc, idx) => (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-lg border ${
                        tc.isHidden ? 'bg-amber-500/5 border-amber-500/30' : 'bg-muted/30 border-border'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono mb-1">
                        <span className="font-semibold">Test #{idx + 1}</span>
                        {tc.isHidden ? (
                          <Badge variant="destructive" className="text-[10px] gap-1">
                            <EyeOff className="size-3" /> {tUi('auto-200-test-an')}</Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] gap-1">
                            <Eye className="size-3" /> {tUi('auto-047-cong-khai')}</Badge>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono mt-1.5">
                        <div className="bg-background/80 p-2 rounded border">
                          <span className="text-muted-foreground block text-[10px]">{tUi('auto-325-dau-vao-input')}</span>
                          <span className="whitespace-pre-wrap">{tc.input || '(trống)'}</span>
                        </div>
                        <div className="bg-background/80 p-2 rounded border">
                          <span className="text-muted-foreground block text-[10px]">{tUi('auto-120-ky-vong-expected-output')}</span>
                          <span className="whitespace-pre-wrap">{tc.expectedOutput}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* LỜI GIẢI THAM KHẢO & HƯỚNG TIẾP CẬN */}
              {detail.solutionCode && detail.solutionCode.length > 0 && (
                <div>
                  <h4 className="font-semibold text-sm mb-2 text-foreground flex items-center gap-1.5">
                    <Terminal className="size-4 text-primary" />
                    {tUi('auto-133-loi-giai-chuan-tham-khao-giang-vien')}</h4>
                  {detail.solutionApproach && (
                    <p className="text-muted-foreground mb-2 italic bg-muted/40 p-2.5 rounded border">
                      <strong>{tUi('auto-302-y-tuong-giai-thuat')}</strong> {detail.solutionApproach}
                    </p>
                  )}
                  {detail.solutionCode.map((sol, i) => (
                    <div key={i} className="rounded-lg border bg-neutral-950 text-neutral-100 p-3 font-mono text-[11px] overflow-x-auto">
                      <span className="text-neutral-400 block mb-1 text-[10px]">{tUi('auto-160-ngon-ngu')}{' '}{sol.language}</span>
                      <pre>{sol.code}</pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">{tUi('auto-309-dang-tai-du-lieu-bai-code')}</div>
          )}

          <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={detailJudging || !detail}
                onClick={handleTrialRunDetail}
                className="gap-1.5 text-xs text-primary"
              >
                <Play className="size-3.5" />
                {detailJudging ? 'JudgeProvider đang chấm…' : 'Chạy thử bộ test (JudgeProvider)'}
              </Button>
              {detailJudgeSummary && <Badge variant="secondary" className="text-[10px]">{detailJudgeSummary}</Badge>}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!detail}
                onClick={() => detail && openEditModal(detail)}
                className="gap-1.5 text-xs"
              >
                <Pencil className="size-3.5" />
                {tUi('auto-199-sua-bai')}</Button>
              <Button variant="outline" size="sm" onClick={() => setViewProblemId(null)}>
                {tUi('auto-319-dong')}</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CONFIRM DIALOG 4: XÓA BÀI TẬP CODE */}
      <ConfirmDialog
        open={Boolean(deleteTargetProblem)}
        onOpenChange={(open) => { if (!open) setDeleteTargetProblem(null); }}
        title={tUi('auto-278-xac-nhan-xoa-bai-tap-code')}
        description={`Bạn có chắc muốn xóa bài "${deleteTargetProblem?.title}"? Mọi bài nộp của sinh viên cho bài tập này sẽ bị xóa khỏi hệ thống.`}
        confirmLabel={tUi('auto-281-xoa-bai-tap')}
        cancelLabel={tUi('auto-101-huy')}
        destructive
        onConfirm={() => {
          if (deleteTargetProblem) {
            removeProblemMutation.mutate(deleteTargetProblem.id);
          }
        }}
      />
    </div>
  );
}
