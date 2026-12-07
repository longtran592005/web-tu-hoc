'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  CheckCircle2,
  Eye,
  GitBranch,
  History,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Link } from '@/i18n/navigation';
import { fieldsService, type FieldModuleItem, type FieldStudentRow } from '@/services/fields.service';

export function FieldsManagementView({ mode }: { mode: 'admin' | 'teacher' }) {
  const queryClient = useQueryClient();
  const isAdmin = mode === 'admin';
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [studentQuery, setStudentQuery] = useState('');
  const [previewAsStudent, setPreviewAsStudent] = useState(false);

  // Edit field info state
  const [fieldTitle, setFieldTitle] = useState('');
  const [fieldStatus, setFieldStatus] = useState('active');
  const [fieldWeeks, setFieldWeeks] = useState(20);

  // Add module state
  const [addModCode, setAddModCode] = useState('');
  const [addModRole, setAddModRole] = useState('core');
  const [addModTier, setAddModTier] = useState('A');

  // Prerequisite editor
  const [prereqSrc, setPrereqSrc] = useState('');
  const [prereqDst, setPrereqDst] = useState('');
  const [prereqError, setPrereqError] = useState<string | null>(null);

  // Override modal state
  const [overrideTarget, setOverrideTarget] = useState<FieldStudentRow | null>(null);
  const [ovModCode, setOvModCode] = useState('FND-01');
  const [ovAction, setOvAction] = useState('skip');
  const [ovReason, setOvReason] = useState('');

  // Onboarding settings
  const [maxFields, setMaxFields] = useState(2);
  const [skipThreshold, setSkipThreshold] = useState(75);
  const [reqFoundation, setReqFoundation] = useState(false);

  const { data: fields = [], isLoading: listLoading } = useQuery({
    queryKey: ['fields', 'list'],
    queryFn: () => fieldsService.listFields(),
  });

  useEffect(() => {
    if (!selectedCode && fields.length > 0) {
      setSelectedCode(fields[0].code);
    }
  }, [fields, selectedCode]);

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['fields', 'detail', selectedCode],
    queryFn: () => fieldsService.getFieldDetail(selectedCode),
    enabled: Boolean(selectedCode),
  });

  const { data: students = [] } = useQuery({
    queryKey: ['fields', 'students', selectedCode, studentQuery],
    queryFn: () => fieldsService.listFieldStudents(selectedCode, studentQuery.trim() || undefined),
    enabled: Boolean(selectedCode),
  });

  const { data: analytics } = useQuery({
    queryKey: ['fields', 'analytics', selectedCode],
    queryFn: () => fieldsService.getFieldAnalytics(selectedCode),
    enabled: Boolean(selectedCode),
  });

  useEffect(() => {
    if (!detail) return;
    setFieldTitle(detail.title);
    setFieldStatus(detail.status);
    setFieldWeeks(detail.standardWeeks);
    setMaxFields(detail.onboardingSettings.maxFieldsPerStudent);
    setSkipThreshold(detail.onboardingSettings.placementSkipThresholdPct);
    setReqFoundation(detail.onboardingSettings.requireFoundationBeforeCore);
    if (!addModCode && detail.catalogModules.length > 0) {
      setAddModCode(detail.catalogModules[0].code);
    }
    if (detail.modules.length >= 2) {
      setPrereqSrc(detail.modules[0].moduleCode);
      setPrereqDst(detail.modules[1].moduleCode);
    }
  }, [detail]);

  const invalidateAll = () => queryClient.invalidateQueries({ queryKey: ['fields'] });

  const updateFieldMut = useMutation({
    mutationFn: () =>
      fieldsService.updateField(selectedCode, {
        title: fieldTitle,
        status: fieldStatus,
        standardWeeks: fieldWeeks,
      }),
    onSuccess: () => {
      toast.success('Đã cập nhật thông tin lĩnh vực.');
      invalidateAll();
    },
    onError: (e: any) => toast.error(e?.message || 'Không thể cập nhật lĩnh vực.'),
  });

  const addModMut = useMutation({
    mutationFn: () =>
      fieldsService.addModule(selectedCode, {
        moduleCode: addModCode,
        role: addModRole,
        isRequired: true,
        tier: addModTier,
      }),
    onSuccess: () => {
      toast.success(`Đã thêm học phần ${addModCode} vào ${selectedCode}.`);
      invalidateAll();
    },
    onError: (e: any) => toast.error(e?.message || 'Không thể thêm học phần.'),
  });

  const removeModMut = useMutation({
    mutationFn: (moduleCode: string) => fieldsService.removeModule(selectedCode, moduleCode),
    onSuccess: () => {
      toast.success('Đã gỡ học phần khỏi lĩnh vực.');
      invalidateAll();
    },
    onError: (e: any) => toast.error(e?.message || 'Không thể gỡ học phần.'),
  });

  const reorderMut = useMutation({
    mutationFn: (codes: string[]) => fieldsService.reorderModules(selectedCode, codes),
    onSuccess: () => {
      toast.success('Đã cập nhật thứ tự học phần.');
      invalidateAll();
    },
    onError: (e: any) => toast.error(e?.message || 'Không thể đổi thứ tự.'),
  });

  const savePrereqsMut = useMutation({
    mutationFn: (edges: Array<{ sourceModuleCode: string; targetModuleCode: string }>) =>
      fieldsService.updatePrerequisites(selectedCode, edges),
    onSuccess: () => {
      setPrereqError(null);
      toast.success('Đã lưu quan hệ tiên quyết.');
      invalidateAll();
    },
    onError: (e: any) => {
      const msg = e?.message || 'Đồ thị tiên quyết không hợp lệ.';
      setPrereqError(msg);
      toast.error(msg);
    },
  });

  const overrideMut = useMutation({
    mutationFn: () => {
      if (!overrideTarget) throw new Error('No student');
      return fieldsService.overrideStudentPath(overrideTarget.userId, {
        trackCode: selectedCode,
        moduleCode: ovModCode,
        action: ovAction,
        reason: ovReason || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Đã điều chỉnh lộ trình sinh viên và gửi thông báo.');
      setOverrideTarget(null);
      setOvReason('');
      invalidateAll();
    },
    onError: (e: any) => toast.error(e?.message || 'Không thể điều chỉnh lộ trình.'),
  });

  const saveOnboardingMut = useMutation({
    mutationFn: () =>
      fieldsService.updateOnboardingSettings({
        maxFieldsPerStudent: maxFields,
        placementSkipThresholdPct: skipThreshold,
        requireFoundationBeforeCore: reqFoundation,
      }),
    onSuccess: () => {
      toast.success('Đã lưu quy tắc Onboarding.');
      invalidateAll();
    },
    onError: (e: any) => toast.error(e?.message || 'Không thể lưu Onboarding.'),
  });

  const publishMut = useMutation({
    mutationFn: () => fieldsService.publishField(selectedCode),
    onSuccess: (res) => {
      toast.success(`Đã xuất bản ${selectedCode} v${res.version} (giữ nguyên tiến độ ${res.affectedStudentsCount} sinh viên).`);
      invalidateAll();
    },
    onError: (e: any) => toast.error(e?.message || 'Xuất bản thất bại.'),
  });

  const revertMut = useMutation({
    mutationFn: (version: number) => fieldsService.revertField(selectedCode, version),
    onSuccess: (res) => {
      toast.success(`Đã hoàn tác về phiên bản v${res.revertedTo}.`);
      invalidateAll();
    },
    onError: (e: any) => toast.error(e?.message || 'Hoàn tác thất bại.'),
  });

  const moveModule = (modules: FieldModuleItem[], index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= modules.length) return;
    const copy = [...modules];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    reorderMut.mutate(copy.map((m) => m.moduleCode));
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title={isAdmin ? 'Quản lý Lộ trình theo Lĩnh vực' : 'Lộ trình Lĩnh vực (Phạm vi Giảng viên)'}
        description="Quản lý chi tiết thứ tự học phần, tiên quyết, quy tắc onboarding, điều chỉnh lộ trình sinh viên và phân tích."
        actions={
          selectedCode ? (
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setPreviewAsStudent((v) => !v)}>
                <Eye className="mr-1.5 h-4 w-4" />
                {previewAsStudent ? 'Đóng xem trước' : 'Xem trước như sinh viên'}
              </Button>
              {isAdmin && (
                <Button size="sm" onClick={() => publishMut.mutate()} disabled={publishMut.isPending}>
                  <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  Xuất bản phiên bản
                </Button>
              )}
            </div>
          ) : undefined
        }
      />

      {/* Fields selector strip */}
      {listLoading ? (
        <div className="h-24 rounded-xl bg-muted animate-pulse" />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {fields.map((f) => {
            const active = f.code === selectedCode;
            return (
              <button
                key={f.code}
                type="button"
                onClick={() => setSelectedCode(f.code)}
                className={`text-left rounded-xl border p-3 transition-all ${
                  active ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'bg-card hover:border-primary/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {f.code}
                  </Badge>
                  <Badge variant={f.status === 'active' ? 'secondary' : 'destructive'} className="text-[10px]">
                    {f.status === 'active' ? 'Hoạt động' : 'Ẩn'}
                  </Badge>
                </div>
                <p className="font-semibold text-sm mt-1.5 line-clamp-1">{f.title}</p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {f.moduleCount} học phần · {f.studentCount} sinh viên · {f.standardWeeks} tuần
                </p>
              </button>
            );
          })}
        </div>
      )}

      {detailLoading || !detail ? (
        <div className="h-72 rounded-xl bg-muted animate-pulse" />
      ) : previewAsStudent ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-base">Xem trước lộ trình {detail.code} (Góc nhìn sinh viên)</CardTitle>
            <CardDescription>{detail.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {detail.modules.map((m, idx) => (
              <div key={m.id} className="flex items-center justify-between rounded-lg border p-3 text-xs">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono">{idx + 1}. {m.moduleCode}</Badge>
                  <span className="font-semibold">{m.title}</span>
                  <Badge variant="secondary">{m.role}</Badge>
                </div>
                <span className="text-muted-foreground">{m.totalWeeks} tuần · Tầng {m.tier}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="modules" className="space-y-4">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="modules" className="gap-1.5 text-xs">
              <Layers className="h-3.5 w-3.5" /> Học phần & Thứ tự ({detail.modules.length})
            </TabsTrigger>
            <TabsTrigger value="prereqs" className="gap-1.5 text-xs">
              <GitBranch className="h-3.5 w-3.5" /> Tiên quyết ({detail.prerequisites.length})
            </TabsTrigger>
            <TabsTrigger value="students" className="gap-1.5 text-xs">
              <Users className="h-3.5 w-3.5" /> Sinh viên ({students.length})
            </TabsTrigger>
            <TabsTrigger value="analytics" className="gap-1.5 text-xs">
              <BarChart3 className="h-3.5 w-3.5" /> Phân tích & Onboarding
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Modules & Order */}
          <TabsContent value="modules" className="space-y-4">
            {isAdmin && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Thông tin lĩnh vực {detail.code}</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
                  <div className="sm:col-span-2 space-y-1">
                    <Label>Tên lĩnh vực</Label>
                    <Input value={fieldTitle} onChange={(e) => setFieldTitle(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Số tuần chuẩn</Label>
                    <Input type="number" min={1} value={fieldWeeks} onChange={(e) => setFieldWeeks(Number(e.target.value) || 1)} />
                  </div>
                  <div className="flex gap-2">
                    <select
                      className="h-9 rounded-md border bg-background px-2.5 text-xs flex-1"
                      value={fieldStatus}
                      onChange={(e) => setFieldStatus(e.target.value)}
                    >
                      <option value="active">Hoạt động</option>
                      <option value="hidden">Ẩn</option>
                    </select>
                    <Button size="sm" onClick={() => updateFieldMut.mutate()} disabled={updateFieldMut.isPending}>
                      <Save className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {isAdmin && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Thêm học phần vào {detail.code}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap items-end gap-2 text-xs">
                  <div className="space-y-1 min-w-[220px]">
                    <Label>Chọn học phần (77+ học phần)</Label>
                    <select
                      className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
                      value={addModCode}
                      onChange={(e) => setAddModCode(e.target.value)}
                    >
                      {detail.catalogModules.map((cm) => (
                        <option key={cm.code} value={cm.code}>
                          {cm.code} — {cm.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Vai trò</Label>
                    <select
                      className="h-9 rounded-md border bg-background px-2.5 text-xs"
                      value={addModRole}
                      onChange={(e) => setAddModRole(e.target.value)}
                    >
                      <option value="foundation">Foundation</option>
                      <option value="core">Core</option>
                      <option value="elective">Elective</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Tầng</Label>
                    <select
                      className="h-9 rounded-md border bg-background px-2.5 text-xs"
                      value={addModTier}
                      onChange={(e) => setAddModTier(e.target.value)}
                    >
                      <option value="A">Tầng A</option>
                      <option value="B">Tầng B</option>
                    </select>
                  </div>
                  <Button size="sm" onClick={() => addModMut.mutate()} disabled={addModMut.isPending}>
                    <Plus className="mr-1 h-3.5 w-3.5" /> Thêm học phần
                  </Button>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Danh sách học phần theo thứ tự học</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {detail.modules.map((m, idx) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <Badge variant="outline" className="font-mono">
                        #{idx + 1} · {m.moduleCode}
                      </Badge>
                      <span className="font-semibold text-sm">{m.title}</span>
                      <Badge variant="secondary">{m.role}</Badge>
                      <Badge variant="outline">Tầng {m.tier}</Badge>
                      <span className="text-muted-foreground">{m.totalWeeks} tuần</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                        <Link href={`/${mode}/curriculum?module=${m.moduleCode}`}>Mở trình soạn tuần</Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        disabled={idx === 0 || (!isAdmin && !m.canEdit)}
                        onClick={() => moveModule(detail.modules, idx, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        disabled={idx === detail.modules.length - 1 || (!isAdmin && !m.canEdit)}
                        onClick={() => moveModule(detail.modules, idx, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      {isAdmin ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-destructive"
                          onClick={() => removeModMut.mutate(m.moduleCode)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : !m.canEdit ? (
                        <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                      ) : null}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2: Prerequisites */}
          <TabsContent value="prereqs" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Quan hệ tiên quyết (DAG) trong {detail.code}</CardTitle>
                <CardDescription className="text-xs">
                  Hệ thống kiểm tra chu trình trước khi lưu (trả lỗi 422 nếu tạo vòng lặp).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {isAdmin && detail.modules.length >= 2 && (
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                      <Label>Học phần trước (nguồn)</Label>
                      <select className="h-9 rounded-md border bg-background px-2.5" value={prereqSrc} onChange={(e) => setPrereqSrc(e.target.value)}>
                        {detail.modules.map((m) => (
                          <option key={m.moduleCode} value={m.moduleCode}>{m.moduleCode}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Học phần sau (đích)</Label>
                      <select className="h-9 rounded-md border bg-background px-2.5" value={prereqDst} onChange={(e) => setPrereqDst(e.target.value)}>
                        {detail.modules.map((m) => (
                          <option key={m.moduleCode} value={m.moduleCode}>{m.moduleCode}</option>
                        ))}
                      </select>
                    </div>
                    <Button
                      size="sm"
                      onClick={() =>
                        savePrereqsMut.mutate([
                          ...detail.prerequisites,
                          { sourceModuleCode: prereqSrc, targetModuleCode: prereqDst },
                        ])
                      }
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" /> Thêm cạnh tiên quyết
                    </Button>
                  </div>
                )}
                {prereqError && (
                  <p className="text-destructive font-medium" role="alert">
                    {prereqError}
                  </p>
                )}
                <div className="space-y-1.5">
                  {detail.prerequisites.length === 0 ? (
                    <p className="text-muted-foreground">Chưa có cạnh tiên quyết nội bộ nào trong lĩnh vực này.</p>
                  ) : (
                    detail.prerequisites.map((e, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-lg border px-3 py-2">
                        <span>
                          <Badge variant="outline" className="font-mono mr-2">{e.sourceModuleCode}</Badge>
                          →
                          <Badge variant="outline" className="font-mono ml-2">{e.targetModuleCode}</Badge>
                        </span>
                        {isAdmin && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-destructive"
                            onClick={() =>
                              savePrereqsMut.mutate(detail.prerequisites.filter((_, i) => i !== idx))
                            }
                          >
                            Xóa
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: Students & Overrides */}
          <TabsContent value="students" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">Sinh viên đang học {detail.code}</CardTitle>
                  <div className="relative w-64">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={studentQuery}
                      onChange={(e) => setStudentQuery(e.target.value)}
                      placeholder="Tìm mã SV hoặc tên..."
                      className="pl-8 h-8 text-xs"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {overrideTarget && (
                  <div className="rounded-xl border border-primary/50 bg-primary/5 p-3 space-y-3 mb-3">
                    <p className="font-semibold">
                      Điều chỉnh lộ trình cho: {overrideTarget.studentCode} — {overrideTarget.fullName}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select className="h-9 rounded-md border bg-background px-2.5" value={ovModCode} onChange={(e) => setOvModCode(e.target.value)}>
                        {detail.modules.map((m) => (
                          <option key={m.moduleCode} value={m.moduleCode}>{m.moduleCode} — {m.title}</option>
                        ))}
                      </select>
                      <select className="h-9 rounded-md border bg-background px-2.5" value={ovAction} onChange={(e) => setOvAction(e.target.value)}>
                        <option value="skip">Bỏ qua (skip)</option>
                        <option value="remove">Gỡ khỏi lộ trình (remove)</option>
                        <option value="add">Thêm bổ sung (add)</option>
                        <option value="reset">Đặt lại (reset)</option>
                      </select>
                      <Input value={ovReason} onChange={(e) => setOvReason(e.target.value)} placeholder="Lý do điều chỉnh..." />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setOverrideTarget(null)}>Hủy</Button>
                      <Button size="sm" onClick={() => overrideMut.mutate()} disabled={overrideMut.isPending}>
                        Xác nhận điều chỉnh
                      </Button>
                    </div>
                  </div>
                )}

                {students.length === 0 ? (
                  <p className="text-muted-foreground">Chưa có sinh viên nào đăng ký lĩnh vực này.</p>
                ) : (
                  students.map((s) => (
                    <div key={s.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                      <div className="space-y-1 min-w-[200px]">
                        <p className="font-semibold">
                          <span className="font-mono mr-2">{s.studentCode}</span>
                          {s.fullName}
                        </p>
                        <div className="flex items-center gap-2">
                          <Progress value={s.progressPct} className="w-32 h-1.5" />
                          <span>{s.progressPct}% · {s.weeklyHours}h/tuần</span>
                        </div>
                        {s.overrides.length > 0 && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            Điều chỉnh: {s.overrides.map((o) => `${o.action}(${o.moduleCode})`).join(', ')}
                          </p>
                        )}
                      </div>
                      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setOverrideTarget(s)}>
                        Điều chỉnh lộ trình sinh viên
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 4: Analytics, Onboarding & Versions */}
          <TabsContent value="analytics" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Phân tích lĩnh vực {detail.code}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p>Số sinh viên đăng ký: <strong>{analytics?.enrollmentCount ?? detail.studentCount}</strong></p>
                <p>Số sinh viên hoàn thành: <strong>{analytics?.completedCount ?? 0}</strong></p>
                <p>Thời lượng trung bình: <strong>{analytics?.avgWeeklyHours ?? 0} giờ/tuần</strong></p>
              </CardContent>
            </Card>

            {isAdmin && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Settings2 className="h-4 w-4 text-primary" /> Quy tắc Onboarding
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label>Số lĩnh vực tối đa / SV</Label>
                      <Input type="number" min={1} max={6} value={maxFields} onChange={(e) => setMaxFields(Number(e.target.value) || 2)} />
                    </div>
                    <div className="space-y-1">
                      <Label>Ngưỡng kiểm tra đầu vào (%)</Label>
                      <Input type="number" min={0} max={100} value={skipThreshold} onChange={(e) => setSkipThreshold(Number(e.target.value) || 75)} />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reqFoundation}
                      onChange={(e) => setReqFoundation(e.target.checked)}
                    />
                    <span>Bắt buộc hoàn thành Foundation trước khi mở Core</span>
                  </label>
                  <Button size="sm" onClick={() => saveOnboardingMut.mutate()} disabled={saveOnboardingMut.isPending}>
                    Lưu quy tắc Onboarding
                  </Button>
                </CardContent>
              </Card>
            )}

            {isAdmin && (
              <Card className="lg:col-span-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4 text-primary" /> Lịch sử phiên bản lĩnh vực
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {detail.versions.length === 0 ? (
                    <p className="text-muted-foreground">Chưa có phiên bản snapshot nào.</p>
                  ) : (
                    detail.versions.map((v) => (
                      <div key={v.id} className="flex items-center justify-between rounded-lg border px-3 py-2">
                        <span>
                          <strong>v{v.version}</strong> — {v.note || 'Snapshot'}
                        </span>
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => revertMut.mutate(v.version)}>
                          <RotateCcw className="mr-1 h-3 w-3" /> Hoàn tác
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
