'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Search,
  Shield,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { CLASS_CODES, classOptionLabel, type ClassCode } from '@/lib/school';
import { adminService, usersService } from '@/services';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import { PageHeader } from '@/components/common/page-header';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import type { AdminUser, UserRole } from '@/types';

const SAMPLE_CSV = `Mã số,Họ tên,Email,Vai trò,Lớp
2300555,Nguyễn Văn An,an.nguyen@alh.edu.vn,student,DH12-CNTT
2400666,Trần Thị Bình,binh.tran@alh.edu.vn,student,
2500777,Lê Hoàng Cường,cuong.le@alh.edu.vn,student,
GV0888,TS. Đặng Thanh Nga,nga.dang@alh.edu.vn,teacher,`;

export function AdminUsersView() {
  const tUi = useTranslations('sharedUi');
  const t = useTranslations('admin.users');
  const tNav = useTranslations('nav');
  const queryClient = useQueryClient();

  const { query: search, setQuery: setSearch, debouncedQuery: debouncedSearch } = useDebouncedSearch({
    paramName: 'q',
    delayMs: 250,
  });
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Dialogs state
  const [importOpen, setImportOpen] = useState(false);
  const [csvContent, setCsvContent] = useState(SAMPLE_CSV);
  const [importResult, setImportResult] = useState<{
    imported: number;
    failed: number;
    errors: Array<{ row: number; code?: string; reason: string }>;
  } | null>(null);

  // Confirm role change
  const [roleTarget, setRoleTarget] = useState<{ user: AdminUser; newRole: UserRole } | null>(null);

  // Reset password
  const [passwordResetTarget, setPasswordResetTarget] = useState<AdminUser | null>(null);

  // Create user
  const [createOpen, setCreateOpen] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>('teacher');
  const [newCode, setNewCode] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newClass, setNewClass] = useState<ClassCode>('DH12-CNTT');
  const [newPassword, setNewPassword] = useState('12345678');

  // Assign teacher
  const [assignTarget, setAssignTarget] = useState<AdminUser | null>(null);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['admin', 'users', debouncedSearch, roleFilter, statusFilter],
    queryFn: () =>
      adminService.listUsers({
        search: debouncedSearch.trim() || undefined,
        role: roleFilter !== 'all' ? roleFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      }),
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['admin', 'courses'],
    queryFn: () => adminService.listCourses(),
  });

  const availableClasses = CLASS_CODES;

  // Mutations
  const toggleStatusMutation = useMutation({
    mutationFn: (userId: string) => adminService.toggleUserStatus(userId),
    onSuccess: (updated) => {
      toast.success(
        updated.status === 'active'
          ? `Đã mở khóa tài khoản ${updated.fullName}`
          : `Đã khóa tài khoản ${updated.fullName}`,
      );
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      adminService.updateUserRole(userId, role),
    onSuccess: (updated) => {
      toast.success(`Đã đổi vai trò của ${updated.fullName} thành ${updated.role}`);
      setRoleTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-recent'] });
    },
  });

  const importMutation = useMutation({
    mutationFn: (content: string) => adminService.importUsersCsv(content),
    onSuccess: (res) => {
      setImportResult(res);
      if (res.imported > 0) {
        toast.success(t('importSuccess', { count: res.imported }));
        queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      }
      if (res.failed > 0) {
        toast.warning(t('importFailed', { count: res.failed }));
      }
    },
  });

  const assignMutation = useMutation({
    mutationFn: ({ userId, courseIds, classIds }: { userId: string; courseIds: string[]; classIds: string[] }) =>
      adminService.assignTeacher(userId, { courseIds, classIds }),
    onSuccess: (updated) => {
      toast.success(`Đã cập nhật phân công cho giảng viên ${updated.fullName}`);
      setAssignTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (userId: string) => adminService.resetUserPassword(userId),
    onSuccess: (res) => {
      toast.success(res.notice, { duration: 8000 });
      setPasswordResetTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-recent'] });
    },
    onError: () => toast.error('Không thể đặt lại mật khẩu'),
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      usersService.create({
        code: newCode.trim(),
        fullName: newFullName.trim(),
        email: newEmail.trim() || undefined,
        role: newRole,
        className: newRole === 'student' ? newClass : undefined,
        password: newPassword.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success(
        `Tạo tài khoản ${created.role === 'teacher' ? 'giảng viên' : created.role === 'admin' ? 'quản trị' : 'sinh viên'} ${created.fullName} thành công!`,
      );
      setCreateOpen(false);
      setNewCode('');
      setNewFullName('');
      setNewEmail('');
      setNewPassword('12345678');
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-recent'] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Không thể tạo tài khoản');
    },
  });

  const openAssignModal = (user: AdminUser) => {
    setAssignTarget(user);
    setSelectedCourses(user.assignedCourses ?? []);
    setSelectedClasses(user.assignedClasses ?? []);
  };

  const handleToggleCourse = (courseId: string) => {
    setSelectedCourses((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId],
    );
  };

  const handleToggleClass = (className: string) => {
    setSelectedClasses((prev) =>
      prev.includes(className) ? prev.filter((c) => c !== className) : [...prev, className],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          eyebrow={tNav('sections.admin')}
        />
        <div className="flex items-center gap-2">
          <Button onClick={() => setCreateOpen(true)} className="gap-2">
            <UserPlus className="size-4" />
            {t('addUser')}
          </Button>
          <Button variant="outline" onClick={() => { setImportOpen(true); setImportResult(null); }} className="gap-2">
            <Upload className="size-4" />
            {t('importCsv')}
          </Button>
        </div>
      </div>

      {/* FILTER BAR */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                placeholder={t('searchPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex gap-2">
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder={t('roleFilter')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tUi('auto-251-tat-ca-vai-tro')}</SelectItem>
                  <SelectItem value="student">{tUi('auto-194-sinh-vien')}</SelectItem>
                  <SelectItem value="teacher">{tUi('auto-069-giang-vien')}</SelectItem>
                  <SelectItem value="admin">{tUi('auto-189-quan-tri-vien')}</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[145px]">
                  <SelectValue placeholder={t('statusFilter')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tUi('auto-250-tat-ca-trang-thai')}</SelectItem>
                  <SelectItem value="pending">{t('pending')}</SelectItem>
                  <SelectItem value="active">{tUi('auto-079-hoat-dong')}</SelectItem>
                  <SelectItem value="locked">{tUi('auto-011-bi-khoa')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* USERS TABLE */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            <span>{tUi('auto-055-danh-sach-tai-khoan')}{users.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[110px]">{t('code')}</TableHead>
                  <TableHead>{t('fullName')}</TableHead>
                  <TableHead>{t('email')}</TableHead>
                  <TableHead>{t('role')}</TableHead>
                  <TableHead>{t('class')}</TableHead>
                  <TableHead>{t('status')}</TableHead>
                  <TableHead className="text-right">{t('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {tUi('auto-308-dang-tai-danh-sach-nguoi-dung')}</TableCell>
                  </TableRow>
                ) : users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {tUi('auto-116-khong-tim-thay-nguoi-dung-phu-hop')}</TableCell>
                  </TableRow>
                ) : (
                  users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-mono text-xs font-semibold">{u.code}</TableCell>
                      <TableCell className="font-medium text-sm">{u.fullName}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{u.email}</TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={
                            u.role === 'admin'
                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                              : u.role === 'teacher'
                                ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          }
                        >
                          {u.role === 'admin' ? 'Quản trị' : u.role === 'teacher' ? 'Giảng viên' : 'Sinh viên'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {u.role === 'teacher' ? (
                          <span className="text-muted-foreground text-[11px]">
                            {u.assignedClasses?.join(', ') || 'Chưa phân công'}
                          </span>
                        ) : (
                          u.className ?? '—'
                        )}
                      </TableCell>
                      <TableCell>
                        {u.status === 'active' ? (
                          <Badge variant="outline" className="border-emerald-500/40 text-emerald-600 gap-1 text-[11px]">
                            <CheckCircle2 className="size-3" />
                            {t('active')}
                          </Badge>
                        ) : u.status === 'pending' ? (
                          <Badge variant="outline" className="border-amber-500/40 text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300 gap-1 text-[11px]">
                            <AlertTriangle className="size-3" />
                            {t('pendingBadge')}
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="gap-1 text-[11px]">
                            <Lock className="size-3" />
                            {t('locked')}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {u.status === 'pending' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2 text-xs border-emerald-500/50 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 gap-1 font-semibold"
                              onClick={() => toggleStatusMutation.mutate(u.id)}
                              disabled={toggleStatusMutation.isPending}
                              title={t('approveTitle')}
                            >
                              <CheckCircle2 className="size-3.5" />
                              {t('approve')}
                            </Button>
                          ) : null}

                          {u.role === 'teacher' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-xs"
                              onClick={() => openAssignModal(u)}
                            >
                              {t('assignTeacher')}
                            </Button>
                          ) : null}

                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-xs"
                            onClick={() =>
                              setRoleTarget({
                                user: u,
                                newRole: u.role === 'student' ? 'teacher' : u.role === 'teacher' ? 'admin' : 'student',
                              })
                            }
                          >
                            {t('changeRole')}
                          </Button>

                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            onClick={() => setPasswordResetTarget(u)}
                            title={tUi('auto-326-dat-lai-mat-khau')}
                          >
                            <KeyRound className="size-4 text-muted-foreground hover:text-foreground" />
                          </Button>

                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            onClick={() => toggleStatusMutation.mutate(u.id)}
                            title={u.status === 'active' ? t('lock') : t('unlock')}
                          >
                            {u.status === 'active' ? (
                              <Lock className="size-4 text-amber-600" />
                            ) : (
                              <Unlock className="size-4 text-emerald-600" />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* MODAL 1: NHẬP CSV */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('importTitle')}</DialogTitle>
            <DialogDescription>{t('importDesc')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="csv-content">{tUi('auto-063-du-lieu-csv-sao-chep-hoac-chinh-sua-truc-t')}</Label>
              <Textarea
                id="csv-content"
                rows={7}
                className="font-mono text-xs"
                value={csvContent}
                onChange={(e) => setCsvContent(e.target.value)}
              />
            </div>

            {importResult && importResult.errors.length > 0 ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-destructive">
                  <AlertTriangle className="size-4" />
                  <span>{t('csvErrors', { count: importResult.errors.length })}</span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-destructive">
                  {importResult.errors.map((err, idx) => (
                    <li key={idx}>
                      {tUi('auto-060-dong')}{' '}{err.row}: {err.reason} {err.code ? `(${err.code})` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {importResult && importResult.imported > 0 ? (
              <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                {t('validRows', { count: importResult.imported })}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              {tUi('auto-319-dong')}</Button>
            <Button
              onClick={() => importMutation.mutate(csvContent)}
              disabled={importMutation.isPending || !csvContent.trim()}
              className="gap-2"
            >
              <Upload className="size-4" />
              {importMutation.isPending ? 'Đang nhập...' : 'Bắt đầu nhập'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CONFIRM DIALOG: ĐỔI VAI TRÒ */}
      <ConfirmDialog
        open={Boolean(roleTarget)}
        onOpenChange={(open) => { if (!open) setRoleTarget(null); }}
        title={t('confirmRoleTitle')}
        description={
          roleTarget
            ? t('confirmRoleDesc', {
              name: roleTarget.user.fullName,
              code: roleTarget.user.code,
              role: roleTarget.newRole === 'admin' ? 'Quản trị' : roleTarget.newRole === 'teacher' ? 'Giảng viên' : 'Sinh viên',
            })
            : ''
        }
        confirmLabel={tUi('auto-280-xac-nhan-doi-vai-tro')}
        cancelLabel={tUi('auto-101-huy')}
        onConfirm={() => {
          if (roleTarget) {
            updateRoleMutation.mutate({ userId: roleTarget.user.id, role: roleTarget.newRole });
          }
        }}
      />

      {/* CONFIRM DIALOG: ĐẶT LẠI MẬT KHẨU */}
      <ConfirmDialog
        open={Boolean(passwordResetTarget)}
        onOpenChange={(open) => { if (!open) setPasswordResetTarget(null); }}
        title={tUi('auto-327-dat-lai-mat-khau-tai-khoan')}
        description={`Bạn có chắc muốn đặt lại mật khẩu cho ${passwordResetTarget?.fullName} (${passwordResetTarget?.code})? Hệ thống sẽ tạo mật khẩu ngẫu nhiên mới và ghi vào nhật ký kiểm toán.`}
        confirmLabel={tUi('auto-326-dat-lai-mat-khau')}
        cancelLabel={tUi('auto-101-huy')}
        onConfirm={() => {
          if (passwordResetTarget) {
            resetPasswordMutation.mutate(passwordResetTarget.id);
          }
        }}
      />

      {/* MODAL 2: PHÂN CÔNG GIẢNG VIÊN */}
      <Dialog open={Boolean(assignTarget)} onOpenChange={(open) => { if (!open) setAssignTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('assignTitle')}</DialogTitle>
            <DialogDescription>
              {tUi('auto-172-phan-cong-mon-hoc-va-lop-phu-trach-cho-gia')}{' '}{assignTarget?.fullName} ({assignTarget?.code})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs font-semibold">{t('assignCourses')}</Label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto border rounded p-2">
                {courses.map((course) => (
                  <label key={course.id} className="flex items-center gap-2 text-xs cursor-pointer p-1 rounded hover:bg-muted">
                    <input
                      type="checkbox"
                      checked={selectedCourses.includes(course.id)}
                      onChange={() => handleToggleCourse(course.id)}
                    />
                    <span>{course.name} ({course.shortName})</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">{t('assignClasses')}</Label>
              <div className="grid grid-cols-2 gap-2 border rounded p-2">
                {availableClasses.map((cls) => (
                  <label key={cls} className="flex items-center gap-2 text-xs cursor-pointer p-1 rounded hover:bg-muted">
                    <input
                      type="checkbox"
                      checked={selectedClasses.includes(cls)}
                      onChange={() => handleToggleClass(cls)}
                    />
                    <span>{classOptionLabel(cls)}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignTarget(null)}>
              {tUi('auto-101-huy')}</Button>
            <Button
              onClick={() => {
                if (assignTarget) {
                  assignMutation.mutate({
                    userId: assignTarget.id,
                    courseIds: selectedCourses,
                    classIds: selectedClasses,
                  });
                }
              }}
              disabled={assignMutation.isPending}
            >
              {assignMutation.isPending ? 'Đang lưu...' : 'Lưu phân công'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: THÊM NGƯỜI DÙNG MỚI (Admin tạo tài khoản Giảng viên/Sinh viên/Admin) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="size-5 text-primary" />
              {t('addUser')}
            </DialogTitle>
            <DialogDescription>
              {t('addUserDesc')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="create-role" className="text-xs font-semibold">{t('role')}</Label>
              <Select value={newRole} onValueChange={(val) => setNewRole(val as UserRole)}>
                <SelectTrigger id="create-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="teacher">{tUi('auto-069-giang-vien')}</SelectItem>
                  <SelectItem value="student">{tUi('auto-194-sinh-vien')}</SelectItem>
                  <SelectItem value="admin">{tUi('auto-189-quan-tri-vien')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="create-code" className="text-xs font-semibold">
                  {t('code')} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="create-code"
                  placeholder={newRole === 'teacher' ? 'GV001' : newRole === 'admin' ? 'AD001' : '2300123'}
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-name" className="text-xs font-semibold">
                  {t('fullName')} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="create-name"
                  placeholder={newRole === 'teacher' ? 'Nguyen Van A' : 'Tran Van B'}
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-email" className="text-xs font-semibold">
                {t('email')} <span className="text-xs text-muted-foreground font-normal">{t('autoEmailHint')}</span>
              </Label>
              <Input
                id="create-email"
                type="email"
                placeholder={newCode ? `${newCode.toLowerCase()}@alh.edu.vn` : 'email@alh.edu.vn'}
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>

            {newRole === 'student' ? (
              <div className="space-y-1.5">
                <Label htmlFor="create-class" className="text-xs font-semibold">{t('class')}</Label>
                <Select value={newClass} onValueChange={(val) => setNewClass(val as ClassCode)}>
                  <SelectTrigger id="create-class">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableClasses.map((cls) => (
                      <SelectItem key={cls} value={cls}>
                        {cls}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="create-password" className="text-xs font-semibold">{t('initPassword')}</Label>
              <Input
                id="create-password"
                type="text"
                placeholder="12345678"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {tUi('auto-101-huy')}
            </Button>
            <Button
              onClick={() => createUserMutation.mutate()}
              disabled={!newCode.trim() || !newFullName.trim() || createUserMutation.isPending}
            >
              {createUserMutation.isPending ? t('creating') : t('createUser')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
