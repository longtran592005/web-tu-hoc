'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Layers,
  Search,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Link } from '@/i18n/navigation';
import {
  programsService,
  type MyElectiveGroupSummary,
  type ProgramCourse,
  type ProgramCourseProgress,
} from '@/services/programs.service';

function moduleTrackSlug(moduleCode: string): string {
  return moduleCode.split('-')[0].toLowerCase() || 'fnd';
}

function requirementLabel(req: string): string {
  switch (req) {
    case 'required':
      return 'Bắt buộc';
    case 'elective':
      return 'Tự chọn';
    case 'graduation':
      return 'Tốt nghiệp';
    case 'alternative':
      return 'Thay thế';
    default:
      return req;
  }
}

export function ProgramView({ programCode = 'dhtb-cntt' }: { programCode?: string }) {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [electiveDraft, setElectiveDraft] = useState<Record<string, string[]>>({});
  const [electiveErrors, setElectiveErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['programs', 'detail', programCode, debouncedQuery],
    queryFn: () => programsService.getProgramDetail(programCode, debouncedQuery || undefined),
  });

  const { data: myProgram } = useQuery({
    queryKey: ['programs', 'me'],
    queryFn: () => programsService.getMyProgram(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const { data: myElectives } = useQuery({
    queryKey: ['programs', 'electives', programCode],
    queryFn: () => programsService.getMyElectives(programCode),
  });

  const { data: progressData } = useQuery({
    queryKey: ['programs', 'progress', programCode],
    queryFn: () => programsService.getMyProgramProgress(programCode),
  });

  useEffect(() => {
    if (!myElectives) return;
    const next: Record<string, string[]> = {};
    for (const g of myElectives) {
      next[g.groupId] = g.selectedCourseIds;
    }
    setElectiveDraft(next);
  }, [myElectives]);

  const enrollMutation = useMutation({
    mutationFn: () =>
      programsService.enrollMyProgram({
        programCode,
        learningMode: 'ctdt',
        currentSemester: myProgram?.suggestedSemester ?? 1,
      }),
    onSuccess: () => {
      toast.success('Đã đăng ký học theo CTĐT ĐH Thái Bình.');
      queryClient.invalidateQueries({ queryKey: ['programs'] });
      queryClient.invalidateQueries({ queryKey: ['curriculum', 'overall-progress'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể đăng ký chương trình.');
    },
  });

  const saveElectiveMutation = useMutation({
    mutationFn: ({ groupId, courseIds }: { groupId: string; courseIds: string[] }) =>
      programsService.updateMyElectives({ programCode, groupId, courseIds }),
    onSuccess: (_data, vars) => {
      setElectiveErrors((prev) => {
        const copy = { ...prev };
        delete copy[vars.groupId];
        return copy;
      });
      toast.success('Đã lưu lựa chọn học phần tự chọn.');
      queryClient.invalidateQueries({ queryKey: ['programs', 'electives', programCode] });
      queryClient.invalidateQueries({ queryKey: ['programs', 'progress', programCode] });
    },
    onError: (err: any, vars) => {
      const msg = err?.message || 'Lựa chọn tự chọn chưa hợp lệ.';
      setElectiveErrors((prev) => ({ ...prev, [vars.groupId]: msg }));
      toast.error(msg);
    },
  });

  const progressByCode = useMemo(() => {
    const map = new Map<string, ProgramCourseProgress>();
    for (const c of progressData?.courses ?? []) {
      map.set(c.courseCode, c);
    }
    return map;
  }, [progressData]);

  const semesterProgressMap = useMemo(() => {
    const map = new Map<number, { totalCredits: number; completedCredits: number }>();
    for (const s of progressData?.bySemester ?? []) {
      map.set(s.semester, { totalCredits: s.totalCredits, completedCredits: s.completedCredits });
    }
    return map;
  }, [progressData]);

  const coursesBySemester = useMemo(() => {
    const grouped = new Map<number, ProgramCourse[]>();
    for (const c of detail?.courses ?? []) {
      const sem = c.semesterSuggested ?? 8;
      const list = grouped.get(sem) ?? [];
      list.push(c);
      grouped.set(sem, list);
    }
    return Array.from(grouped.entries()).sort((a, b) => a[0] - b[0]);
  }, [detail]);

  const electiveGroupsWithOptions = useMemo(() => {
    if (!myElectives?.length) return [];
    const courses = detail?.courses ?? [];
    return myElectives.map((g) => ({
      ...g,
      options: courses.filter((c) => c.electiveGroupId === g.groupId),
    }));
  }, [myElectives, detail]);

  const toggleElectiveCourse = (group: MyElectiveGroupSummary, courseId: string) => {
    setElectiveDraft((prev) => {
      const current = prev[group.groupId] ?? [];
      const exists = current.includes(courseId);
      const next = exists ? current.filter((id) => id !== courseId) : [...current, courseId];
      return { ...prev, [group.groupId]: next };
    });
  };

  const enrollment = myProgram?.enrollment;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title={detail?.nameVi ? `CTĐT: ${detail.nameVi}` : 'Chương trình đào tạo ĐH Thái Bình'}
        description={
          detail
            ? `${detail.institution} · Ngành ${detail.major} · Khóa ${detail.appliesToCohorts ?? 'K23–K26'} · Phiên bản ${detail.version}`
            : 'Theo dõi học phần chuyên ngành, tiên quyết, tự chọn và tiến độ tín chỉ.'
        }
        actions={
          <div className="flex items-center gap-2">
            {!myProgram?.enrolled ? (
              <Button size="sm" onClick={() => enrollMutation.mutate()} disabled={enrollMutation.isPending}>
                <GraduationCap className="mr-1.5 h-4 w-4" />
                {enrollMutation.isPending ? 'Đang đăng ký...' : 'Đăng ký học theo CTĐT'}
              </Button>
            ) : (
              <Badge variant="secondary" className="px-3 py-1 text-xs">
                Đang học HK {enrollment?.currentSemester ?? 1} · Chế độ:{' '}
                {enrollment?.learningMode === 'both'
                  ? 'CTĐT + Lĩnh vực'
                  : enrollment?.learningMode === 'ctdt'
                    ? 'CTĐT'
                    : 'Lĩnh vực'}
              </Badge>
            )}
            <Button asChild variant="outline" size="sm">
              <Link href="/knowledge-graph">Xem đồ thị tiên quyết</Link>
            </Button>
          </div>
        }
      />

      {/* Overall progress + search */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center justify-between">
              <span>Tiến độ tín chỉ chuyên ngành</span>
              <span className="text-sm font-bold text-primary">
                {progressData?.completedCredits ?? 0} / {progressData?.totalCredits ?? 0} tín chỉ (
                {progressData?.progressPct ?? 0}%)
              </span>
            </CardTitle>
            <CardDescription className="text-xs">
              Các học phần dùng chung với lộ trình lĩnh vực được tự động đồng bộ tiến độ một lần, không cộng trùng XP.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Progress value={progressData?.progressPct ?? 0} className="h-2.5" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Tìm kiếm học phần</CardTitle>
            <CardDescription className="text-xs">Hỗ trợ tiếng Việt có dấu hoặc không dấu, theo mã hoặc tên</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="VD: cau truc du lieu, 001906..."
                className="pl-9"
                aria-label="Tìm kiếm học phần CTĐT"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Elective groups selector */}
      {electiveGroupsWithOptions.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {electiveGroupsWithOptions.map((group) => {
            const selectedIds = electiveDraft[group.groupId] ?? group.selectedCourseIds ?? [];
            const selectedCredits = group.options
              .filter((o) => selectedIds.includes(o.id))
              .reduce((sum, o) => sum + o.creditsTotal, 0);
            const errMsg = electiveErrors[group.groupId];

            return (
              <Card key={group.groupId} className="border-primary/20">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <Layers className="h-4 w-4 text-primary" />
                        {group.name}
                      </CardTitle>
                      <CardDescription className="text-xs mt-1">
                        Chọn đúng {group.pickCount} môn · Tổng tín chỉ hợp lệ: {group.creditsMin}–{group.creditsMax} TC
                      </CardDescription>
                    </div>
                    <Badge
                      variant={
                        selectedIds.length === group.pickCount &&
                        selectedCredits >= group.creditsMin &&
                        selectedCredits <= group.creditsMax
                          ? 'default'
                          : 'outline'
                      }
                    >
                      {selectedIds.length}/{group.pickCount} môn · {selectedCredits} TC
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {group.options.map((opt) => {
                      const checked = selectedIds.includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-center justify-between gap-3 rounded-lg border p-2.5 text-xs cursor-pointer transition-colors ${
                            checked ? 'border-primary bg-primary/5' : 'hover:bg-muted/40'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleElectiveCourse(group, opt.id)}
                            />
                            <div className="truncate">
                              <span className="font-mono text-[11px] text-muted-foreground mr-1.5">
                                {opt.courseCode}
                              </span>
                              <span className="font-medium">{opt.nameVi}</span>
                            </div>
                          </div>
                          <Badge variant="secondary" className="shrink-0">
                            {opt.creditsTotal} TC
                          </Badge>
                        </label>
                      );
                    })}
                  </div>
                  {errMsg && (
                    <p className="text-xs text-destructive flex items-center gap-1.5" role="alert">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {errMsg}
                    </p>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    disabled={saveElectiveMutation.isPending}
                    onClick={() =>
                      saveElectiveMutation.mutate({
                        groupId: group.groupId,
                        courseIds: selectedIds,
                      })
                    }
                  >
                    Lưu lựa chọn {group.code}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Semester-by-semester courses */}
      {detailLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 rounded-xl bg-muted animate-pulse" />
          ))}
        </div>
      ) : coursesBySemester.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Không tìm thấy học phần nào khớp với từ khóa &ldquo;{debouncedQuery}&rdquo;.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {coursesBySemester.map(([sem, courses]) => {
            const semProg = semesterProgressMap.get(sem);
            const isCurrentSem = enrollment?.currentSemester === sem;

            return (
              <Card key={sem} className={isCurrentSem ? 'border-primary/50 shadow-sm' : undefined}>
                <CardHeader className="pb-3 border-b bg-muted/20">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base">Học kỳ {sem}</CardTitle>
                      {isCurrentSem && (
                        <Badge className="text-[11px]">
                          <Sparkles className="mr-1 h-3 w-3" /> Học kỳ hiện tại
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {courses.length} học phần
                      {semProg ? ` · ${semProg.completedCredits}/${semProg.totalCredits} TC hoàn thành` : ''}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {courses.map((course) => {
                    const prog = progressByCode.get(course.courseCode);
                    const pct = prog?.progressPct ?? 0;

                    return (
                      <div
                        key={course.id}
                        className="rounded-xl border p-3.5 flex flex-col justify-between gap-3 bg-card"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="outline" className="font-mono text-[11px]">
                                  {course.courseCode}
                                </Badge>
                                <Badge variant="secondary" className="text-[11px]">
                                  {requirementLabel(course.requirement)}
                                </Badge>
                                <Badge variant="outline" className="text-[11px]">
                                  {course.creditsTotal} TC
                                </Badge>
                                {course.contentStatus === 'pending' && (
                                  <Badge
                                    variant="outline"
                                    className="text-[11px] border-amber-500/40 text-amber-700 dark:text-amber-300"
                                  >
                                    {course.contentBadge || 'Đang bổ sung'}
                                  </Badge>
                                )}
                              </div>
                              <h3 className="font-semibold text-sm leading-snug">{course.nameVi}</h3>
                              <p className="text-[11px] text-muted-foreground">
                                LT: {course.creditsTheory} · TH: {course.creditsPractice} · Tự học: {course.creditsSelf}
                              </p>
                            </div>
                            {prog?.completed && (
                              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                            )}
                          </div>

                          {course.prerequisites.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                              <span>Tiên quyết:</span>
                              {course.prerequisites.map((code) => (
                                <Badge key={code} variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                                  {code}
                                </Badge>
                              ))}
                            </div>
                          )}

                          {prog?.prerequisiteWarning && (
                            <div className="rounded-md bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>{prog.prerequisiteWarning}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 pt-2 border-t">
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span>Tiến độ học phần</span>
                            <span className="font-semibold text-foreground">{pct}%</span>
                          </div>
                          <Progress value={pct} className="h-1.5" />

                          {course.modules.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {course.modules.map((m) => (
                                <Button key={m.moduleCode} asChild size="sm" variant="outline" className="h-7 text-xs">
                                  <Link href={`/roadmap/${moduleTrackSlug(m.moduleCode)}/module/${m.moduleCode}`}>
                                    <BookOpen className="mr-1 h-3 w-3" />
                                    Vào học {m.moduleCode}
                                    {m.coverage === 'partial' ? ' (Một phần)' : ''}
                                    <ExternalLink className="ml-1 h-3 w-3 opacity-70" />
                                  </Link>
                                </Button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
