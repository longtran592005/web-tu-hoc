'use client';

import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Layers,
  Code2,
  HelpCircle,
  FileText,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  History,
  Send,
  Eye,
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle,
  Video,
  Search,
  Filter,
  Save,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import {
  curriculumEditorService,
  type CurriculumModuleSummary,
  type CurriculumEditorData,
  type CurriculumEditorWeek,
  type CurriculumEditorItem,
  type CurriculumVersionHistoryItem,
  type LibrarySearchResult,
  type BankSearchResult,
} from '@/services/curriculum-editor.service';

interface CurriculumEditorProps {
  role: 'admin' | 'teacher';
  initialModuleCode?: string;
}

const DAY_NAMES: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

export function CurriculumEditor({ role, initialModuleCode }: CurriculumEditorProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [selectedModuleCode, setSelectedModuleCode] = useState<string>(initialModuleCode || 'FND-01');

  // Modals state
  const [libraryDialogOpen, setLibraryDialogOpen] = useState<boolean>(false);
  const [bankDialogOpen, setBankDialogOpen] = useState<boolean>(false);
  const [publishDialogOpen, setPublishDialogOpen] = useState<boolean>(false);
  const [historyDialogOpen, setHistoryDialogOpen] = useState<boolean>(false);
  const [targetWeekForAdd, setTargetWeekForAdd] = useState<number>(1);

  // Search states for modals
  const [libraryQuery, setLibraryQuery] = useState<string>('');
  const [libraryKind, setLibraryKind] = useState<string>('all');
  const [bankQuery, setBankQuery] = useState<string>('');
  const [bankType, setBankType] = useState<string>('code_problem');
  const [bankDifficulty, setBankDifficulty] = useState<string>('all');
  const [changelog, setChangelog] = useState<string>('');

  // 1. Fetch modules list
  const { data: modules = [], isLoading: modulesLoading } = useQuery({
    queryKey: ['curriculum-editor-modules'],
    queryFn: () => curriculumEditorService.listModules(),
  });

  // Filter modules by role
  const availableModules = useMemo(() => {
    if (role === 'admin') return modules;
    return modules.filter((m) => m.teacherAllowed);
  }, [modules, role]);

  // Set default module once available
  React.useEffect(() => {
    if (availableModules.length > 0) {
      const exists = availableModules.some((m) => m.code.toUpperCase() === selectedModuleCode.toUpperCase());
      if (!exists) {
        setSelectedModuleCode(availableModules[0].code);
      }
    }
  }, [availableModules, selectedModuleCode]);

  // 2. Fetch module editor structure
  const {
    data: editorData,
    isLoading: editorLoading,
    error: editorError,
    refetch: refetchEditor,
  } = useQuery({
    queryKey: ['curriculum-editor-data', selectedModuleCode],
    queryFn: () => curriculumEditorService.getModuleEditor(selectedModuleCode),
    enabled: Boolean(selectedModuleCode),
    retry: 1,
  });

  // 3. Search Library Query
  const { data: libraryResults = [], isLoading: libraryLoading } = useQuery({
    queryKey: ['curriculum-library-search', selectedModuleCode, libraryQuery, libraryKind],
    queryFn: () =>
      curriculumEditorService.searchLibrary({
        moduleCode: selectedModuleCode,
        query: libraryQuery.trim() || undefined,
        kind: libraryKind === 'all' ? undefined : libraryKind,
      }),
    enabled: libraryDialogOpen,
  });

  // 4. Search Bank Query
  const { data: bankResults = [], isLoading: bankLoading } = useQuery({
    queryKey: ['curriculum-bank-search', selectedModuleCode, bankQuery, bankType, bankDifficulty],
    queryFn: () =>
      curriculumEditorService.searchBank({
        moduleCode: selectedModuleCode,
        query: bankQuery.trim() || undefined,
        type: bankType === 'all' ? undefined : bankType,
        difficulty: bankDifficulty === 'all' ? undefined : bankDifficulty,
      }),
    enabled: bankDialogOpen,
  });

  // 5. Version History Query
  const { data: versions = [], isLoading: versionsLoading, refetch: refetchVersions } = useQuery({
    queryKey: ['curriculum-versions', selectedModuleCode],
    queryFn: () => curriculumEditorService.getVersions(selectedModuleCode),
    enabled: historyDialogOpen,
  });

  // Mutations
  const createItemMutation = useMutation({
    mutationFn: (payload: {
      weekNumber: number;
      blockType: 'learning' | 'practice';
      itemType: string;
      itemId: string;
      title: string;
      dueDayOfWeek?: number;
      estimatedMinutes?: number;
      isRequired?: boolean;
      customMetadata?: Record<string, any>;
    }) => curriculumEditorService.createItem(selectedModuleCode, payload),
    onSuccess: (newItem) => {
      toast.success(`Đã thêm mục "${newItem.title}" vào tuần ${newItem.customMetadata?.week_number || targetWeekForAdd}`);
      queryClient.invalidateQueries({ queryKey: ['curriculum-editor-data', selectedModuleCode] });
      setLibraryDialogOpen(false);
      setBankDialogOpen(false);
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể thêm mục vào lộ trình');
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload: any }) =>
      curriculumEditorService.updateItem(selectedModuleCode, itemId, payload),
    onSuccess: () => {
      toast.success('Đã cập nhật cấu hình mục');
      queryClient.invalidateQueries({ queryKey: ['curriculum-editor-data', selectedModuleCode] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể cập nhật mục');
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: (itemId: string) => curriculumEditorService.deleteItem(selectedModuleCode, itemId),
    onSuccess: () => {
      toast.success('Đã xóa mục khỏi lộ trình');
      queryClient.invalidateQueries({ queryKey: ['curriculum-editor-data', selectedModuleCode] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể xóa mục');
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (items: Array<{ id: string; ord: number; blockType: string; weekNumber: number }>) =>
      curriculumEditorService.reorderItems(selectedModuleCode, items),
    onSuccess: () => {
      toast.success('Đã lưu thứ tự mục học');
      queryClient.invalidateQueries({ queryKey: ['curriculum-editor-data', selectedModuleCode] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể cập nhật thứ tự');
    },
  });

  const publishMutation = useMutation({
    mutationFn: (changelogText: string) => curriculumEditorService.publishVersion(selectedModuleCode, changelogText),
    onSuccess: (res) => {
      toast.success(`Đã xuất bản phiên bản v${res.versionNumber} thành công!`);
      setPublishDialogOpen(false);
      setChangelog('');
      queryClient.invalidateQueries({ queryKey: ['curriculum-editor-data', selectedModuleCode] });
      queryClient.invalidateQueries({ queryKey: ['curriculum-editor-modules'] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Lỗi khi xuất bản phiên bản');
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: (versionId: string) => curriculumEditorService.rollbackVersion(selectedModuleCode, versionId),
    onSuccess: (res) => {
      toast.success(`Đã khôi phục thành công về phiên bản v${res.versionNumber}!`);
      setHistoryDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ['curriculum-editor-data', selectedModuleCode] });
      queryClient.invalidateQueries({ queryKey: ['curriculum-editor-modules'] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Lỗi khi khôi phục phiên bản');
    },
  });

  // Reorder Item helper
  const handleMoveItem = (
    weekNumber: number,
    blockType: 'learning' | 'practice',
    itemIndex: number,
    direction: 'up' | 'down'
  ) => {
    if (!editorData) return;
    const week = editorData.weeks.find((w) => w.weekNumber === weekNumber);
    if (!week) return;

    const list = blockType === 'learning' ? [...week.learning] : [...week.practice];
    const targetIndex = direction === 'up' ? itemIndex - 1 : itemIndex + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    // Swap
    const temp = list[itemIndex];
    list[itemIndex] = list[targetIndex];
    list[targetIndex] = temp;

    // Create payload
    const itemsPayload = list.map((item, idx) => ({
      id: item.id,
      ord: idx + 1,
      blockType,
      weekNumber,
    }));

    reorderMutation.mutate(itemsPayload);
  };

  // Move between blocks helper
  const handleSwitchBlock = (item: CurriculumEditorItem, weekNumber: number) => {
    const newBlock = item.blockType === 'learning' ? 'practice' : 'learning';
    updateItemMutation.mutate({
      itemId: item.id,
      payload: {
        blockType: newBlock,
        ord: 99,
        weekNumber,
      },
    });
  };

  const canEdit =
    role === 'admin' ||
    Boolean((editorData as any)?.canEdit ?? (editorData as any)?.module?.canEdit);

  // Check teacher permission error
  const isUnauthorizedTeacher =
    role === 'teacher' &&
    (((editorError as any)?.status === 403) ||
      !canEdit ||
      (availableModules.length > 0 && !availableModules.some((m) => m.code === selectedModuleCode)));

  return (
    <div className="space-y-6">
      {/* Top Header Bar */}
      <Card className="border-primary/20 shadow-sm bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs font-semibold px-2">
                {role === 'admin' ? 'Quản trị viên' : 'Giảng viên'}
              </Badge>
              <Badge className="bg-primary/10 text-primary border-primary/30 text-xs">
                v{editorData?.module?.activeVersion || 1}
              </Badge>
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                Quản lý lộ trình học tập
              </h1>
            </div>
            <p className="text-xs text-muted-foreground">
              Tùy chỉnh nội dung tuần học: gắn video/giáo trình từ Thư viện và bài tập từ Ngân hàng thực hành.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Module selector dropdown */}
            <div className="w-56">
              <Select
                value={selectedModuleCode}
                onValueChange={(val) => setSelectedModuleCode(val)}
                disabled={modulesLoading || availableModules.length === 0}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Chọn học phần..." />
                </SelectTrigger>
                <SelectContent>
                  {availableModules.map((m) => (
                    <SelectItem key={m.code} value={m.code} className="text-xs">
                      {m.code} - {m.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Action Buttons */}
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs gap-1.5"
              onClick={() => toast.success('Đã lưu nháp cấu trúc lộ trình')}
              disabled={isUnauthorizedTeacher || !canEdit}
            >
              <Save className="h-3.5 w-3.5 text-blue-500" />
              Lưu nháp
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs gap-1.5"
              onClick={() => setHistoryDialogOpen(true)}
              disabled={isUnauthorizedTeacher}
            >
              <History className="h-3.5 w-3.5 text-purple-500" />
              Lịch sử phiên bản
            </Button>

            <Button
              size="sm"
              className="h-9 text-xs gap-1.5 bg-primary text-primary-foreground"
              onClick={() => setPublishDialogOpen(true)}
              disabled={isUnauthorizedTeacher || !canEdit}
            >
              <Send className="h-3.5 w-3.5" />
              Xuất bản phiên bản
            </Button>

            <Button
              variant="secondary"
              size="sm"
              className="h-9 text-xs gap-1.5"
              onClick={() => router.push(`/weeks/1`)}
            >
              <Eye className="h-3.5 w-3.5" />
              Xem trước sinh viên
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Unauthorized Teacher Alert */}
      {isUnauthorizedTeacher ? (
        <Card className="border-amber-500/30 bg-amber-500/5 py-8 text-center" data-testid="teacher-unauthorized-card">
          <CardContent className="space-y-4 max-w-md mx-auto">
            <AlertCircle className="h-10 w-10 text-amber-500 mx-auto" />
            <h3 className="text-base font-bold text-foreground">Bạn không phụ trách học phần này</h3>
            <p className="text-xs text-muted-foreground">
              Giảng viên chỉ có quyền chỉnh sửa và xuất bản lộ trình cho các học phần được phân công giảng dạy.
            </p>
            {availableModules.length > 0 ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelectedModuleCode(availableModules[0].code)}
                className="gap-2 text-xs"
              >
                Quay lại học phần được phân công: {availableModules[0].code}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground italic">Hiện bạn chưa được phân công học phần nào.</p>
            )}
          </CardContent>
        </Card>
      ) : editorLoading ? (
        <div className="space-y-4 py-8">
          <div className="h-12 w-1/3 bg-muted animate-pulse rounded-lg" />
          <div className="h-64 bg-muted/50 animate-pulse rounded-xl" />
        </div>
      ) : editorData ? (
        <div className="space-y-6">
          {/* Week Cards List */}
          {editorData.weeks.map((week) => {
            const learningMinutes = week.learning.reduce((sum, item) => sum + (item.estimatedMinutes || 30), 0);
            const practiceMinutes = week.practice.reduce((sum, item) => sum + (item.estimatedMinutes || 30), 0);
            const totalHours = ((learningMinutes + practiceMinutes) / 60).toFixed(1);

            return (
              <Card key={week.weekNumber} className="border-border/80 shadow-sm" data-testid={`week-card-${week.weekNumber}`}>
                <CardHeader className="py-3 px-4 sm:px-6 bg-muted/20 border-b flex flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" className="font-bold text-xs bg-background">
                      Tuần {week.weekNumber}
                    </Badge>
                    <h3 className="text-sm font-bold text-foreground">{week.title}</h3>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <Badge variant="secondary" className="text-[11px] font-normal gap-1">
                      <Clock className="h-3 w-3 text-muted-foreground" /> {totalHours} giờ học
                    </Badge>
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      {week.learning.length + week.practice.length} mục
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* BLOCK 1: HỌC (Learning) */}
                  <div
                    className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/[0.03] space-y-4"
                    data-testid={`block-learning-week-${week.weekNumber}`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-blue-500/20 pb-2">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                          KHỐI HỌC (Bài giảng, video, tài liệu)
                        </h4>
                        <Badge variant="outline" className="text-[10px] bg-blue-500/10 text-blue-600 border-blue-500/20">
                          {week.learning.length} mục ({learningMinutes}m)
                        </Badge>
                      </div>

                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] gap-1 border-blue-500/30 text-blue-600 hover:bg-blue-500/10"
                        onClick={() => {
                          setTargetWeekForAdd(week.weekNumber);
                          setLibraryDialogOpen(true);
                        }}
                      >
                        <Plus className="h-3 w-3" />
                        Thêm từ Thư viện
                      </Button>
                    </div>

                    {week.learning.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center italic">
                        Chưa có học liệu trong tuần này. Bấm &quot;Thêm từ Thư viện&quot; để gắn bài giảng.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {week.learning.map((item, idx) => (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-lg border bg-background/80 hover:border-blue-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <Badge variant="outline" className="text-[9px] font-bold">
                                  {item.itemType === 'video' ? '🎥 Video' : item.itemType === 'textbook' ? '📚 Giáo trình' : '📖 Bài đọc'}
                                </Badge>
                                <span className="font-semibold text-foreground text-xs">{item.title}</span>
                              </div>

                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-muted-foreground" />
                                  Hạn: {DAY_NAMES[item.dueDayOfWeek] || `Thứ ${item.dueDayOfWeek}`}
                                </span>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-muted-foreground" />
                                  {item.estimatedMinutes} phút
                                </span>
                                <span>•</span>
                                <Badge
                                  variant="secondary"
                                  className={`text-[9px] py-0 px-1 font-normal ${item.isRequired ? 'text-primary' : 'text-muted-foreground'}`}
                                >
                                  {item.isRequired ? 'Bắt buộc' : 'Tự chọn'}
                                </Badge>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                              {/* Order controls */}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0"
                                disabled={idx === 0 || reorderMutation.isPending}
                                onClick={() => handleMoveItem(week.weekNumber, 'learning', idx, 'up')}
                                title="Di chuyển lên"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0"
                                disabled={idx === week.learning.length - 1 || reorderMutation.isPending}
                                onClick={() => handleMoveItem(week.weekNumber, 'learning', idx, 'down')}
                                title="Di chuyển xuống"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 text-[10px] px-1 text-muted-foreground hover:text-purple-600"
                                onClick={() => handleSwitchBlock(item, week.weekNumber)}
                                title="Chuyển sang khối Thực hành"
                              >
                                Sang Thực hành
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-500/10"
                                onClick={() => deleteItemMutation.mutate(item.id)}
                                title="Xóa khỏi tuần"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* BLOCK 2: ÔN TẬP & THỰC HÀNH (Practice) */}
                  <div
                    className="p-4 rounded-xl border border-purple-500/30 bg-purple-500/[0.03] space-y-4"
                    data-testid={`block-practice-week-${week.weekNumber}`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-purple-500/20 pb-2">
                      <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                        <h4 className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                          KHỐI ÔN TẬP & THỰC HÀNH
                        </h4>
                        <Badge variant="outline" className="text-[10px] bg-purple-500/10 text-purple-600 border-purple-500/20">
                          {week.practice.length} mục ({practiceMinutes}m)
                        </Badge>
                      </div>

                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] gap-1 border-purple-500/30 text-purple-600 hover:bg-purple-500/10"
                        onClick={() => {
                          setTargetWeekForAdd(week.weekNumber);
                          setBankDialogOpen(true);
                        }}
                      >
                        <Plus className="h-3 w-3" />
                        Thêm bài tập
                      </Button>
                    </div>

                    {week.practice.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center italic">
                        Chưa có bài tập trong tuần này. Bấm &quot;Thêm bài tập&quot; để gắn LeetCode/Trắc nghiệm.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {week.practice.map((item, idx) => (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-lg border bg-background/80 hover:border-purple-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {item.itemType === 'code_problem' || item.itemType === 'code' ? (
                                  <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[9px] font-bold gap-1">
                                    <Code2 className="h-2.5 w-2.5" /> LeetCode
                                  </Badge>
                                ) : item.itemType === 'quiz' ? (
                                  <Badge className="bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30 text-[9px] font-bold gap-1">
                                    <HelpCircle className="h-2.5 w-2.5" /> Trắc nghiệm
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[9px] font-bold">
                                    {item.itemType}
                                  </Badge>
                                )}

                                {item.customMetadata?.difficulty && (
                                  <Badge
                                    variant="secondary"
                                    className={`text-[9px] py-0 px-1 font-bold ${
                                      item.customMetadata.difficulty === 'easy'
                                        ? 'text-emerald-600 bg-emerald-500/10'
                                        : item.customMetadata.difficulty === 'hard'
                                        ? 'text-rose-600 bg-rose-500/10'
                                        : 'text-amber-600 bg-amber-500/10'
                                    }`}
                                  >
                                    {item.customMetadata.difficulty === 'easy'
                                      ? 'Dễ'
                                      : item.customMetadata.difficulty === 'hard'
                                      ? 'Khó'
                                      : 'Trung bình'}
                                  </Badge>
                                )}

                                <span className="font-semibold text-foreground text-xs">{item.title}</span>
                              </div>

                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-muted-foreground" />
                                  Hạn: {DAY_NAMES[item.dueDayOfWeek] || `Thứ ${item.dueDayOfWeek}`}
                                </span>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-muted-foreground" />
                                  {item.estimatedMinutes} phút
                                </span>
                                <span>•</span>
                                <Badge
                                  variant="secondary"
                                  className={`text-[9px] py-0 px-1 font-normal ${item.isRequired ? 'text-primary' : 'text-muted-foreground'}`}
                                >
                                  {item.isRequired ? 'Bắt buộc' : 'Tự chọn'}
                                </Badge>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                              {/* Order controls */}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0"
                                disabled={idx === 0 || reorderMutation.isPending}
                                onClick={() => handleMoveItem(week.weekNumber, 'practice', idx, 'up')}
                                title="Di chuyển lên"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0"
                                disabled={idx === week.practice.length - 1 || reorderMutation.isPending}
                                onClick={() => handleMoveItem(week.weekNumber, 'practice', idx, 'down')}
                                title="Di chuyển xuống"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 text-[10px] px-1 text-muted-foreground hover:text-blue-600"
                                onClick={() => handleSwitchBlock(item, week.weekNumber)}
                                title="Chuyển sang khối Học"
                              >
                                Sang Học
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-500/10"
                                onClick={() => deleteItemMutation.mutate(item.id)}
                                title="Xóa khỏi tuần"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}

      {/* MODAL 1: Thêm từ Thư viện học tập */}
      <Dialog open={libraryDialogOpen} onOpenChange={setLibraryDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2 text-primary">
              <BookOpen className="h-4 w-4" />
              Thêm học liệu vào Tuần {targetWeekForAdd}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tìm kiếm các bài giảng video YouTube và chương giáo trình đã được kiểm duyệt (verified) trong hệ thống.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2 py-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Tìm tiêu đề bài giảng, video, giáo trình..."
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Select value={libraryKind} onValueChange={setLibraryKind}>
              <SelectTrigger className="w-36 h-9 text-xs">
                <SelectValue placeholder="Loại học liệu" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">Tất cả loại</SelectItem>
                <SelectItem value="video" className="text-xs">Video bài giảng</SelectItem>
                <SelectItem value="textbook" className="text-xs">Giáo trình & tài liệu</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[300px]">
            {libraryLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Đang tìm kiếm học liệu...</div>
            ) : libraryResults.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Không tìm thấy học liệu phù hợp trong thư viện.
              </div>
            ) : (
              libraryResults.map((unit) => (
                <div
                  key={unit.id}
                  className="p-3 rounded-lg border bg-card hover:border-primary/50 transition-all flex items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-[10px] font-bold">
                        {unit.kind === 'video' ? '🎥 Video' : '📚 Giáo trình'}
                      </Badge>
                      <span className="font-semibold text-foreground text-xs">{unit.title}</span>
                      {unit.verified && (
                        <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[9px] py-0 px-1">
                          Verified
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Thuộc bộ: <span className="font-medium">{unit.setTitle}</span>
                      {unit.durationSeconds > 0 && ` • ${Math.round(unit.durationSeconds / 60)} phút`}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    className="h-7 text-xs px-2.5 shrink-0"
                    disabled={createItemMutation.isPending}
                    onClick={() =>
                      createItemMutation.mutate({
                        weekNumber: targetWeekForAdd,
                        blockType: 'learning',
                        itemType: unit.kind,
                        itemId: unit.id,
                        title: unit.title,
                        dueDayOfWeek: 5,
                        estimatedMinutes: unit.durationSeconds ? Math.max(15, Math.round(unit.durationSeconds / 60)) : 30,
                        isRequired: true,
                        customMetadata: {
                          locator: unit.locator,
                          setId: unit.setId,
                          setTitle: unit.setTitle,
                        },
                      })
                    }
                  >
                    Gắn vào Tuần {targetWeekForAdd}
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: Thêm bài tập từ Ngân hàng */}
      <Dialog open={bankDialogOpen} onOpenChange={setBankDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2 text-primary">
              <Layers className="h-4 w-4" />
              Thêm bài tập vào Tuần {targetWeekForAdd}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Chọn bài tập từ ngân hàng thực hành: bài tập lập trình kiểu LeetCode, trắc nghiệm, flashcard, tự luận.
            </DialogDescription>
          </DialogHeader>

          <Tabs value={bankType} onValueChange={setBankType} className="w-full">
            <TabsList className="grid grid-cols-4 h-9">
              <TabsTrigger value="code_problem" className="text-xs gap-1">
                <Code2 className="h-3 w-3" /> Luyện code
              </TabsTrigger>
              <TabsTrigger value="quiz" className="text-xs gap-1">
                <HelpCircle className="h-3 w-3" /> Trắc nghiệm
              </TabsTrigger>
              <TabsTrigger value="flashcard" className="text-xs gap-1">
                <Layers className="h-3 w-3" /> Flashcard
              </TabsTrigger>
              <TabsTrigger value="essay" className="text-xs gap-1">
                <FileText className="h-3 w-3" /> Tự luận
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2 py-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Tìm tiêu đề bài tập..."
                value={bankQuery}
                onChange={(e) => setBankQuery(e.target.value)}
                className="pl-8 h-9 text-xs"
              />
            </div>
            {bankType === 'code_problem' && (
              <Select value={bankDifficulty} onValueChange={setBankDifficulty}>
                <SelectTrigger className="w-32 h-9 text-xs">
                  <SelectValue placeholder="Độ khó" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">Tất cả</SelectItem>
                  <SelectItem value="easy" className="text-xs">Dễ</SelectItem>
                  <SelectItem value="medium" className="text-xs">Trung bình</SelectItem>
                  <SelectItem value="hard" className="text-xs">Khó</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[300px]">
            {bankLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Đang tải kho bài tập...</div>
            ) : bankResults.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Không tìm thấy bài tập phù hợp trong ngân hàng.
              </div>
            ) : (
              bankResults.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border bg-card hover:border-purple-500/50 transition-all flex items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground text-xs">{item.title}</span>
                      {item.difficulty && (
                        <Badge
                          variant="secondary"
                          className={`text-[9px] py-0 px-1 font-bold ${
                            item.difficulty === 'easy'
                              ? 'text-emerald-600 bg-emerald-500/10'
                              : item.difficulty === 'hard'
                              ? 'text-rose-600 bg-rose-500/10'
                              : 'text-amber-600 bg-amber-500/10'
                          }`}
                        >
                          {item.difficulty === 'easy' ? 'Dễ' : item.difficulty === 'hard' ? 'Khó' : 'Trung bình'}
                        </Badge>
                      )}
                      {item.slug && (
                        <span className="text-[10px] font-mono text-muted-foreground">/code/{item.slug}</span>
                      )}
                    </div>
                  </div>

                  <Button
                    size="sm"
                    className="h-7 text-xs px-2.5 shrink-0 bg-purple-600 hover:bg-purple-700 text-white"
                    disabled={createItemMutation.isPending}
                    onClick={() =>
                      createItemMutation.mutate({
                        weekNumber: targetWeekForAdd,
                        blockType: 'practice',
                        itemType: item.type,
                        itemId: item.id,
                        title: item.title,
                        dueDayOfWeek: 7, // Hạn Chủ nhật
                        estimatedMinutes: item.type === 'code_problem' ? 35 : 20,
                        isRequired: true,
                        customMetadata: {
                          slug: item.slug,
                          difficulty: item.difficulty,
                        },
                      })
                    }
                  >
                    Gắn vào Tuần {targetWeekForAdd}
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: Xuất bản phiên bản */}
      <Dialog open={publishDialogOpen} onOpenChange={setPublishDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2 text-primary">
              <Send className="h-4 w-4" />
              Xuất bản phiên bản lộ trình mới
            </DialogTitle>
            <DialogDescription className="text-xs">
              Lưu snapshot toàn bộ cấu trúc tuần học hiện tại thành phiên bản chính thức để sinh viên theo học.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <label className="text-xs font-semibold text-foreground">Ghi chú thay đổi (Changelog):</label>
            <Textarea
              placeholder="Ví dụ: Bổ sung 3 bài tập LeetCode tuần 1, cập nhật video bài giảng..."
              value={changelog}
              onChange={(e) => setChangelog(e.target.value)}
              className="text-xs min-h-[90px]"
            />
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPublishDialogOpen(false)}>
              Hủy
            </Button>
            <Button
              size="sm"
              disabled={publishMutation.isPending}
              onClick={() => publishMutation.mutate(changelog.trim() || 'Cập nhật cấu trúc lộ trình')}
            >
              {publishMutation.isPending ? 'Đang xuất bản...' : 'Xác nhận xuất bản'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 4: Lịch sử phiên bản & Khôi phục */}
      <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
        <DialogContent className="max-w-xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2 text-purple-600">
              <History className="h-4 w-4" />
              Lịch sử phiên bản: {selectedModuleCode}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Xem lại danh sách các phiên bản đã xuất bản và khôi phục (rollback) khi cần thiết.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[250px]">
            {versionsLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Đang tải lịch sử...</div>
            ) : versions.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Chưa có phiên bản nào được lưu.</div>
            ) : (
              versions.map((v) => (
                <div
                  key={v.id}
                  className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    v.isActive ? 'bg-primary/5 border-primary/40' : 'bg-card'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge className={v.isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}>
                        v{v.versionNumber}
                      </Badge>
                      {v.isActive && (
                        <span className="text-[10px] font-bold text-primary flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Bản đang áp dụng
                        </span>
                      )}
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(v.publishedAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <p className="font-medium text-foreground text-xs">{v.changelog || 'Không có ghi chú'}</p>
                    <p className="text-[10px] text-muted-foreground">
                      Người xuất bản: <span className="font-semibold">{v.publishedByName}</span> • {v.totalItems} mục
                    </p>
                  </div>

                  {!v.isActive && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1 text-purple-600 hover:bg-purple-500/10 shrink-0 self-end sm:self-center"
                      disabled={rollbackMutation.isPending}
                      onClick={() => rollbackMutation.mutate(v.id)}
                    >
                      <RotateCcw className="h-3 w-3" />
                      Khôi phục bản này
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
