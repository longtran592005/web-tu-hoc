'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useRouter } from '@/i18n/navigation';
import {
  BookOpen,
  Layers,
  HelpCircle,
  Code,
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Calendar,
  TrendingDown,
  ExternalLink,
  Plus,
  ShieldCheck,
  Info,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  RefreshCw,
  Video
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { curriculumService } from '@/services/curriculum.service';
import { programsService } from '@/services/programs.service';
import { LivingRoadmapBanner } from './living-roadmap-banner';
import type {
  CurriculumEnrollment,
  CurriculumWeekDetail,
  CurriculumWeekItem
} from '@/types/curriculum';

function formatVnDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function extractYouTubeId(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const m = trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  return m ? m[1] : null;
}

interface CurriculumRoadmapViewProps {
  initialEnrollmentId?: string;
  initialWeekNo?: number;
}

export function CurriculumRoadmapView({
  initialEnrollmentId,
  initialWeekNo = 1
}: CurriculumRoadmapViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeEnrollmentId, setActiveEnrollmentId] = useState<string | null>(initialEnrollmentId || null);
  const [selectedWeekNo, setSelectedWeekNo] = useState<number>(initialWeekNo);
  const [maxTracksDialogOpen, setMaxTracksDialogOpen] = useState<boolean>(false);
  const [weekLocalSourceOverrides, setWeekLocalSourceOverrides] = useState<
    Record<number, { videoSetId?: string; textbookSetId?: string }>
  >({});
  const [showAlternativeSources, setShowAlternativeSources] = useState<boolean>(true);
  const [videoPlayerUrl, setVideoPlayerUrl] = useState<{ url: string; title: string } | null>(null);

  // Fetch enrollments
  const { data: enrollments = [], isLoading: enrollmentsLoading } = useQuery({
    queryKey: ['curriculum', 'enrollments'],
    queryFn: () => curriculumService.getMyEnrollments(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // Also check CTĐT ĐHTB enrollment so CTĐT-only students aren't told they have no roadmap
  const { data: myProgram, isLoading: myProgramLoading } = useQuery({
    queryKey: ['programs', 'me'],
    queryFn: () => programsService.getMyProgram(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // Pick first active enrollment if none selected
  const currentEnrollment = useMemo(() => {
    if (!enrollments.length) return null;
    if (activeEnrollmentId) {
      return enrollments.find((e) => e.id === activeEnrollmentId) || enrollments[0];
    }
    return enrollments[0];
  }, [enrollments, activeEnrollmentId]);

  const effectiveEnrollmentId = currentEnrollment?.id;

  // Fetch week summary list for active enrollment
  const { data: weekSummaries = [], isLoading: weeksLoading } = useQuery({
    queryKey: ['curriculum', 'enrollment-weeks', effectiveEnrollmentId],
    queryFn: () => curriculumService.getEnrollmentWeeks(effectiveEnrollmentId!),
    enabled: Boolean(effectiveEnrollmentId),
  });

  // Fetch selected week detail
  const { data: weekDetail, isLoading: weekDetailLoading } = useQuery({
    queryKey: ['curriculum', 'week-detail', effectiveEnrollmentId, selectedWeekNo],
    queryFn: () => curriculumService.getEnrollmentWeekDetail(effectiveEnrollmentId!, selectedWeekNo),
    enabled: Boolean(effectiveEnrollmentId && selectedWeekNo),
  });

  // Complete item mutation
  const completeMutation = useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload?: Record<string, any> }) =>
      curriculumService.completeItem(itemId, {
        enrollmentId: effectiveEnrollmentId,
        timeSpentSeconds: 60,
        status: 'completed',
        payload: payload || { markedRead: true, sessionCompleted: true },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['curriculum'] });
      toast.success(res?.message || 'Đã hoàn thành mục học!');
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || 'Chưa đủ điều kiện hoàn thành';
      toast.error(`Chưa thể hoàn thành: ${msg}`);
    },
  });

  // Generate / Regenerate enrollment roadmap mutation
  const generateMutation = useMutation({
    mutationFn: () => curriculumService.generateEnrollment(effectiveEnrollmentId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curriculum'] });
      toast.success('Đã tái tạo lộ trình học tập thành công!');
    },
    onError: (err: any) => {
      toast.error('Lỗi khi tái tạo lộ trình: ' + (err.message || 'Lỗi mạng'));
    },
  });

  const handleAddTrackClick = () => {
    if (enrollments.length >= 2) {
      setMaxTracksDialogOpen(true);
    } else {
      router.push('/onboarding');
    }
  };

  const getItemTypeInfo = (type: CurriculumWeekItem['itemType']) => {
    switch (type) {
      case 'lecture':
      case 'reading':
        return {
          label: '1. BÀI GIẢNG / TÀI LIỆU',
          duration: '30–40 phút',
          icon: BookOpen,
          color: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20',
        };
      case 'video':
        return {
          label: '1. BÀI GIẢNG (VIDEO)',
          duration: '15–30 phút',
          icon: Video,
          color: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20',
        };
      case 'flashcard_deck':
        return {
          label: '2. FLASHCARD',
          duration: '10–15 phút',
          icon: Layers,
          color: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20',
        };
      case 'quiz':
        return {
          label: '3. TRẮC NGHIỆM',
          duration: '15–20 phút',
          icon: HelpCircle,
          color: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
        };
      case 'code':
      case 'code_problem' as any:
      case 'lab':
        return {
          label: '4. LUYỆN CODE / LAB',
          duration: '30–45 phút',
          icon: Code,
          color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
        };
      case 'essay':
        return {
          label: '5. TỰ LUẬN',
          duration: '45–60 phút',
          icon: FileText,
          color: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20',
        };
      default:
        return {
          label: 'HỌC PHẦN',
          duration: '30 phút',
          icon: BookOpen,
          color: 'bg-muted text-muted-foreground',
        };
    }
  };

  const getItemCondition = (type: CurriculumWeekItem['itemType']) => {
    switch (type) {
      case 'lecture':
      case 'reading':
        return 'Xem ≥ 50% hoặc đọc ≥ 30s hoặc bấm Xong';
      case 'video':
        return 'Xem tối thiểu 80% thời lượng video';
      case 'flashcard_deck':
        return 'Hoàn thành phiên ôn tập hoặc lật ≥ 5 thẻ';
      case 'quiz':
        return 'Điểm trắc nghiệm đạt tối thiểu 60%';
      case 'code':
      case 'code_problem' as any:
      case 'lab':
        return 'Trạng thái Accepted hoặc điểm tối thiểu 80%';
      case 'essay':
        return 'Nộp bài tự luận đầy đủ';
      default:
        return 'Hoàn thành theo yêu cầu bài học';
    }
  };

  const getItemHref = (item: CurriculumWeekItem) => {
    const fromParam = `from=roadmap&enrollmentId=${encodeURIComponent(effectiveEnrollmentId || '')}&weekNo=${selectedWeekNo}&itemId=${encodeURIComponent(item.id)}`;
    switch (item.itemType) {
      case 'lecture':
      case 'reading':
        return `/documents/${encodeURIComponent(item.refId || 'doc-1')}?${fromParam}`;
      case 'video':
        return `/video/${encodeURIComponent(item.refId || 'doc-1')}?${fromParam}`;
      case 'flashcard_deck':
        return `/flashcards?deckId=${encodeURIComponent(item.refId)}&${fromParam}`;
      case 'quiz':
        return `/quiz?quizId=${encodeURIComponent(item.refId)}&${fromParam}`;
      case 'code':
      case 'code_problem' as any:
      case 'lab': {
        const slugOrId = (item.payload as any)?.slug || (item as any).customMetadata?.slug || item.refId || 'problem-1';
        return `/code/${encodeURIComponent(slugOrId)}?${fromParam}`;
      }
      case 'essay':
        return `/essays?assignmentId=${encodeURIComponent(item.refId)}&${fromParam}`;
      default:
        return `/dashboard?${fromParam}`;
    }
  };

  // Group items by category (Learning vs Practice vs Weakness Remedy)
  const { learningItems, practiceItems, remedyItems, computedDurations } = useMemo(() => {
    if (!weekDetail) {
      return { learningItems: [], practiceItems: [], remedyItems: [], computedDurations: { learningMin: 0, practiceMin: 0, totalMin: 0, learningRatio: 0 } };
    }

    // Dynamic blocks from curriculum management (CUR-9)
    const hasDynamicBlocks = Boolean(
      weekDetail.curriculumBlocks &&
      ((weekDetail.curriculumBlocks.learning && weekDetail.curriculumBlocks.learning.length > 0) ||
       (weekDetail.curriculumBlocks.practice && weekDetail.curriculumBlocks.practice.length > 0))
    );

    const learning: CurriculumWeekItem[] = [];
    const practice: CurriculumWeekItem[] = [];
    const remedy: CurriculumWeekItem[] = [];

    let learningMin = 0;
    let practiceMin = 0;

    if (hasDynamicBlocks) {
      for (const ci of weekDetail.curriculumBlocks!.learning || []) {
        learning.push({
          id: ci.id,
          orderIndex: ci.ord,
          itemType: (ci.itemType === 'video' ? 'video' : ci.itemType === 'textbook' ? 'reading' : 'lecture') as any,
          title: ci.title,
          description: '',
          refType: ci.itemType,
          refId: ci.itemId,
          payload: { ...(ci.customMetadata || {}), dueDayOfWeek: ci.dueDayOfWeek, isRequired: ci.isRequired },
          status: ci.status === 'completed' ? 'completed' : 'not_started',
          sources: [],
        });
        learningMin += ci.estimatedMinutes || 30;
      }

      for (const ci of weekDetail.curriculumBlocks!.practice || []) {
        practice.push({
          id: ci.id,
          orderIndex: ci.ord,
          itemType: (ci.itemType === 'code_problem' ? 'code' : ci.itemType === 'quiz' ? 'quiz' : ci.itemType === 'flashcard' ? 'flashcard_deck' : 'essay') as any,
          title: ci.title,
          description: '',
          refType: ci.itemType,
          refId: ci.customMetadata?.slug || ci.itemId,
          payload: {
            ...(ci.customMetadata || {}),
            slug: ci.customMetadata?.slug,
            difficulty: ci.customMetadata?.difficulty,
            dueDayOfWeek: ci.dueDayOfWeek,
            isRequired: ci.isRequired,
          },
          status: ci.status === 'completed' ? 'completed' : 'not_started',
          sources: [],
        });
        practiceMin += ci.estimatedMinutes || 35;
      }
    } else if (weekDetail.items) {
      for (const item of weekDetail.items) {
        const isRemedy = item.payload?.is_remedy === true || item.title?.includes('Bù điểm yếu');
        if (isRemedy) {
          remedy.push(item);
          practiceMin += 20;
        } else if (['lecture', 'video', 'reading'].includes(item.itemType)) {
          learning.push(item);
          learningMin += item.itemType === 'lecture' ? 35 : 25;
        } else {
          practice.push(item);
          if (item.itemType === 'flashcard_deck') practiceMin += 15;
          else if (item.itemType === 'quiz') practiceMin += 18;
          else if (item.itemType === 'code' || item.itemType === 'lab') practiceMin += 35;
          else if (item.itemType === 'essay') practiceMin += 45;
          else practiceMin += 20;
        }
      }
    }

    const totalMin = learningMin + practiceMin;
    const learningRatio = totalMin > 0 ? learningMin / totalMin : 0;

    return {
      learningItems: learning,
      practiceItems: practice,
      remedyItems: remedy.slice(0, 2), // Max 2 remedy items
      computedDurations: {
        learningMin: weekDetail.durations?.learningMinutes ?? learningMin,
        practiceMin: weekDetail.durations?.practiceMinutes ?? practiceMin,
        totalMin: weekDetail.durations?.totalMinutes ?? totalMin,
        learningRatio: weekDetail.durations?.learningRatio ?? learningRatio,
      },
    };
  }, [weekDetail]);

  const updateModulePrefMutation = useMutation({
    mutationFn: (payload: { moduleCode: string; videoSetId?: string | null; textbookSetId?: string | null }) =>
      curriculumService.updateUserModulePreferences(effectiveEnrollmentId!, payload.moduleCode, {
        videoSetId: payload.videoSetId,
        textbookSetId: payload.textbookSetId,
      }),
    onSuccess: (_, variables) => {
      toast.success(`Đã đổi nguồn học mặc định cho môn ${variables.moduleCode}!`);
      queryClient.invalidateQueries({ queryKey: ['curriculum', 'week-detail'] });
      queryClient.invalidateQueries({ queryKey: ['curriculum-module-resources', variables.moduleCode] });
    },
    onError: () => {
      toast.error('Không thể cập nhật lựa chọn nguồn học');
    },
  });

  const currentWeekOverrides = weekLocalSourceOverrides[selectedWeekNo] || {};
  const allWeekSources = useMemo(() => {
    if (!weekDetail) return [];
    return [...(weekDetail.activeUnits || []), ...(weekDetail.alternativeSources || [])];
  }, [weekDetail]);

  const effectiveActiveVideo = useMemo(() => {
    if (!allWeekSources.length) return null;
    if (currentWeekOverrides.videoSetId) {
      const match = allWeekSources.find(
        (s) => s.kind === 'video_series' && s.setId === currentWeekOverrides.videoSetId
      );
      if (match) return match;
    }
    return (
      allWeekSources.find((s) => s.kind === 'video_series' && s.isSelected) ||
      allWeekSources.find((s) => s.kind === 'video_series') ||
      null
    );
  }, [allWeekSources, currentWeekOverrides.videoSetId]);

  const effectiveActiveTextbook = useMemo(() => {
    if (!allWeekSources.length) return null;
    if (currentWeekOverrides.textbookSetId) {
      const match = allWeekSources.find(
        (s) => s.kind !== 'video_series' && s.setId === currentWeekOverrides.textbookSetId
      );
      if (match) return match;
    }
    return (
      allWeekSources.find((s) => s.kind !== 'video_series' && s.isSelected) ||
      allWeekSources.find((s) => s.kind !== 'video_series') ||
      null
    );
  }, [allWeekSources, currentWeekOverrides.textbookSetId]);

  const effectiveAlternativeSources = useMemo(() => {
    return allWeekSources.filter((s) => s !== effectiveActiveVideo && s !== effectiveActiveTextbook);
  }, [allWeekSources, effectiveActiveVideo, effectiveActiveTextbook]);

  const hasMultiSourceResources = Boolean(effectiveActiveVideo || effectiveActiveTextbook);

  if (enrollmentsLoading || (enrollments.length === 0 && myProgramLoading)) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-10 w-64 bg-muted animate-pulse rounded-lg" />
        <div className="h-64 bg-muted/60 animate-pulse rounded-xl" />
      </div>
    );
  }

  if (enrollments.length === 0 && myProgram?.enrolled) {
    return (
      <Card className="text-center py-12">
        <CardContent className="space-y-4">
          <ShieldCheck className="h-12 w-12 text-primary mx-auto" />
          <h2 className="text-xl font-bold">Bạn đang theo lộ trình CTĐT ĐH Thái Bình</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {myProgram.enrollment?.programName || 'Chương trình đào tạo Công nghệ thông tin — ĐH Thái Bình'}
            {myProgram.enrollment?.currentSemester ? ` · Học kỳ ${myProgram.enrollment.currentSemester}` : ''}.
            Bạn có thể xem toàn bộ lộ trình CTĐT hoặc đăng ký thêm lộ trình lĩnh vực song song.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button onClick={() => router.push('/program')} className="gap-2">
              Mở Lộ trình CTĐT ĐHTB <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="outline" onClick={() => router.push('/onboarding')} className="gap-2">
              <Plus className="h-4 w-4" /> Thêm lộ trình lĩnh vực
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (enrollments.length === 0) {
    return (
      <Card className="text-center py-12">
        <CardContent className="space-y-4">
          <BookOpen className="h-12 w-12 text-muted-foreground mx-auto" />
          <h2 className="text-xl font-bold">Chưa có lộ trình học tập nào</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Hãy bắt đầu bằng cách chọn lĩnh vực mong muốn và làm bài kiểm tra đầu vào để nhận lộ trình tối ưu.
          </p>
          <Button onClick={() => router.push('/onboarding')} className="gap-2">
            Khởi tạo Lộ trình ngay <ChevronRight className="h-4 w-4" />
          </Button>
        </CardContent>
      </Card>
    );
  }

  const isSharedAndCompletedElsewhere = weekDetail?.moduleCode && currentEnrollment?.skippedModuleIds?.includes(weekDetail.moduleCode);
  const remainingWeeks = (currentEnrollment?.standardWeeks || 0) - (currentEnrollment?.savedWeeks || 0) - selectedWeekNo;
  const isDelayed = currentEnrollment && currentEnrollment.currentWeek > selectedWeekNo && remainingWeeks < 0;

  const renderItemCard = (item: CurriculumWeekItem, index: number) => {
    const typeInfo = getItemTypeInfo(item.itemType);
    const Icon = typeInfo.icon;
    const isDone = item.status === 'completed';
    const href = getItemHref(item);
    const isReady = item.refId && item.refId !== 'empty' && item.refId !== 'null';

    return (
      <Card
        key={item.id}
        className={`transition-all hover:border-primary/50 ${isDone ? 'bg-muted/20 border-emerald-500/30' : 'bg-card'
          }`}
      >
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={`p-2.5 rounded-xl border shrink-0 ${typeInfo.color}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="text-[10px] font-bold">
                  {typeInfo.label}
                </Badge>
                {item.payload?.difficulty && (
                  <Badge
                    variant="secondary"
                    className={`text-[9px] py-0 px-1 font-bold ${
                      item.payload.difficulty === 'easy'
                        ? 'text-emerald-600 bg-emerald-500/10'
                        : item.payload.difficulty === 'hard'
                        ? 'text-rose-600 bg-rose-500/10'
                        : 'text-amber-600 bg-amber-500/10'
                    }`}
                  >
                    {item.payload.difficulty === 'easy' ? 'Dễ' : item.payload.difficulty === 'hard' ? 'Khó' : 'Trung bình'}
                  </Badge>
                )}
                <Badge variant="secondary" className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {typeInfo.duration}
                </Badge>
                {isDone ? (
                  <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px] flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Đã hoàn thành
                    {item.score !== undefined && item.score !== null && ` (${item.score}%)`}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-[10px]">
                    Chưa hoàn thành
                  </Badge>
                )}
              </div>
              <h4 className="text-sm font-semibold mt-1 text-foreground">
                {item.title}
              </h4>
              <p className="text-[11px] text-muted-foreground/80 mt-0.5 flex items-center gap-1">
                <span className="font-medium text-foreground/70">Điều kiện:</span>
                <span>{getItemCondition(item.itemType)}</span>
              </p>
              {item.description && (
                <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                  {item.description}
                </p>
              )}

              {/* Verified sources only */}
              {item.sources && item.sources.filter(s => s.status === 'verified' || s.status === 'ok').length > 0 && (
                <div className="flex flex-wrap items-center gap-2 mt-1.5 pt-1">
                  <span className="text-[10px] text-muted-foreground font-medium">Nguồn chính thống:</span>
                  {item.sources
                    .filter(s => s.status === 'verified' || s.status === 'ok')
                    .map(src => (
                      <a
                        key={src.id}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-primary hover:underline flex items-center gap-1"
                      >
                        🔗 {src.title} ({src.publisher || 'Chuẩn'})
                        <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                      </a>
                    ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {!isReady ? (
              <Badge variant="outline" className="text-muted-foreground text-xs py-1 px-3 bg-muted/40 font-medium">
                Đang soạn
              </Badge>
            ) : (
              <Button
                asChild
                size="sm"
                variant={isDone ? 'outline' : 'default'}
                className="gap-1 text-xs h-8"
              >
                <Link href={href}>
                  {isDone ? 'Xem lại' : 'Vào học ngay'}
                  <ExternalLink className="h-3.5 w-3.5 ml-1" />
                </Link>
              </Button>
            )}

            {!isDone && isReady && (
              <Button
                size="sm"
                variant="ghost"
                disabled={completeMutation.isPending}
                onClick={() => {
                  let payload: Record<string, any> = { markedRead: true, sessionCompleted: true };
                  if (item.itemType === 'quiz') {
                    payload = { score: 100 };
                  } else if (item.itemType === 'code' || item.itemType === 'lab') {
                    payload = { status: 'accepted', accepted: true };
                  }
                  completeMutation.mutate({ itemId: item.id, payload });
                }}
                className="text-xs h-8 text-muted-foreground hover:text-foreground"
              >
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Xong
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <LivingRoadmapBanner enrollmentId={effectiveEnrollmentId} />
      {/* Sample Content Banner */}
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-700 dark:text-amber-400 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0" />
          <span>Nội dung mẫu do AI soạn theo chương trình chuẩn, chưa được giảng viên duyệt</span>
        </div>
        <Badge variant="outline" className="text-amber-600 dark:text-amber-300 border-amber-500/40">
          Chương trình chuẩn
        </Badge>
      </div>

      {/* Track Tabs Switcher */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {enrollments.map((enr) => {
            const isActive = enr.id === currentEnrollment?.id;
            return (
              <Button
                key={enr.id}
                variant={isActive ? 'default' : 'outline'}
                onClick={() => {
                  setActiveEnrollmentId(enr.id);
                  setSelectedWeekNo(1);
                }}
                className={`gap-2 ${isActive ? 'shadow-sm font-semibold' : ''}`}
              >
                <span className="font-mono text-xs opacity-80">[{enr.trackCode}]</span>
                <span>{enr.trackTitle}</span>
                <Badge variant={isActive ? 'secondary' : 'outline'} className="text-[10px] ml-1">
                  {enr.progressPercentage}%
                </Badge>
              </Button>
            );
          })}

          <Button
            variant="ghost"
            size="sm"
            onClick={handleAddTrackClick}
            className="text-xs text-muted-foreground hover:text-foreground gap-1"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm lĩnh vực
          </Button>
        </div>

        {currentEnrollment && (
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {currentEnrollment.weeklyHours}h / tuần
            </span>
            <span className="flex items-center gap-1 text-emerald-600 font-medium">
              <TrendingDown className="h-3.5 w-3.5" /> Rút ngắn {currentEnrollment.savedWeeks}w
            </span>
          </div>
        )}
      </div>

      {/* Track Overview Header Card */}
      {currentEnrollment && (
        <Card className="bg-card">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-xl flex items-center gap-2">
                  <span>{currentEnrollment.trackTitle}</span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {currentEnrollment.trackCode}
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  Đang xem: <strong>Tuần {selectedWeekNo}</strong> / {weekSummaries.length} tuần | Bắt đầu: {formatVnDate(currentEnrollment.startDate)}
                </CardDescription>
              </div>

              <div className="flex items-center gap-3">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={generateMutation.isPending}
                  onClick={() => generateMutation.mutate()}
                  className="gap-1.5 text-xs h-8"
                  title="Tạo lại lộ trình học tập theo thuật toán tối ưu"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${generateMutation.isPending ? 'animate-spin' : ''}`} />
                  {generateMutation.isPending ? 'Đang tạo...' : 'Tạo lại lộ trình'}
                </Button>

                <div className="text-right">
                  <span className="text-xs text-muted-foreground">Tiến độ</span>
                  <p className="text-lg font-bold text-primary">{currentEnrollment.progressPercentage}%</p>
                </div>
              </div>
            </div>

            <Progress value={currentEnrollment.progressPercentage} className="h-2 mt-3" />
          </CardHeader>

          {isDelayed && (
            <CardContent className="pt-0 pb-3">
              <Alert variant="destructive" className="py-2 text-xs">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle className="text-xs font-semibold">Cảnh báo trễ lịch học</AlertTitle>
                <AlertDescription className="text-[11px]">
                  Bạn đang chậm hơn tiến độ dự kiến so với kế hoạch {currentEnrollment.weeklyHours} giờ/tuần. Hãy dành thêm thời gian tuần này nhé!
                </AlertDescription>
              </Alert>
            </CardContent>
          )}
        </Card>
      )}

      {/* Week Selector Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
        {weekSummaries.map((w) => {
          const isSelected = w.globalWeekNo === selectedWeekNo;
          const isDone = w.status === 'completed';
          const isSkip = w.status === 'skipped' || w.isSkipped;
          return (
            <button
              key={w.globalWeekNo}
              onClick={() => setSelectedWeekNo(w.globalWeekNo)}
              className={`flex flex-col items-center justify-center min-w-[70px] py-2 px-3 rounded-lg border text-xs transition-all shrink-0 ${isSelected
                ? 'border-primary bg-primary text-primary-foreground font-semibold shadow-sm'
                : isDone
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : isSkip
                    ? 'border-muted bg-muted/40 text-muted-foreground line-through'
                    : 'border-border bg-card hover:bg-muted/50'
                }`}
            >
              <span className="text-[10px] opacity-75">Tuần</span>
              <span className="text-sm font-bold">{w.globalWeekNo}</span>
              {isDone && <CheckCircle2 className="h-3 w-3 mt-0.5 text-emerald-600" />}
            </button>
          );
        })}
      </div>

      {/* Selected Week Detail */}
      {weekDetailLoading ? (
        <div className="space-y-4 py-8">
          <div className="h-8 w-1/2 bg-muted animate-pulse rounded" />
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-20 bg-muted/60 animate-pulse rounded-xl" />
            ))}
          </div>
        </div>
      ) : weekDetail ? (
        <div className="space-y-6">
          {/* Week Info Card */}
          <Card>
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">
                      {weekDetail.moduleCode}
                    </Badge>
                    <span className="text-xs font-semibold text-muted-foreground">
                      {weekDetail.moduleTitle} (Tuần {weekDetail.weekNoInModule})
                    </span>
                    <Button asChild size="sm" variant="outline" className="h-6 px-2 text-[10px] gap-1 border-primary/30 text-primary hover:bg-primary/5">
                      <Link href={`/roadmap/${encodeURIComponent(currentEnrollment?.trackCode?.toLowerCase() || 'web')}/module/${encodeURIComponent(weekDetail.moduleCode)}`}>
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        Chọn cách học môn {weekDetail.moduleCode}
                        <ExternalLink className="h-2.5 w-2.5 opacity-60 ml-0.5" />
                      </Link>
                    </Button>
                    {isSharedAndCompletedElsewhere && (
                      <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-500/30 text-[10px] flex items-center gap-1">
                        <ShieldCheck className="h-3 w-3" /> Đã học ở lộ trình khác
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-lg mt-2">
                    Tuần {weekDetail.globalWeekNo}: {weekDetail.weekTitle}
                  </CardTitle>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={selectedWeekNo <= 1}
                    onClick={() => setSelectedWeekNo((prev) => Math.max(1, prev - 1))}
                    className="h-8 px-2"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={selectedWeekNo >= weekSummaries.length}
                    onClick={() => setSelectedWeekNo((prev) => Math.min(weekSummaries.length, prev + 1))}
                    className="h-8 px-2"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4 text-xs">
              {/* Objectives */}
              {weekDetail.objectives?.length > 0 && (
                <div>
                  <span className="font-semibold text-muted-foreground">Mục tiêu tuần:</span>
                  <ul className="list-disc list-inside mt-1 space-y-1 text-foreground/90 pl-1">
                    {weekDetail.objectives.map((obj, i) => (
                      <li key={i}>{obj}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Concepts */}
              {weekDetail.concepts?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="font-semibold text-muted-foreground mr-1">Khái niệm:</span>
                  {weekDetail.concepts.map((c, i) => (
                    <Badge key={i} variant="secondary" className="text-[11px] font-normal">
                      {c}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Durations summary bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border bg-muted/30 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">Thời lượng ước tính:</span>
              <Badge variant="outline" className="text-blue-700 dark:text-blue-300 bg-blue-500/10 border-blue-500/30">
                HỌC: {computedDurations.learningMin}m ({Math.round(computedDurations.learningRatio * 100)}%)
              </Badge>
              <Badge variant="outline" className="text-purple-700 dark:text-purple-300 bg-purple-500/10 border-purple-500/30">
                ÔN & THỰC HÀNH: {computedDurations.practiceMin}m ({Math.round((1 - computedDurations.learningRatio) * 100)}%)
              </Badge>
            </div>
            {computedDurations.learningRatio >= 0.6 ? (
              <Badge variant="secondary" className="text-[11px] font-normal text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                ✓ Chuẩn học liệu ≥ 60% ({Math.round(computedDurations.learningRatio * 100)}%)
              </Badge>
            ) : computedDurations.learningRatio >= 0.4 ? (
              <Badge variant="secondary" className="text-[11px] font-normal text-amber-600 bg-amber-500/10 border-amber-500/30">
                ⚠ Tỉ lệ học đạt {Math.round(computedDurations.learningRatio * 100)}% (Cần ≥ 60%)
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-[11px] font-normal text-rose-600 bg-rose-500/10 border-rose-500/30">
                ✕ Tỉ lệ học thấp: {Math.round(computedDurations.learningRatio * 100)}% (Thiếu học liệu)
              </Badge>
            )}
          </div>

          {/* Grouped Week Content */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Layers className="h-4 w-4" />
                Nội dung học theo trình tự tuần
              </h3>
            </div>

            {/* Section A: Learning items (Spine, >= 60%) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 flex items-center gap-2">
                  <BookOpen className="h-4 w-4" />
                  Phần A: Học liệu lý thuyết & Nguồn chuẩn (Trục chính — {Math.round(computedDurations.learningRatio * 100)}% thời lượng)
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  {learningItems.length} mục bài học
                </span>
              </div>

              {/* CUR-6: Nguồn học chính và Nguồn thay thế đa nguồn */}
              {hasMultiSourceResources ? (
                <div className="space-y-3 pb-2" data-testid="week-multi-source-container">
                  {/* Active sources (1 video + 1 textbook/system) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {effectiveActiveVideo && (
                      <div
                        className="p-3.5 rounded-xl border-2 border-red-500/30 bg-red-500/[0.03] space-y-2 shadow-sm"
                        data-testid="active-video-card"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge className="bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30 text-[10px] font-bold gap-1">
                            <Video className="h-3 w-3" /> Video bài giảng chính
                          </Badge>
                          <Badge variant="secondary" className="text-[10px] font-bold">
                            {effectiveActiveVideo.creator}
                          </Badge>
                        </div>
                        <h5 className="font-semibold text-xs text-foreground line-clamp-1">
                          {effectiveActiveVideo.title}
                        </h5>

                        {effectiveActiveVideo.units && effectiveActiveVideo.units.length > 0 && (
                          <div className="space-y-1.5 pt-1 border-t border-dashed border-red-500/20">
                            {effectiveActiveVideo.units.map((u) => (
                              <div
                                key={u.id}
                                className="flex items-center justify-between gap-2 text-xs bg-background/60 p-1.5 rounded-md border border-red-500/10"
                              >
                                <span className="font-medium text-foreground line-clamp-1">
                                  ▶️ {u.title}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {u.durationSeconds > 0 && (
                                    <span className="text-[10px] text-muted-foreground">
                                      {Math.round(u.durationSeconds / 60)} phút
                                    </span>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-6 text-[10px] px-2 gap-1 bg-background hover:bg-red-500/10 hover:text-red-600"
                                    onClick={() => setVideoPlayerUrl({ url: u.locator, title: u.title })}
                                  >
                                    <Video className="h-2.5 w-2.5" /> Xem
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {effectiveActiveVideo.rationale && (
                          <p className="text-[10px] text-muted-foreground italic pt-0.5">
                            💡 {effectiveActiveVideo.rationale}
                          </p>
                        )}
                      </div>
                    )}

                    {effectiveActiveTextbook && (
                      <div
                        className="p-3.5 rounded-xl border-2 border-blue-500/30 bg-blue-500/[0.03] space-y-2 shadow-sm"
                        data-testid="active-textbook-card"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30 text-[10px] font-bold gap-1">
                            <BookOpen className="h-3 w-3" />{' '}
                            {effectiveActiveTextbook.kind === 'system_textbook'
                              ? 'Giáo trình hệ thống'
                              : 'Giáo trình chuẩn'}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px] font-bold">
                            {effectiveActiveTextbook.creator}
                          </Badge>
                        </div>
                        <h5 className="font-semibold text-xs text-foreground line-clamp-1">
                          {effectiveActiveTextbook.title}
                        </h5>

                        {effectiveActiveTextbook.units && effectiveActiveTextbook.units.length > 0 && (
                          <div className="space-y-1.5 pt-1 border-t border-dashed border-blue-500/20">
                            {effectiveActiveTextbook.units.map((u) => (
                              <div
                                key={u.id}
                                className="flex items-center justify-between gap-2 text-xs bg-background/60 p-1.5 rounded-md border border-blue-500/10"
                              >
                                <span className="font-medium text-foreground line-clamp-1">
                                  📖 {u.title}
                                </span>
                                <Button
                                  asChild
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-[10px] px-2 gap-1 bg-background hover:bg-blue-500/10 hover:text-blue-600 shrink-0"
                                >
                                  <a href={u.locator} target="_blank" rel="noreferrer">
                                    Đọc
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                        {effectiveActiveTextbook.rationale && (
                          <p className="text-[10px] text-muted-foreground italic pt-0.5">
                            💡 {effectiveActiveTextbook.rationale}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Alternative sources collapsible / card */}
                  {effectiveAlternativeSources.length > 0 && (
                    <Card className="border border-muted bg-muted/20" data-testid="alternative-sources-card">
                      <CardHeader
                        className="py-2.5 px-3.5 cursor-pointer hover:bg-muted/40 transition-colors"
                        onClick={() => setShowAlternativeSources(!showAlternativeSources)}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <RefreshCw className="h-3.5 w-3.5 text-primary" />
                            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              Nguồn khác cho tuần này ({effectiveAlternativeSources.length} nguồn thay thế)
                            </CardTitle>
                          </div>
                          <Button variant="ghost" size="sm" className="h-6 text-[10px] px-1.5 text-muted-foreground">
                            {showAlternativeSources ? 'Thu gọn' : 'Mở rộng'}
                          </Button>
                        </div>
                      </CardHeader>
                      {showAlternativeSources && (
                        <CardContent className="p-3.5 pt-0 space-y-2 border-t">
                          {effectiveAlternativeSources.map((alt) => {
                            const isVideo = alt.kind === 'video_series';
                            return (
                              <div
                                key={alt.setId}
                                className="p-2.5 rounded-lg border bg-background/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                                data-testid={`alt-source-${alt.setId}`}
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <Badge variant="outline" className="text-[9px] py-0 px-1 font-bold">
                                      {isVideo ? '🎥 Video' : '📚 Giáo trình'}
                                    </Badge>
                                    <span className="font-semibold text-foreground text-xs">{alt.title}</span>
                                    <span className="text-[10px] text-muted-foreground">({alt.creator})</span>
                                  </div>
                                  {alt.units && alt.units.length > 0 && (
                                    <p className="text-[11px] text-muted-foreground">
                                      Bài tuần này:{' '}
                                      <span className="font-medium text-foreground">
                                        {alt.units.map((u) => u.title).join('; ')}
                                      </span>
                                    </p>
                                  )}
                                  {alt.rationale && (
                                    <p className="text-[10px] text-muted-foreground italic">{alt.rationale}</p>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[10px] px-2 font-medium"
                                    onClick={() => {
                                      setWeekLocalSourceOverrides((prev) => ({
                                        ...prev,
                                        [selectedWeekNo]: {
                                          ...(prev[selectedWeekNo] || {}),
                                          ...(isVideo ? { videoSetId: alt.setId } : { textbookSetId: alt.setId }),
                                        },
                                      }));
                                      toast.success(
                                        `Đã đổi sang học bằng nguồn "${alt.creator}" cho riêng tuần này!`
                                      );
                                    }}
                                  >
                                    Đổi học riêng tuần này
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="default"
                                    className="h-7 text-[10px] px-2 font-medium"
                                    disabled={updateModulePrefMutation.isPending}
                                    onClick={() => {
                                      updateModulePrefMutation.mutate({
                                        moduleCode: weekDetail.moduleCode,
                                        ...(isVideo ? { videoSetId: alt.setId } : { textbookSetId: alt.setId }),
                                      });
                                    }}
                                  >
                                    Đổi mặc định cả môn
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </CardContent>
                      )}
                    </Card>
                  )}
                </div>
              ) : weekDetail.weekResources && weekDetail.weekResources.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-2">
                  {weekDetail.weekResources.map((wr) => {
                    const r = wr.resource;
                    if (!r) return null;
                    const isVideo = r.kind === 'video_playlist';
                    return (
                      <div
                        key={wr.id}
                        className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                          isVideo
                            ? 'bg-red-500/5 border-red-500/20'
                            : 'bg-blue-500/5 border-blue-500/20'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-bold ${
                                isVideo
                                  ? 'text-red-600 border-red-500/30'
                                  : 'text-blue-600 border-blue-500/30'
                              }`}
                            >
                              {isVideo ? '🎥 Video chuẩn' : '📚 Giáo trình chuẩn'}
                            </Badge>
                            <span className="text-[10px] text-muted-foreground">
                              Match: {Math.round(wr.matchScore * 100)}%
                            </span>
                          </div>
                          <h5 className="font-semibold text-xs text-foreground line-clamp-1">
                            {r.title}
                          </h5>
                          {r.author && (
                            <p className="text-[11px] text-muted-foreground line-clamp-1">
                              {r.author}
                            </p>
                          )}
                          {wr.matchedKeywords && wr.matchedKeywords.length > 0 && (
                            <p className="text-[10px] text-muted-foreground/75">
                              Khớp: {wr.matchedKeywords.slice(0, 3).join(', ')}
                            </p>
                          )}
                        </div>
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs px-2.5 shrink-0 gap-1 bg-background"
                        >
                          <a href={r.url} target="_blank" rel="noreferrer">
                            {isVideo ? 'Xem video' : 'Đọc ngay'}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </Button>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {learningItems.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2 text-center">
                  Đang cập nhật bài giảng cho tuần này.
                </p>
              ) : (
                <div className="space-y-3">
                  {learningItems.map((item, index) => renderItemCard(item, index))}
                </div>
              )}
            </div>

            {/* Section B: Practice & Review items (<= 40%) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400 flex items-center gap-2">
                  <Layers className="h-4 w-4" />
                  Phần B: Ôn tập xen kẽ & Thực hành ({Math.round((1 - computedDurations.learningRatio) * 100)}% thời lượng)
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  {practiceItems.length} mục thực hành
                </span>
              </div>

              {practiceItems.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2 text-center">
                  Không có bài thực hành nào trong tuần này.
                </p>
              ) : (
                <div className="space-y-3">
                  {practiceItems.map((item, index) => renderItemCard(item, index))}
                </div>
              )}
            </div>

            {/* Section C: Optional weakness remedy items (max 2) */}
            {remedyItems.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between border-b pb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-2">
                    <Sparkles className="h-4 w-4" />
                    Phần C: Ôn lại phần còn yếu (Tùy chọn bổ trợ — Dựa trên kiểm tra đầu vào)
                  </h3>
                  <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-500/30">
                    Tùy chọn
                  </Badge>
                </div>

                <div className="space-y-3">
                  {remedyItems.map((item, index) => renderItemCard(item, index))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Max tracks dialog alert */}
      <Dialog open={maxTracksDialogOpen} onOpenChange={setMaxTracksDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              Đã đạt giới hạn lộ trình song song
            </DialogTitle>
            <DialogDescription className="text-xs pt-2 space-y-2">
              <p>
                Để đảm bảo hiệu quả học tập và tránh quá tải, bạn chỉ có thể theo học <strong>tối đa 2 lĩnh vực song song</strong> cùng một lúc.
              </p>
              <p>
                Nếu muốn học lĩnh vực mới, bạn có thể <strong>tạm dừng (Pause)</strong> hoặc <strong>lưu trữ (Archive)</strong> một trong hai lộ trình hiện tại trên trang quản lý.
              </p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button variant="outline" onClick={() => setMaxTracksDialogOpen(false)}>
              Đã hiểu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Video Player Modal Dialog */}
      <Dialog open={Boolean(videoPlayerUrl)} onOpenChange={(open) => !open && setVideoPlayerUrl(null)}>
        <DialogContent className="max-w-3xl p-4">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold truncate">
              {videoPlayerUrl?.title || 'Video bài giảng'}
            </DialogTitle>
          </DialogHeader>
          {videoPlayerUrl && (
            <div className="aspect-video w-full rounded-lg overflow-hidden bg-black mt-2">
              {extractYouTubeId(videoPlayerUrl.url) ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${extractYouTubeId(videoPlayerUrl.url)}?autoplay=1`}
                  title={videoPlayerUrl.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white text-xs">
                  <a
                    href={videoPlayerUrl.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-blue-400"
                  >
                    Mở video trên liên kết ngoài
                  </a>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
