'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Brain,
  Clock,
  Download,
  RefreshCw,
  ShieldCheck,
  Target,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  personalizationService,
  type LearnerConceptStateDTO,
  type UpsertGoalPayload,
} from '@/services/personalization.service';
import { BackwardPlannerCard } from './backward-planner-card';
import { AdaptivePracticeCard } from './adaptive-practice-card';
import { ReflectionMotivationCard } from './reflection-motivation-card';

const CONFIDENCE_STYLE: Record<LearnerConceptStateDTO['confidenceLabel'], { label: string; className: string }> = {
  low: {
    label: 'Chưa đủ dữ liệu',
    className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  medium: {
    label: 'Độ tin cậy vừa',
    className: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  high: {
    label: 'Độ tin cậy cao',
    className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
};

const GOAL_TYPE_LABELS: Record<UpsertGoalPayload['goalType'], string> = {
  pass_course: 'Qua môn học phần',
  internship: 'Chuẩn bị thực tập',
  job_role: 'Xin việc theo vị trí',
  certificate: 'Thi chứng chỉ',
  custom: 'Mục tiêu cá nhân',
};

export function MasteryProfileView() {
  const queryClient = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['personalization', 'profile'],
    queryFn: () => personalizationService.getProfile(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const [goalForm, setGoalForm] = useState<UpsertGoalPayload>({
    goalType: 'pass_course',
    targetRole: '',
    weeklyHours: 6,
    deadlineDate: '',
    selfLevel: 'beginner',
    preferredLanguage: 'vi',
  });

  useEffect(() => {
    if (!profile?.activeGoal) return;
    const g = profile.activeGoal;
    setGoalForm({
      goalType: g.goalType,
      targetRole: g.targetRole ?? '',
      targetTrackCode: g.targetTrackCode ?? undefined,
      targetCourseId: g.targetCourseId ?? undefined,
      weeklyHours: g.weeklyHours,
      deadlineDate: g.deadlineDate ?? '',
      selfLevel: g.selfLevel,
      preferredLanguage: g.preferredLanguage,
    });
  }, [profile?.activeGoal]);

  const recomputeMutation = useMutation({
    mutationFn: () => personalizationService.recompute(),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['personalization'] });
      toast.success(`Đã cập nhật hồ sơ năng lực (+${res.quizObservationsIngested} quan sát quiz).`);
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể tính lại hồ sơ năng lực.'),
  });

  const saveGoalMutation = useMutation({
    mutationFn: () =>
      personalizationService.upsertGoal({
        ...goalForm,
        targetRole: goalForm.targetRole?.trim() || null,
        deadlineDate: goalForm.deadlineDate?.trim() || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personalization'] });
      toast.success('Đã lưu mục tiêu học tập cá nhân.');
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể lưu mục tiêu.'),
  });

  const resetMutation = useMutation({
    mutationFn: () => personalizationService.resetData(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personalization'] });
      queryClient.invalidateQueries({ queryKey: ['knowledge-graph'] });
      toast.success('Đã đặt lại dữ liệu mô hình người học.');
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể đặt lại dữ liệu.'),
  });

  const handleExport = async () => {
    try {
      const data = await personalizationService.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ho-so-nang-luc-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Đã xuất dữ liệu học tập cá nhân (JSON).');
    } catch (err: any) {
      toast.error(err?.message || 'Không thể xuất dữ liệu.');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-72 rounded-lg bg-muted animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-muted/70 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const concepts = profile?.concepts ?? [];
  const behavior = profile?.behavior;
  const maxHourVal = Math.max(1, ...(behavior?.preferredHoursHist ?? [0]));

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageHeader
        title="Hồ sơ năng lực của tôi"
        description="Mô hình BKT + Elo cập nhật liên tục sau mỗi bài làm, kèm độ tin cậy và quyền kiểm soát dữ liệu."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => recomputeMutation.mutate()}
            disabled={recomputeMutation.isPending}
          >
            <RefreshCw className={`mr-1.5 h-4 w-4 ${recomputeMutation.isPending ? 'animate-spin' : ''}`} />
            Cập nhật từ dữ liệu học
          </Button>
        }
      />

      {/* Summary KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Khái niệm đã theo dõi</CardDescription>
            <CardTitle className="text-2xl">
              {profile?.totalTrackedConcepts ?? 0}{' '}
              <span className="text-sm font-normal text-muted-foreground">
                / {profile?.totalCatalogConcepts ?? 0}
              </span>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Thành thạo trung bình (BKT)</CardDescription>
            <CardTitle className="text-2xl">{profile?.averageMasteryPercent ?? 0}%</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Khái niệm đủ độ tin cậy</CardDescription>
            <CardTitle className="text-2xl">{profile?.confidentConceptsCount ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Ngày học (30 ngày qua)</CardDescription>
            <CardTitle className="text-2xl">{behavior?.activeDays30d ?? 0}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Mastery map */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Brain className="h-4 w-4 text-primary" />
            Bản đồ thành thạo theo khái niệm
          </CardTitle>
          <CardDescription className="text-xs">
            Các khái niệm dưới 3 quan sát luôn được đánh dấu “Chưa đủ dữ liệu” thay vì kết luận sớm.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {concepts.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground">
              Chưa có quan sát nào được ghi nhận. Hãy làm bài trắc nghiệm, luyện code hoặc ôn flashcard để mô hình học bắt đầu ước lượng.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {concepts.map((c) => {
                const conf = CONFIDENCE_STYLE[c.confidenceLabel] ?? CONFIDENCE_STYLE.low;
                return (
                  <div
                    key={c.conceptId}
                    className={`rounded-xl border p-3 space-y-2 ${c.confidenceLabel === 'low' ? 'opacity-85 border-dashed' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium text-sm">{c.conceptName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          Elo {Math.round(c.eloRating)} (±{Math.round(c.eloRd)}) · {c.observationCount} lần luyện
                        </div>
                      </div>
                      <Badge variant="outline" className={`text-[10px] shrink-0 ${conf.className}`}>
                        {conf.label}
                      </Badge>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Xác suất nắm vững (BKT)</span>
                        <span className="font-semibold">{c.masteryPercent}%</span>
                      </div>
                      <Progress value={c.masteryPercent} className="h-2" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Goals + Behavior */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Mục tiêu &amp; ràng buộc học tập
            </CardTitle>
            <CardDescription className="text-xs">
              Đầu vào cho gợi ý hằng ngày và bộ lập kế hoạch ngược từ hạn chót.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="goal-type">Mục tiêu chính</Label>
                <Select
                  value={goalForm.goalType}
                  onValueChange={(v) =>
                    setGoalForm((prev) => ({ ...prev, goalType: v as UpsertGoalPayload['goalType'] }))
                  }
                >
                  <SelectTrigger id="goal-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(GOAL_TYPE_LABELS).map(([k, lbl]) => (
                      <SelectItem key={k} value={k}>
                        {lbl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="goal-level">Trình độ tự đánh giá</Label>
                <Select
                  value={goalForm.selfLevel}
                  onValueChange={(v) =>
                    setGoalForm((prev) => ({ ...prev, selfLevel: v as UpsertGoalPayload['selfLevel'] }))
                  }
                >
                  <SelectTrigger id="goal-level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="beginner">Mới bắt đầu</SelectItem>
                    <SelectItem value="intermediate">Đã có nền tảng</SelectItem>
                    <SelectItem value="advanced">Khá / nâng cao</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="goal-hours">Giờ rảnh / tuần</Label>
                <Input
                  id="goal-hours"
                  type="number"
                  min={1}
                  max={60}
                  value={goalForm.weeklyHours}
                  onChange={(e) =>
                    setGoalForm((prev) => ({
                      ...prev,
                      weeklyHours: Math.max(1, Math.min(60, Number(e.target.value) || 6)),
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="goal-deadline">Hạn chót (tùy chọn)</Label>
                <Input
                  id="goal-deadline"
                  type="date"
                  value={goalForm.deadlineDate ?? ''}
                  onChange={(e) => setGoalForm((prev) => ({ ...prev, deadlineDate: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-role">Vị trí / học phần hướng tới (tùy chọn)</Label>
              <Input
                id="goal-role"
                placeholder="VD: Backend Intern, Lập trình mạng..."
                value={goalForm.targetRole ?? ''}
                onChange={(e) => setGoalForm((prev) => ({ ...prev, targetRole: e.target.value }))}
              />
            </div>
            <Button onClick={() => saveGoalMutation.mutate()} disabled={saveGoalMutation.isPending}>
              {saveGoalMutation.isPending ? 'Đang lưu...' : 'Lưu mục tiêu'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              Hồ sơ hành vi học (30 ngày)
            </CardTitle>
            <CardDescription className="text-xs">
              Chỉ dùng để chọn khung giờ nhắc &amp; độ dài gợi ý phù hợp, không dán nhãn người học.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-muted/50 p-2.5">
                <div className="text-xs text-muted-foreground">Phiên TB</div>
                <div className="text-lg font-semibold">{behavior?.avgSessionMinutes ?? 0}p</div>
              </div>
              <div className="rounded-lg bg-muted/50 p-2.5">
                <div className="text-xs text-muted-foreground">Hoàn thành</div>
                <div className="text-lg font-semibold">{Math.round((behavior?.completionRate ?? 0) * 100)}%</div>
              </div>
              <div className="rounded-lg bg-muted/50 p-2.5">
                <div className="text-xs text-muted-foreground">Tỉ lệ bỏ dở</div>
                <div className="text-lg font-semibold">{Math.round((behavior?.abandonRate ?? 0) * 100)}%</div>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-medium flex items-center gap-1.5 text-muted-foreground">
                <Clock className="h-3.5 w-3.5" /> Khung giờ hay học (0h–23h)
              </div>
              <div className="flex gap-0.5 h-16 items-end">
                {(behavior?.preferredHoursHist ?? Array(24).fill(0)).map((val, idx) => (
                  <div
                    key={idx}
                    title={`${idx}h: ${val} phiên`}
                    className="flex-1 rounded-t bg-primary/70 transition-all"
                    style={{ height: `${Math.max(4, Math.round((val / maxHourVal) * 100))}%` }}
                  />
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Adaptive Content & Practice (C3, C4, C5) */}
      <AdaptivePracticeCard />

      {/* Waves 4-6: Quests, Weekly Reflection, Peer k-anon, Eval */}
      <ReflectionMotivationCard />

      {/* Backward Planner (B4) */}
      <BackwardPlannerCard />

      {/* Data control (F3) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Kiểm soát dữ liệu cá nhân
          </CardTitle>
          <CardDescription className="text-xs">
            Bạn có toàn quyền xem, xuất toàn bộ dữ liệu học tập dạng JSON hoặc đặt lại mô hình người học của mình.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="mr-1.5 h-4 w-4" /> Xuất dữ liệu (JSON)
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={resetMutation.isPending}
            onClick={() => {
              if (window.confirm('Bạn có chắc muốn đặt lại toàn bộ điểm thành thạo & hồ sơ hành vi? Thao tác này không thể hoàn tác.')) {
                resetMutation.mutate();
              }
            }}
          >
            <Trash2 className="mr-1.5 h-4 w-4" /> Đặt lại mô hình người học
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
