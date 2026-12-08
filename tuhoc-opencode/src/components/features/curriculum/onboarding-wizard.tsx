'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  Check, 
  ChevronRight, 
  ChevronLeft, 
  Clock, 
  Award, 
  BookOpen, 
  CheckCircle2, 
  HelpCircle, 
  AlertCircle, 
  Sparkles, 
  Layers, 
  ArrowRight,
  TrendingDown,
  Info
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { curriculumService } from '@/services/curriculum.service';
import { programsService } from '@/services/programs.service';
import type { 
  CurriculumTrack, 
  CurriculumPlacementQuestion, 
  CurriculumPlacementEvaluation 
} from '@/types/curriculum';

const KNOWN_SKILLS_LIST = [
  { id: 'c_cpp', label: 'C / C++ (Cú pháp, con trỏ, OOP cơ bản)' },
  { id: 'python', label: 'Python (Cơ bản, hàm, module)' },
  { id: 'sql', label: 'Cơ sở dữ liệu & SQL (SELECT, JOIN, GROUP BY)' },
  { id: 'web_basics', label: 'HTML5 / CSS3 / JavaScript DOM' },
  { id: 'git_linux', label: 'Git & Linux cơ bản (bash, terminal)' },
  { id: 'dsa', label: 'Cấu trúc dữ liệu & Giải thuật (mảng, stack, queue, tìm kiếm, sắp xếp)' },
  { id: 'networking', label: 'Mạng máy tính căn bản (IP, TCP/UDP, HTTP)' },
  { id: 'docker', label: 'Docker & Container hóa cơ bản' },
];

export function OnboardingWizard() {
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [currentStep, setCurrentStep] = useState<number>(1);

  const studentCode = user?.code ?? user?.studentProfile?.studentCode ?? '';

  const isDhtbCohort = useMemo(() => {
    return /^(23|24|25|26)/.test(studentCode);
  }, [studentCode]);

  const [learningMode, setLearningMode] = useState<'ctdt' | 'track' | 'both'>(() =>
    /^(23|24|25|26)/.test(studentCode) ? 'ctdt' : 'track',
  );
  const [currentSemester, setCurrentSemester] = useState<number>(1);

  // Step 1: Selected tracks (max 2)
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);

  // Step 2: Self-assessment
  const [assessmentLevel, setAssessmentLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [weeklyHoursMap, setWeeklyHoursMap] = useState<Record<string, number>>({});
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [knownSkills, setKnownSkills] = useState<string[]>([]);

  // Step 3: Placement Test
  const [activePlacementTrackIndex, setActivePlacementTrackIndex] = useState<number>(0);
  const [placementAnswers, setPlacementAnswers] = useState<Record<string, Record<string, number>>>({});
  const [timeRemaining, setTimeRemaining] = useState<number>(20 * 60); // 20 mins in seconds
  const [skippedTestMap, setSkippedTestMap] = useState<Record<string, boolean>>({});

  // Step 4: Placement Evaluation Results
  const [evaluationResults, setEvaluationResults] = useState<Record<string, CurriculumPlacementEvaluation>>({});
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  // Step 5: Enrollment loading
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Fetch tracks catalog
  const { data: tracks = [], isLoading: tracksLoading } = useQuery({
    queryKey: ['curriculum', 'tracks'],
    queryFn: () => curriculumService.listTracks(),
  });

  const { data: myProgramData } = useQuery({
    queryKey: ['programs', 'me'],
    queryFn: () => programsService.getMyProgram(),
  });

  useEffect(() => {
    if (isDhtbCohort) {
      setLearningMode((prev) => (prev === 'track' ? 'ctdt' : prev));
    }
  }, [isDhtbCohort]);

  useEffect(() => {
    if (myProgramData?.suggestedSemester) {
      setCurrentSemester(myProgramData.enrollment?.currentSemester ?? myProgramData.suggestedSemester);
    }
  }, [myProgramData]);

  // Track currently in placement test
  const activeTrackIdForTest = selectedTrackIds[activePlacementTrackIndex];

  // Fetch placement questions for current track
  const { data: placementQuestions = [], isLoading: questionsLoading } = useQuery({
    queryKey: ['curriculum', 'placement-questions', activeTrackIdForTest],
    queryFn: () => curriculumService.getPlacementQuestions(activeTrackIdForTest),
    enabled: Boolean(activeTrackIdForTest && currentStep === 3 && !skippedTestMap[activeTrackIdForTest]),
  });

  // Timer countdown for Step 3
  useEffect(() => {
    if (currentStep !== 3) return;
    const interval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [currentStep]);

  // Set default weekly hours when tracks change
  useEffect(() => {
    const updated = { ...weeklyHoursMap };
    selectedTrackIds.forEach((tId) => {
      if (!updated[tId]) updated[tId] = 8;
    });
    setWeeklyHoursMap(updated);
  }, [selectedTrackIds]);

  const toggleTrackSelection = (trackId: string) => {
    if (selectedTrackIds.includes(trackId)) {
      setSelectedTrackIds(selectedTrackIds.filter((id) => id !== trackId));
    } else {
      if (selectedTrackIds.length >= 2) {
        toast.warning('Bạn chỉ có thể chọn tối đa 2 lĩnh vực học tập song song.');
        return;
      }
      setSelectedTrackIds([...selectedTrackIds, trackId]);
    }
  };

  const handleSkipTestForCurrentTrack = () => {
    if (!activeTrackIdForTest) return;
    setSkippedTestMap((prev) => ({ ...prev, [activeTrackIdForTest]: true }));
    if (activePlacementTrackIndex + 1 < selectedTrackIds.length) {
      setActivePlacementTrackIndex((prev) => prev + 1);
      setTimeRemaining(20 * 60);
    } else {
      goToStep4();
    }
  };

  const handleAnswerQuestion = (questionId: string, optionIndex: number) => {
    if (!activeTrackIdForTest) return;
    setPlacementAnswers((prev) => ({
      ...prev,
      [activeTrackIdForTest]: {
        ...(prev[activeTrackIdForTest] || {}),
        [questionId]: optionIndex,
      },
    }));
  };

  const handleNextPlacementTrack = () => {
    if (activePlacementTrackIndex + 1 < selectedTrackIds.length) {
      setActivePlacementTrackIndex((prev) => prev + 1);
      setTimeRemaining(20 * 60);
    } else {
      goToStep4();
    }
  };

  const goToStep4 = async () => {
    setIsEvaluating(true);
    setCurrentStep(4);
    try {
      const results: Record<string, CurriculumPlacementEvaluation> = {};
      for (const trackId of selectedTrackIds) {
        const answers = placementAnswers[trackId] || {};
        const hours = weeklyHoursMap[trackId] || 8;
        const evalRes = await curriculumService.evaluatePlacement(trackId, {
          answers,
          weeklyHours: hours,
          knownConcepts: knownSkills,
        });
        results[trackId] = evalRes;
      }
      setEvaluationResults(results);
    } catch (err: any) {
      toast.error('Không thể đánh giá kết quả kiểm tra: ' + (err.message || 'Lỗi mạng'));
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleConfirmAndEnroll = async () => {
    setIsSubmitting(true);
    try {
      if (learningMode !== 'track') {
        await programsService.enrollMyProgram({
          programCode: 'dhtb-cntt',
          learningMode,
          currentSemester,
        });
      }
      if (learningMode !== 'ctdt') {
        for (const trackId of selectedTrackIds) {
          const hours = weeklyHoursMap[trackId] || 8;
          await curriculumService.enrollTrack({
            trackId,
            weeklyHours: hours,
            startDate,
            selfAssessmentLevel: assessmentLevel,
            knownConcepts: knownSkills,
          });
        }
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['curriculum', 'overall-progress'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['programs', 'my'] }),
      ]);
      toast.success('Đã kích hoạt lộ trình học tập thành công! Chào mừng bạn.');
      router.replace(learningMode === 'ctdt' ? '/program' : '/dashboard');
    } catch (err: any) {
      if (err.status === 409 || err.code === 'MAX_ACTIVE_TRACKS_EXCEEDED') {
        toast.error('Bạn đã đạt giới hạn 2 lộ trình học tập song song.');
      } else {
        toast.error('Lỗi kích hoạt lộ trình: ' + (err.message || 'Vui lòng thử lại'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="mx-auto max-w-5xl py-6 px-4 space-y-6">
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

      {/* Stepper Header */}
      <div className="bg-card rounded-xl border p-4 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Thiết lập Lộ trình Học tập</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Hệ thống cá nhân hóa lộ trình dựa trên năng lực và quỹ thời gian của bạn
            </p>
          </div>
          <Badge variant="secondary" className="px-3 py-1 text-sm font-semibold">
            Bước {currentStep} / 5
          </Badge>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-5 gap-2 pt-2">
          {[
            '1. Chọn Lĩnh vực',
            '2. Tự Đánh giá',
            '3. Kiểm tra Đầu vào',
            '4. Xem Lộ trình Rút ngắn',
            '5. Xác nhận Kích hoạt'
          ].map((title, idx) => (
            <div key={idx} className="flex flex-col gap-1">
              <div 
                className={`h-2 rounded-full transition-all ${
                  idx + 1 < currentStep 
                    ? 'bg-primary' 
                    : idx + 1 === currentStep 
                    ? 'bg-primary/80 animate-pulse' 
                    : 'bg-muted'
                }`} 
              />
              <span className={`text-[11px] truncate hidden sm:inline ${
                idx + 1 === currentStep ? 'font-semibold text-primary' : 'text-muted-foreground'
              }`}>
                {title}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* STEP 1: Learning Direction + Tracks */}
      {currentStep === 1 && (
        <div className="space-y-6">
          <Card className="border-primary/30 bg-primary/[0.02]">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Hướng học tập</CardTitle>
                  <CardDescription className="text-xs">
                    Chọn học theo Chương trình đào tạo CNTT Trường ĐH Thái Bình, lộ trình lĩnh vực, hoặc kết hợp cả hai (học phần trùng chỉ tính tiến độ một lần).
                  </CardDescription>
                </div>
                {isDhtbCohort && (
                  <Badge variant="secondary" className="text-xs">
                    Gợi ý cho khóa {studentCode.slice(0, 2)}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <RadioGroup
                value={learningMode}
                onValueChange={(val) => setLearningMode(val as 'ctdt' | 'track' | 'both')}
                className="grid grid-cols-1 md:grid-cols-3 gap-3"
              >
                <Label
                  htmlFor="mode-ctdt"
                  className={`flex flex-col gap-1 rounded-xl border p-3 cursor-pointer transition-all ${
                    learningMode === 'ctdt' ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="ctdt" id="mode-ctdt" />
                    <span className="font-semibold text-sm">Học theo chương trình đào tạo ĐH Thái Bình</span>
                  </div>
                  <span className="text-xs text-muted-foreground pl-6">
                    Theo sát các học phần M4, M5, tự chọn và đồ án tốt nghiệp ngành CNTT.
                  </span>
                </Label>
                <Label
                  htmlFor="mode-track"
                  className={`flex flex-col gap-1 rounded-xl border p-3 cursor-pointer transition-all ${
                    learningMode === 'track' ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="track" id="mode-track" />
                    <span className="font-semibold text-sm">Học theo lộ trình lĩnh vực</span>
                  </div>
                  <span className="text-xs text-muted-foreground pl-6">
                    12 lĩnh vực chuyên sâu (Web, AI/ML, Data, Mobile, IoT, An toàn...).
                  </span>
                </Label>
                <Label
                  htmlFor="mode-both"
                  className={`flex flex-col gap-1 rounded-xl border p-3 cursor-pointer transition-all ${
                    learningMode === 'both' ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="both" id="mode-both" />
                    <span className="font-semibold text-sm">Cả hai</span>
                  </div>
                  <span className="text-xs text-muted-foreground pl-6">
                    Kết hợp CTĐT ĐH Thái Bình và lộ trình lĩnh vực, tự động đồng bộ môn trùng.
                  </span>
                </Label>
              </RadioGroup>

              {learningMode !== 'track' && (
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t text-xs">
                  <Label htmlFor="current-semester-input" className="font-medium">
                    Học kỳ hiện tại (gợi ý: HK {myProgramData?.suggestedSemester ?? 1}, có thể sửa tay):
                  </Label>
                  <Input
                    id="current-semester-input"
                    type="number"
                    min={1}
                    max={8}
                    value={currentSemester}
                    onChange={(e) => setCurrentSemester(Math.max(1, Math.min(8, Number(e.target.value) || 1)))}
                    className="w-24 h-8"
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">
                {learningMode === 'ctdt' ? 'Đã sẵn sàng kích hoạt CTĐT ĐH Thái Bình' : 'Chọn lĩnh vực bạn muốn học'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {learningMode === 'ctdt'
                  ? 'Bạn có thể chuyển sang bước xác nhận ngay hoặc chọn "Cả hai" để học thêm lĩnh vực.'
                  : `Chọn tối đa 2 lĩnh vực (Đã chọn: ${selectedTrackIds.length}/2)`}
              </p>
            </div>
            <Button
              disabled={learningMode !== 'ctdt' && selectedTrackIds.length === 0}
              onClick={() => setCurrentStep(learningMode === 'ctdt' ? 5 : 2)}
              className="gap-2"
            >
              Tiếp tục <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {learningMode !== 'ctdt' && (tracksLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-48 rounded-xl bg-muted animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {tracks.map((track) => {
                const isSelected = selectedTrackIds.includes(track.id);
                return (
                  <Card
                    key={track.id}
                    onClick={() => toggleTrackSelection(track.id)}
                    className={`cursor-pointer transition-all hover:border-primary/60 relative overflow-hidden flex flex-col justify-between ${
                      isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : ''
                    }`}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          {track.code}
                        </Badge>
                        <Badge 
                          variant="secondary"
                          className={
                            track.difficulty === 1 ? 'bg-emerald-500/10 text-emerald-600' :
                            track.difficulty === 2 ? 'bg-blue-500/10 text-blue-600' :
                            'bg-violet-500/10 text-violet-600'
                          }
                        >
                          {track.difficulty === 1 ? 'Nhập môn' : track.difficulty === 2 ? 'Trung cấp' : 'Nâng cao'}
                        </Badge>
                      </div>
                      <CardTitle className="text-base mt-2 flex items-center justify-between">
                        <span>{track.title}</span>
                        {isSelected && (
                          <div className="h-5 w-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                            <Check className="h-3.5 w-3.5" />
                          </div>
                        )}
                      </CardTitle>
                      <CardDescription className="line-clamp-2 text-xs">
                        {track.description}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="pb-3 text-xs space-y-2">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        <span>Chuẩn: <strong>{track.standardWeeks} tuần</strong> (8 giờ/tuần)</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Award className="h-3.5 w-3.5" />
                        <span className="truncate">Vị trí: {track.roles?.slice(0, 2).join(', ')}</span>
                      </div>
                      {track.prerequisites && (
                        <div className="text-[11px] text-muted-foreground bg-muted/50 p-1.5 rounded">
                          Tiên quyết: {track.prerequisites}
                        </div>
                      )}
                    </CardContent>

                    <CardFooter className="pt-0 border-t bg-muted/20 py-2 px-4 text-[11px] text-muted-foreground flex justify-between">
                      <span>{track.moduleCount} học phần</span>
                      <span>Ước tính {track.totalEstimatedHours}h học</span>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* STEP 2: Self-assessment */}
      {currentStep === 2 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Tự đánh giá & Kế hoạch thời gian</CardTitle>
            <CardDescription>
              Cho chúng tôi biết xuất phát điểm và quỹ thời gian học tập của bạn
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Level */}
            <div className="space-y-3">
              <Label className="text-sm font-semibold">1. Mức độ kinh nghiệm của bạn hiện tại</Label>
              <RadioGroup 
                value={assessmentLevel} 
                onValueChange={(val: any) => setAssessmentLevel(val)}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                {[
                  { value: 'beginner', title: 'Người mới hoàn toàn', desc: 'Chưa từng lập trình hoặc chỉ mới tiếp xúc nhẹ' },
                  { value: 'intermediate', title: 'Đã biết cơ bản', desc: 'Đã viết được chương trình nhỏ, nắm cú pháp cơ bản' },
                  { value: 'advanced', title: 'Đã đi làm / chuyên sâu', desc: 'Đã có kinh nghiệm thực tế, muốn rút ngắn thời gian học' },
                ].map((item) => (
                  <Label
                    key={item.value}
                    htmlFor={item.value}
                    className={`flex flex-col p-4 rounded-lg border cursor-pointer hover:border-primary/50 transition-all ${
                      assessmentLevel === item.value ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-sm">{item.title}</span>
                      <RadioGroupItem value={item.value} id={item.value} />
                    </div>
                    <span className="text-xs text-muted-foreground">{item.desc}</span>
                  </Label>
                ))}
              </RadioGroup>
            </div>

            {/* Weekly Hours for each selected track */}
            <div className="space-y-3">
              <Label className="text-sm font-semibold">2. Quỹ thời gian học tập cho từng lĩnh vực</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {selectedTrackIds.map((tId) => {
                  const trackObj = tracks.find((t) => t.id === tId);
                  const hours = weeklyHoursMap[tId] || 8;
                  return (
                    <div key={tId} className="border rounded-lg p-4 space-y-3 bg-muted/10">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm">{trackObj?.title}</span>
                        <Badge variant="outline">{hours} giờ / tuần</Badge>
                      </div>
                      <div className="flex gap-2">
                        {[4, 8, 12, 16].map((h) => (
                          <Button
                            key={h}
                            type="button"
                            size="sm"
                            variant={hours === h ? 'default' : 'outline'}
                            onClick={() => setWeeklyHoursMap({ ...weeklyHoursMap, [tId]: h })}
                            className="flex-1 text-xs"
                          >
                            {h}h
                          </Button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground whitespace-nowrap">Hoặc nhập:</span>
                        <Input
                          type="number"
                          min={2}
                          max={40}
                          value={hours}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 8;
                            setWeeklyHoursMap({ ...weeklyHoursMap, [tId]: val });
                          }}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Start Date */}
            <div className="space-y-2">
              <Label htmlFor="start-date" className="text-sm font-semibold">3. Ngày bắt đầu học</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full sm:w-64"
              />
            </div>

            {/* Known Skills Checklist */}
            <div className="space-y-3">
              <Label className="text-sm font-semibold">
                4. Tôi đã biết các kỹ năng sau (hệ thống sẽ tự động xét miễn/rút gọn học phần tương ứng)
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {KNOWN_SKILLS_LIST.map((skill) => {
                  const checked = knownSkills.includes(skill.id);
                  return (
                    <div
                      key={skill.id}
                      className={`flex items-center space-x-2 border rounded-md p-2.5 cursor-pointer hover:bg-muted/30 transition-all ${
                        checked ? 'bg-primary/5 border-primary/40' : ''
                      }`}
                      onClick={() => {
                        if (checked) {
                          setKnownSkills(knownSkills.filter((k) => k !== skill.id));
                        } else {
                          setKnownSkills([...knownSkills, skill.id]);
                        }
                      }}
                    >
                      <Checkbox checked={checked} />
                      <span className="text-xs font-medium">{skill.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between border-t pt-4">
            <Button variant="ghost" onClick={() => setCurrentStep(1)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Quay lại
            </Button>
            <Button onClick={() => setCurrentStep(3)}>
              Sang bài kiểm tra đầu vào <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* STEP 3: Placement Test */}
      {currentStep === 3 && (
        <div className="space-y-4">
          {activeTrackIdForTest && (
            <Card>
              <CardHeader className="border-b pb-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <Badge variant="outline" className="mb-1">
                      Lĩnh vực {activePlacementTrackIndex + 1} / {selectedTrackIds.length}
                    </Badge>
                    <CardTitle className="text-lg">
                      Kiểm tra Năng lực: {tracks.find((t) => t.id === activeTrackIdForTest)?.title}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Bài kiểm tra thích ứng 20 phút nhằm xác định các học phần có thể rút ngắn hoặc bỏ qua
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-muted/40 font-mono text-sm font-semibold">
                      <Clock className="h-4 w-4 text-amber-500 animate-pulse" />
                      <span>{formatTimer(timeRemaining)}</span>
                    </div>
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={handleSkipTestForCurrentTrack}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Tôi là người mới hoàn toàn, bỏ qua
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-6 space-y-6">
                {questionsLoading ? (
                  <div className="space-y-4 py-8">
                    <div className="h-6 w-3/4 bg-muted animate-pulse rounded" />
                    <div className="space-y-2">
                      {[...Array(4)].map((_, i) => (
                        <div key={i} className="h-12 bg-muted/60 animate-pulse rounded-lg" />
                      ))}
                    </div>
                  </div>
                ) : placementQuestions.length === 0 ? (
                  <div className="text-center py-12 space-y-3">
                    <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
                    <p className="font-semibold text-sm">Chưa có câu hỏi cho lĩnh vực này hoặc bạn đã hoàn thành.</p>
                    <Button onClick={handleNextPlacementTrack}>Tiếp tục</Button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {placementQuestions.map((q, qIndex) => {
                      const selectedOption = placementAnswers[activeTrackIdForTest]?.[q.id];
                      return (
                        <div key={q.id} className="border rounded-xl p-4 space-y-3 bg-card shadow-sm">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-sm text-foreground">
                              Câu {qIndex + 1}: {q.question}
                            </span>
                            <Badge variant="secondary" className="text-[10px] shrink-0">
                              {q.moduleCode}
                            </Badge>
                          </div>
                          <div className="space-y-2 pt-1">
                            {q.options.map((opt, optIndex) => {
                              const isChecked = selectedOption === optIndex;
                              return (
                                <div
                                  key={optIndex}
                                  onClick={() => handleAnswerQuestion(q.id, optIndex)}
                                  className={`flex items-center space-x-3 p-3 rounded-lg border text-xs cursor-pointer transition-all ${
                                    isChecked
                                      ? 'border-primary bg-primary/10 text-foreground font-medium'
                                      : 'hover:bg-muted/50'
                                  }`}
                                >
                                  <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                                    isChecked ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground'
                                  }`}>
                                    {isChecked && <div className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />}
                                  </div>
                                  <span>{opt}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>

              <CardFooter className="flex justify-between border-t pt-4">
                <Button variant="ghost" onClick={() => setCurrentStep(2)}>
                  Quay lại tự đánh giá
                </Button>
                <Button onClick={handleNextPlacementTrack} className="gap-2">
                  {activePlacementTrackIndex + 1 < selectedTrackIds.length ? 'Sang lĩnh vực tiếp theo' : 'Xem kết quả & Lộ trình'}
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </CardFooter>
            </Card>
          )}
        </div>
      )}

      {/* STEP 4: Radar Results & Shortening Preview */}
      {currentStep === 4 && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                Kết quả Đánh giá & Dự kiến Lộ trình Rút ngắn
              </CardTitle>
              <CardDescription>
                Dựa trên năng lực kiểm tra và quỹ thời gian, chương trình của bạn đã được tối ưu
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-8">
              {isEvaluating ? (
                <div className="py-12 text-center space-y-4">
                  <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto" />
                  <p className="text-sm font-medium">Đang tính toán ma trận năng lực và lộ trình rút gọn...</p>
                </div>
              ) : (
                Object.entries(evaluationResults).map(([trackId, evalRes]) => (
                  <div key={trackId} className="border rounded-xl p-5 space-y-4 bg-muted/10">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
                      <div>
                        <Badge variant="outline" className="font-mono text-xs">{evalRes.trackCode}</Badge>
                        <h3 className="text-base font-bold mt-1">{evalRes.trackTitle}</h3>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <span className="text-xs text-muted-foreground">Chuẩn ban đầu</span>
                          <p className="text-sm font-semibold">{evalRes.standardWeeks} tuần</p>
                        </div>
                        <div className="text-right">
                          <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                            <TrendingDown className="h-3.5 w-3.5" /> Rút ngắn
                          </span>
                          <p className="text-sm font-bold text-emerald-600">-{evalRes.savedWeeks} tuần</p>
                        </div>
                        <div className="text-right pl-3 border-l">
                          <span className="text-xs text-primary font-medium">Lộ trình thực tế</span>
                          <p className="text-base font-extrabold text-primary">{evalRes.effectiveWeeks} tuần</p>
                        </div>
                      </div>
                    </div>

                    {/* Module breakdown */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Chi tiết Học phần & Xếp loại Rút gọn
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {evalRes.radar.map((mod) => (
                          <div 
                            key={mod.moduleCode} 
                            className="border rounded-lg p-3 flex items-center justify-between bg-card text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold mr-2">{mod.moduleCode}</span>
                              <span className="font-medium text-foreground">{mod.moduleTitle}</span>
                              <div className="text-[11px] text-muted-foreground mt-0.5">
                                Điểm năng lực: {Math.round(mod.mastery * 100)}% | Chuẩn: {mod.standardWeeks} tuần
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              {mod.status === 'skipped' ? (
                                <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                                  BỎ QUA (-{mod.savedWeeks}w)
                                </Badge>
                              ) : mod.status === 'condensed' ? (
                                <Badge className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30">
                                  RÚT GỌN (-{mod.savedWeeks}w)
                                </Badge>
                              ) : (
                                <Badge variant="secondary">
                                  HỌC ĐẦY ĐỦ
                                </Badge>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
            <CardFooter className="flex justify-between border-t pt-4">
              <Button variant="ghost" onClick={() => setCurrentStep(3)}>
                Quay lại kiểm tra
              </Button>
              <Button onClick={() => setCurrentStep(5)} className="gap-2">
                Tiếp tục đến xác nhận kích hoạt <ChevronRight className="h-4 w-4" />
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}

      {/* STEP 5: Confirm & Finish */}
      {currentStep === 5 && (
        <Card className="border-primary/40 shadow-md">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-2">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">Xác nhận Kích hoạt Lộ trình Học tập</CardTitle>
            <CardDescription>
              Bạn sắp hoàn tất cấu hình học tập cá nhân hóa. Lộ trình sẽ bắt đầu ngay sau khi bấm xác nhận.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="rounded-xl border p-4 bg-muted/20 space-y-3">
              {learningMode !== 'track' && (
                <div className="flex justify-between text-xs pb-2 border-b">
                  <span className="text-muted-foreground">CTĐT ĐH Thái Bình (Ngành CNTT):</span>
                  <span className="font-semibold">
                    {learningMode === 'both' ? 'Cả hai (CTĐT + Lĩnh vực)' : 'CTĐT ĐH Thái Bình'} · HK {currentSemester}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-xs pb-2 border-b">
                <span className="text-muted-foreground">Số lĩnh vực đăng ký:</span>
                <span className="font-semibold">{selectedTrackIds.length} / 2 (Tối đa)</span>
              </div>
              <div className="flex justify-between text-xs pb-2 border-b">
                <span className="text-muted-foreground">Ngày bắt đầu:</span>
                <span className="font-semibold">{startDate}</span>
              </div>
              <div className="space-y-2">
                <span className="text-xs text-muted-foreground font-semibold">Các lộ trình sẽ theo học:</span>
                {selectedTrackIds.map((tId) => {
                  const trk = tracks.find((t) => t.id === tId);
                  const evalRes = evaluationResults[tId];
                  const hours = weeklyHoursMap[tId] || 8;
                  return (
                    <div key={tId} className="flex items-center justify-between p-3 rounded-lg bg-card border text-xs">
                      <div>
                        <span className="font-bold">{trk?.title}</span>
                        <p className="text-muted-foreground text-[11px]">{hours} giờ / tuần</p>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-primary">
                          {evalRes ? `${evalRes.effectiveWeeks} tuần` : `${trk?.standardWeeks} tuần`}
                        </span>
                        {evalRes && evalRes.savedWeeks > 0 && (
                          <p className="text-[10px] text-emerald-600 font-medium">
                            Tiết kiệm {evalRes.savedWeeks} tuần
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border p-3 bg-blue-500/10 text-blue-700 dark:text-blue-300 text-xs flex items-start gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Các học phần Nền tảng dùng chung (như C/C++, Cấu trúc dữ liệu, SQL) chỉ cần học một lần. Khi hoàn thành ở một lộ trình, hệ thống sẽ tự động miễn ở lộ trình còn lại.
              </span>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between border-t pt-4">
            <Button variant="ghost" onClick={() => setCurrentStep(learningMode === 'ctdt' ? 1 : 4)}>
              {learningMode === 'ctdt' ? 'Quay lại chọn hướng học' : 'Quay lại xem trước'}
            </Button>
            <Button 
              disabled={isSubmitting} 
              onClick={handleConfirmAndEnroll}
              className="gap-2 bg-primary font-semibold"
            >
              {isSubmitting ? 'Đang kích hoạt...' : 'Xác nhận & Vào Bàn học'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}
