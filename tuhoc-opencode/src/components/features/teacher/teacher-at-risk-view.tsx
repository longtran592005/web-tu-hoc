'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Info,
  Mail,
  Search,
  ShieldAlert,
  Table as TableIcon,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { classOptionLabel } from '@/lib/school';
import { useAuth } from '@/hooks/use-auth';
import { ForbiddenView } from '@/components/common/forbidden-view';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { adminService, usersService } from '@/services';
import { teacherAnalyticsService } from '@/services/teacher-analytics.service';
import type { StudentEvaluationResult, StudentRiskItem } from '@/types';

export function TeacherAtRiskView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('teacher.atRisk');
  const tNav = useTranslations('nav');
  const { user, initialized } = useAuth();

  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedRiskFilter, setSelectedRiskFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showTableAlt, setShowTableAlt] = useState(false);
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);

  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  // Lớp được phân công
  const assignedClassesQuery = useQuery({
    queryKey: ['teacher', 'assigned-classes', user?.id],
    queryFn: () => teacherAnalyticsService.getAssignedClasses(),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  const assignedClasses = useMemo(() => assignedClassesQuery.data ?? [], [assignedClassesQuery.data]);
  const isAdmin = user?.role === 'admin';

  // Kiểm tra quyền đối với lớp được chọn
  const isClassUnauthorized = useMemo(() => {
    if (!user || isAdmin || selectedClass === 'all') return false;
    if (assignedClasses.length > 0 && !assignedClasses.includes(selectedClass)) {
      return true;
    }
    return false;
  }, [user, isAdmin, selectedClass, assignedClasses]);

  // Danh sách sinh viên rủi ro
  const risksQuery = useQuery({
    queryKey: ['teacher', 'student-risks', selectedClass],
    queryFn: () =>
      teacherAnalyticsService.listStudentRisks(
        selectedClass !== 'all' ? { className: selectedClass } : undefined,
      ),
    enabled: Boolean(user && isTeacherOrAdmin && !isClassUnauthorized),
  });

  // Chi tiết sinh viên khi mở modal (GHI NHẬT KÝ KIỂM TOÁN AuditLog)
  const studentDetailQuery = useQuery({
    queryKey: ['teacher', 'student-risk-detail', detailStudentId],
    queryFn: () => teacherAnalyticsService.getStudentRiskDetail(detailStudentId!),
    enabled: Boolean(detailStudentId && isTeacherOrAdmin),
  });

  const queryClient = useQueryClient();
  const pendingStudentsQuery = useQuery({
    queryKey: ['teacher', 'pending-students'],
    queryFn: () => usersService.list({ role: 'student', status: 'pending' }),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  const pendingStudents = useMemo(() => pendingStudentsQuery.data?.items ?? [], [pendingStudentsQuery.data]);

  const approveMutation = useMutation({
    mutationFn: (userId: string) => adminService.toggleUserStatus(userId),
    onSuccess: (updated) => {
      toast.success(`Đã phê duyệt tài khoản sinh viên ${updated.fullName} (${updated.code})`);
      queryClient.invalidateQueries({ queryKey: ['teacher', 'pending-students'] });
    },
    onError: () => toast.error('Không thể phê duyệt tài khoản'),
  });

  const allItems = useMemo(() => risksQuery.data ?? [], [risksQuery.data]);

  // Lọc theo tìm kiếm và mức rủi ro
  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (selectedRiskFilter !== 'all' && item.riskLevel !== selectedRiskFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCode = item.studentCode.toLowerCase().includes(q);
        const matchName = item.fullName.toLowerCase().includes(q);
        const matchClass = item.className.toLowerCase().includes(q);
        if (!matchCode && !matchName && !matchClass) return false;
      }
      return true;
    });
  }, [allItems, selectedRiskFilter, searchQuery]);

  const counts = useMemo(() => {
    return {
      total: allItems.length,
      high: allItems.filter((i) => i.riskLevel === 'high').length,
      medium: allItems.filter((i) => i.riskLevel === 'medium').length,
      low: allItems.filter((i) => i.riskLevel === 'low' || i.riskLevel === 'none').length,
      sufficient: allItems.filter((i) => i.dataQuality?.sufficient).length,
    };
  }, [allItems]);

  if (initialized && (!isTeacherOrAdmin || isClassUnauthorized)) {
    return <ForbiddenView />;
  }

  if (risksQuery.error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.teacher')}
        />
        <ErrorState
          title={t('title')}
          error={risksQuery.error}
          onRetry={() => void risksQuery.refetch()}
        />
      </div>
    );
  }

  // XUẤT CSV CÓ BOM UTF-8 (YÊU CẦU 7)
  const handleExportCsv = async () => {
    try {
      const csv = await teacherAnalyticsService.exportAtRiskCsv(
        selectedClass !== 'all' ? { className: selectedClass } : undefined,
      );
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `canh-bao-som-${selectedClass}-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Đã xuất tệp CSV cảnh báo sớm thành công!');
    } catch {
      toast.error('Không thể xuất tệp CSV.');
    }
  };

  return (
    <div className="space-y-6">
      {/* TIÊU ĐỀ & NÚT XUẤT CSV */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.teacher')}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-[170px]">
              <SelectValue placeholder={tUi('auto-035-chon-lop')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tUi('auto-248-tat-ca-cac-lop')}</SelectItem>
              {assignedClasses.map((cls) => (
                <SelectItem key={cls} value={cls}>
                  {classOptionLabel(cls)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button onClick={handleExportCsv} variant="outline" className="gap-2">
            <Download className="size-4" />
            {t('exportCsv')}
          </Button>
        </div>
      </div>

      {/* DANH SÁCH SINH VIÊN MỚI CHỜ PHÊ DUYỆT (Giảng viên duyệt) */}
      {pendingStudents.length > 0 ? (
        <Card className="border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                <AlertCircle className="size-5" />
                <CardTitle className="text-base font-semibold">
                  {t('pendingTitle')} ({pendingStudents.length})
                </CardTitle>
              </div>
              <Badge variant="outline" className="border-amber-500/50 text-amber-700 bg-amber-100/60 dark:bg-amber-950 dark:text-amber-300">
                {t('pendingActionNeeded')}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              {t('pendingDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border bg-background overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-muted-foreground font-medium">
                    <th className="p-2.5 font-medium">{t('studentCode')}</th>
                    <th className="p-2.5 font-medium">{t('fullName')}</th>
                    <th className="p-2.5 font-medium">{t('className')}</th>
                    <th className="p-2.5 font-medium">{t('email')}</th>
                    <th className="p-2.5 text-right font-medium">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {pendingStudents.map((stu) => (
                    <tr key={stu.id} className="hover:bg-muted/30">
                      <td className="p-2.5 font-mono font-semibold">{stu.code}</td>
                      <td className="p-2.5 font-medium">{stu.fullName}</td>
                      <td className="p-2.5">{stu.className || '—'}</td>
                      <td className="p-2.5 text-muted-foreground">{stu.email}</td>
                      <td className="p-2.5 text-right">
                        <Button
                          size="sm"
                          className="h-7 px-2.5 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => approveMutation.mutate(stu.id)}
                          disabled={approveMutation.isPending}
                        >
                          <CheckCircle2 className="size-3.5" />
                          {t('approve')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* NHÃN BẮT BUỘC (YÊU CẦU 7): "GỢI Ý HỖ TRỢ, KHÔNG PHẢI KẾT LUẬN" */}
      <div className="flex items-center gap-3 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200">
        <Info className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="text-sm font-medium">
          <strong className="underline underline-offset-2">{tUi('auto-125-luu-y-quan-trong')}</strong> {t('disclaimer')} {tUi('auto-338-he-thong-dung-mo-hinh-suy-dien-dua-tren-th')}</p>
      </div>

      {/* THẺ CHỈ SỐ MỨC RỦI RO */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t('highRisk')}
          value={counts.high}
          icon={<AlertTriangle className="size-4" />}
          accent="warning"
        />
        <StatCard
          label={t('mediumRisk')}
          value={counts.medium}
          icon={<AlertCircle className="size-4" />}
          accent="warning"
        />
        <StatCard
          label={t('lowRisk')}
          value={counts.low}
          icon={<CheckCircle2 className="size-4" />}
          accent="success"
        />
        <StatCard
          label={t('sufficientData')}
          value={`${counts.sufficient}/${counts.total}`}
          icon={<Users className="size-4" />}
          accent="info"
        />
      </div>

      {/* BỘ LỌC & DANH SÁCH SINH VIÊN */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4">
          <div>
            <CardTitle className="text-base font-semibold">{tUi('auto-053-danh-sach-canh-bao-som')}</CardTitle>
            <CardDescription>
              {tUi('auto-077-hien-thi')}{' '}{filteredItems.length} {tUi('auto-298-sinh-vien-theo-bo-loc')}</CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                placeholder={tUi('auto-238-tim-ma-sv-ho-ten')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 h-9 text-sm"
              />
            </div>

            <Select value={selectedRiskFilter} onValueChange={setSelectedRiskFilter}>
              <SelectTrigger className="w-[140px] h-9 text-xs">
                <SelectValue placeholder={tUi('auto-151-muc-rui-ro')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tUi('auto-249-tat-ca-muc')}</SelectItem>
                <SelectItem value="high">{tUi('auto-191-rui-ro-cao')}</SelectItem>
                <SelectItem value="medium">{tUi('auto-226-trung-binh')}</SelectItem>
                <SelectItem value="low">{tUi('auto-215-thap-an-toan')}</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowTableAlt(!showTableAlt)}
              className="gap-1.5 h-9 text-xs"
            >
              <TableIcon className="size-3.5" />
              {showTableAlt ? 'Xem bảng chuẩn' : t('accessibleTable')}
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm" aria-label={tUi('auto-054-danh-sach-sinh-vien-canh-bao-rui-ro')}>
              <thead className="bg-muted text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3">{tUi('auto-135-ma-sv')}</th>
                  <th scope="col" className="px-4 py-3">{tUi('auto-094-ho-va-ten')}</th>
                  <th scope="col" className="px-4 py-3">{tUi('auto-130-lop')}</th>
                  <th scope="col" className="px-4 py-3">{tUi('auto-151-muc-rui-ro')}</th>
                  <th scope="col" className="px-4 py-3">{tUi('auto-286-yeu-to-canh-bao')}</th>
                  <th scope="col" className="px-4 py-3">{tUi('auto-062-du-lieu')}</th>
                  <th scope="col" className="px-4 py-3 text-right">{tUi('auto-202-thao-tac')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredItems.map((item) => {
                  const riskBadge = {
                    high: <Badge variant="destructive">Cao</Badge>,
                    medium: <Badge variant="outline" className="border-amber-500 text-amber-600">{tUi('auto-226-trung-binh')}</Badge>,
                    low: <Badge variant="secondary">{tUi('auto-214-thap')}</Badge>,
                    none: <Badge variant="secondary">{tUi('auto-005-an-toan')}</Badge>,
                  }[item.riskLevel] || <Badge variant="secondary">{tUi('auto-026-chua-xac-dinh')}</Badge>;

                  return (
                    <tr key={item.userId} className="hover:bg-muted/50 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{item.studentCode}</td>
                      <td className="px-4 py-3 font-medium">{item.fullName}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{item.className}</td>
                      <td className="px-4 py-3">{riskBadge}</td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          <span className="text-xs font-medium">{item.reasons.length} {tUi('auto-293-ly-do')}</span>
                          {item.reasons.slice(0, 1).map((r, i) => (
                            <p key={i} className="text-xs text-muted-foreground line-clamp-1">
                              • {r.label}
                            </p>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {item.dataQuality?.sufficient ? (
                          <span className="text-success font-medium">{tUi('auto-333-du')}</span>
                        ) : (
                          <span className="text-amber-600 font-medium">{tUi('auto-027-chua-du')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDetailStudentId(item.userId)}
                          className="gap-1.5 text-xs text-primary hover:text-primary"
                        >
                          <Eye className="size-3.5" />
                          {t('viewDetail')}
                        </Button>
                      </td>
                    </tr>
                  );
                })}

                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                      {tUi('auto-112-khong-co-sinh-vien-nao-khop-voi-dieu-kien-')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* MODAL CHI TIẾT CẢNH BÁO — BẮT BUỘC GHI AUDITLOG (YÊU CẦU 2) */}
      <Dialog open={Boolean(detailStudentId)} onOpenChange={(open) => !open && setDetailStudentId(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="size-5 text-primary" />
              {t('modalTitle')}
            </DialogTitle>
            <DialogDescription>
              {tUi('auto-274-xem-xet-chi-tiet-cac-chi-so-hoc-tap-de-dua')}</DialogDescription>
          </DialogHeader>

          {studentDetailQuery.isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">{tUi('auto-306-dang-tai-chi-tiet-sinh-vien')}</div>
          ) : studentDetailQuery.data ? (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-muted/40 text-xs">
                <div>
                  <span className="text-muted-foreground">{tUi('auto-095-ho-va-ten')}</span>{' '}
                  <strong className="text-foreground">{studentDetailQuery.data.student.fullName}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">{tUi('auto-137-ma-sinh-vien')}</span>{' '}
                  <strong className="text-foreground font-mono">{studentDetailQuery.data.student.studentProfile?.studentCode ?? studentDetailQuery.data.student.code}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">{tUi('auto-131-lop-hoc')}</span>{' '}
                  <strong className="text-foreground">{studentDetailQuery.data.student.studentProfile?.className ?? 'DH12-CNTT'}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">{tUi('auto-152-muc-rui-ro')}</span>{' '}
                  <strong className="uppercase font-bold text-destructive">
                    {studentDetailQuery.data.riskItem.riskLevel}
                  </strong>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                  {t('reasonsList')} ({studentDetailQuery.data.riskItem.reasons.length})
                </h4>
                <div className="space-y-2">
                  {studentDetailQuery.data.riskItem.reasons.map((r, i) => (
                    <div key={i} className="p-2.5 rounded-lg border bg-card text-xs">
                      <p className="font-semibold text-foreground flex items-center gap-1.5">
                        <AlertTriangle className="size-3.5 text-amber-500" />
                        {r.label}
                      </p>
                      <p className="text-muted-foreground mt-0.5">{r.detail}</p>
                    </div>
                  ))}
                  {studentDetailQuery.data.riskItem.reasons.length === 0 && (
                    <p className="text-xs text-muted-foreground">{tUi('auto-114-khong-co-yeu-to-rui-ro-nao-ghi-nhan')}</p>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-primary/20 bg-primary/5 text-xs space-y-1">
                <p className="font-semibold text-primary">{t('actionPlan')}</p>
                <p className="text-muted-foreground">
                  {tUi('auto-329-de-xuat-gui-email-nhac-nho-ve-cac-bai-tap-')}</p>
              </div>
            </div>
          ) : null}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                toast.info('Tính năng nhắn tin cho sinh viên sẽ mở hộp thoại trao đổi.');
              }}
              className="gap-2"
            >
              <Mail className="size-4" />
              {t('contactStudent')}
            </Button>
            <Button onClick={() => setDetailStudentId(null)}>
              {t('close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
