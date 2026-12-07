'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit3,
  EyeOff,
  FileSpreadsheet,
  History,
  Lock,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  programsService,
  type AdminProgramCourse,
  type ProgramImportPreview,
} from '@/services/programs.service';

export function ProgramEditorView({
  mode,
  programCode = 'dhtb-cntt',
}: {
  mode: 'admin' | 'teacher';
  programCode?: string;
}) {
  const queryClient = useQueryClient();
  const isAdmin = mode === 'admin';
  const [editingCourse, setEditingCourse] = useState<AdminProgramCourse | null>(null);
  const [editNameVi, setEditNameVi] = useState('');
  const [editSemester, setEditSemester] = useState(1);
  const [editCredits, setEditCredits] = useState(3);
  const [editPrereqs, setEditPrereqs] = useState('');
  const [editInScope, setEditInScope] = useState(true);
  const [editExcludeReason, setEditExcludeReason] = useState('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<ProgramImportPreview | null>(null);

  const { data: program, isLoading, error } = useQuery({
    queryKey: ['programs', mode, programCode],
    queryFn: () => (isAdmin ? programsService.adminGetProgram(programCode) : programsService.teacherGetProgram(programCode)),
  });

  const openEditor = (course: AdminProgramCourse) => {
    setEditingCourse(course);
    setEditNameVi(course.nameVi);
    setEditSemester(course.semesterSuggested ?? 1);
    setEditCredits(course.creditsTotal);
    setEditPrereqs(course.prerequisites.join(', '));
    setEditInScope(course.isInScope);
    setEditExcludeReason(course.excludeReason ?? '');
  };

  const saveCourseMutation = useMutation({
    mutationFn: () => {
      if (!editingCourse) throw new Error('No course selected');
      const prereqs = editPrereqs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        nameVi: editNameVi,
        semesterSuggested: editSemester,
        creditsTotal: editCredits,
        prerequisiteCodes: prereqs,
        ...(isAdmin
          ? {
              isInScope: editInScope,
              excludeReason: editInScope ? null : editExcludeReason,
            }
          : {}),
      };
      return isAdmin
        ? programsService.adminUpdateCourse(programCode, editingCourse.id, payload)
        : programsService.teacherUpdateCourse(programCode, editingCourse.id, payload);
    },
    onSuccess: () => {
      toast.success('Đã lưu cập nhật học phần.');
      setEditingCourse(null);
      queryClient.invalidateQueries({ queryKey: ['programs'] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể lưu học phần.');
    },
  });

  const publishMutation = useMutation({
    mutationFn: () => programsService.adminPublishProgram(programCode),
    onSuccess: (res) => {
      toast.success(`Đã xuất bản CTĐT phiên bản v${res.version}.`);
      if (res.warnings?.length) {
        res.warnings.forEach((w) => toast.warning(w));
      }
      queryClient.invalidateQueries({ queryKey: ['programs'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Xuất bản thất bại.'),
  });

  const revertMutation = useMutation({
    mutationFn: (version: number) => programsService.adminRevertProgram(programCode, version),
    onSuccess: (res) => {
      toast.success(`Đã khôi phục về v${res.revertedTo} (phiên bản mới v${res.version}).`);
      queryClient.invalidateQueries({ queryKey: ['programs'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Khôi phục thất bại.'),
  });

  const previewMutation = useMutation({
    mutationFn: (file: File) => programsService.adminImportPreview(programCode, file),
    onSuccess: (res) => {
      setImportPreview(res);
      toast.success(`Đã phân tích ${res.totalParsed} học phần từ tệp.`);
    },
    onError: (err: any) => toast.error(err?.message || 'Không thể đọc tệp import.'),
  });

  const applyImportMutation = useMutation({
    mutationFn: (file: File) => programsService.adminImportApply(programCode, file),
    onSuccess: (res) => {
      toast.success(`Đã áp dụng import: +${res.addedCount} mới, ~${res.updatedCount} cập nhật.`);
      setImportPreview(null);
      setImportFile(null);
      queryClient.invalidateQueries({ queryKey: ['programs'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Áp dụng import thất bại.'),
  });

  if (error) {
    return (
      <Card className="max-w-3xl mx-auto">
        <CardHeader>
          <CardTitle>Không thể truy cập trình soạn CTĐT</CardTitle>
          <CardDescription>{(error as Error).message || 'Bạn không có quyền truy cập trang này.'}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title={isAdmin ? 'Quản trị Chương trình đào tạo (CTĐT)' : 'Chỉnh sửa học phần CTĐT được phân công'}
        description={
          program
            ? `${program.nameVi} (${program.code}) · Phiên bản v${program.version} · ${program.courses.length} học phần`
            : 'Quản lý học phần, tiên quyết, phạm vi hiển thị và phiên bản CTĐT.'
        }
        actions={
          isAdmin ? (
            <Button size="sm" onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending}>
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              {publishMutation.isPending ? 'Đang xuất bản...' : 'Xuất bản phiên bản mới'}
            </Button>
          ) : undefined
        }
      />

      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                Import cập nhật từ .docx / .xlsx
              </CardTitle>
              <CardDescription className="text-xs">
                Xem trước diff trước khi áp dụng; không làm mất dữ liệu đăng ký của sinh viên.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="file"
                  accept=".docx,.xlsx"
                  onChange={(e) => {
                    setImportFile(e.target.files?.[0] ?? null);
                    setImportPreview(null);
                  }}
                  className="max-w-xs text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!importFile || previewMutation.isPending}
                  onClick={() => importFile && previewMutation.mutate(importFile)}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  Xem trước diff
                </Button>
                {importPreview && importFile && (
                  <Button
                    size="sm"
                    disabled={applyImportMutation.isPending}
                    onClick={() => applyImportMutation.mutate(importFile)}
                  >
                    Áp dụng import
                  </Button>
                )}
              </div>
              {importPreview && (
                <div className="rounded-lg border p-3 text-xs bg-muted/20 space-y-1">
                  <p className="font-semibold">
                    Tổng đọc được: {importPreview.totalParsed} · Thêm mới: {importPreview.added.length} · Cập nhật:{' '}
                    {importPreview.updated.length} · Giữ nguyên: {importPreview.unchangedCount}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <History className="h-4 w-4 text-primary" />
                Lịch sử phiên bản CTĐT
              </CardTitle>
              <CardDescription className="text-xs">
                Khôi phục nhanh về một phiên bản đã xuất bản trước đó.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 max-h-40 overflow-y-auto">
              {!program?.versions?.length ? (
                <p className="text-xs text-muted-foreground">Chưa có bản snapshot nào được xuất bản.</p>
              ) : (
                program.versions.map((v) => (
                  <div key={v.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold">v{v.version}</span>
                      <span className="text-muted-foreground ml-2">{v.note || 'Snapshot'}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      disabled={revertMutation.isPending}
                      onClick={() => revertMutation.mutate(v.version)}
                    >
                      <RotateCcw className="mr-1 h-3 w-3" /> Khôi phục
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {editingCourse && (
        <Card className="border-primary/50 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Chỉnh sửa học phần: {editingCourse.courseCode} — {editingCourse.nameVi}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <Label>Tên học phần (VI)</Label>
              <Input value={editNameVi} onChange={(e) => setEditNameVi(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Học kỳ gợi ý</Label>
              <Input
                type="number"
                min={1}
                max={12}
                value={editSemester}
                onChange={(e) => setEditSemester(Number(e.target.value) || 1)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tổng tín chỉ</Label>
              <Input
                type="number"
                min={0}
                max={30}
                value={editCredits}
                onChange={(e) => setEditCredits(Number(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label>Mã học phần tiên quyết (phân cách bởi dấu phẩy)</Label>
              <Input
                value={editPrereqs}
                onChange={(e) => setEditPrereqs(e.target.value)}
                placeholder="VD: 001603, 003424"
              />
            </div>
            {isAdmin && (
              <>
                <div className="space-y-1.5">
                  <Label>Phạm vi hiển thị</Label>
                  <select
                    className="w-full h-9 rounded-md border bg-background px-3 text-xs"
                    value={editInScope ? 'in' : 'out'}
                    onChange={(e) => setEditInScope(e.target.value === 'in')}
                  >
                    <option value="in">Trong phạm vi (hiển thị cho sinh viên)</option>
                    <option value="out">Ngoài phạm vi (ẩn khỏi sinh viên)</option>
                  </select>
                </div>
                {!editInScope && (
                  <div className="space-y-1.5 md:col-span-3">
                    <Label>Lý do ngoài phạm vi (bắt buộc khi ẩn)</Label>
                    <Input
                      value={editExcludeReason}
                      onChange={(e) => setEditExcludeReason(e.target.value)}
                      placeholder="VD: Môn chung M1/M2 ngoài chuyên ngành CNTT"
                    />
                  </div>
                )}
              </>
            )}
            <div className="md:col-span-3 flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setEditingCourse(null)}>
                Hủy
              </Button>
              <Button size="sm" onClick={() => saveCourseMutation.mutate()} disabled={saveCourseMutation.isPending}>
                <Save className="mr-1.5 h-3.5 w-3.5" /> Lưu thay đổi
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Danh sách học phần CTĐT</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="h-48 rounded-xl bg-muted animate-pulse" />
          ) : (
            <div className="space-y-2">
              {(program?.courses ?? []).map((c) => (
                <div
                  key={c.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs ${
                    !c.isInScope ? 'bg-muted/40 opacity-80' : 'bg-card'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {c.courseCode}
                      </Badge>
                      <Badge variant="secondary" className="text-[11px]">
                        HK {c.semesterSuggested ?? '-'}
                      </Badge>
                      <Badge variant="outline" className="text-[11px]">
                        {c.creditsTotal} TC
                      </Badge>
                      {!c.isInScope && (
                        <Badge variant="destructive" className="text-[11px]">
                          <EyeOff className="mr-1 h-3 w-3" /> Ngoài phạm vi: {c.excludeReason || 'Chưa rõ'}
                        </Badge>
                      )}
                    </div>
                    <p className="font-semibold text-sm">{c.nameVi}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!c.canEdit}
                    onClick={() => openEditor(c)}
                    className="h-8 text-xs"
                  >
                    {c.canEdit ? (
                      <>
                        <Edit3 className="mr-1 h-3.5 w-3.5" /> Sửa
                      </>
                    ) : (
                      <>
                        <Lock className="mr-1 h-3.5 w-3.5" /> Không phân công
                      </>
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
