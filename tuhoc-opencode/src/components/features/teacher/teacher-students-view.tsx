'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  ArrowUpDown,
  Download,
  Eye,
  Mail,
  Search,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { useAuth } from '@/hooks/use-auth';
import { http } from '@/services/http-client';
import { env } from '@/lib/env';
import { ForbiddenView } from '@/components/common/forbidden-view';
import { PageHeader } from '@/components/common/page-header';
import { ErrorState } from '@/components/common/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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

interface TeacherStudentRow {
  id: string;
  studentCode: string;
  fullName: string;
  email: string | null;
  className: string;
  status: string;
  tracks: { code: string; name: string; progressPercent: number }[];
  progressPercent: number;
  weeklyStudyHours: number;
  lastActiveAt: string | null;
  xp: number;
  level: number;
  levelName: string;
  riskStatus: 'high' | 'medium' | 'low' | 'none';
}

interface TeacherStudentsResponse {
  items: TeacherStudentRow[];
  total: number;
  page: number;
  pageSize: number;
  classes: string[];
}

const RISK_VARIANT: Record<string, 'destructive' | 'secondary' | 'outline' | 'default'> = {
  high: 'destructive',
  medium: 'secondary',
  low: 'outline',
  none: 'default',
};

export function TeacherStudentsView() {
  const t = useTranslations('teacher.students');
  const { user, initialized } = useAuth();
  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'admin';

  const [search, setSearch] = useState('');
  const [className, setClassName] = useState('all');
  const [trackCode, setTrackCode] = useState('all');
  const [riskLevel, setRiskLevel] = useState('all');
  const [activity, setActivity] = useState('all');
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyTitle, setNotifyTitle] = useState(() => t('notifyDefaultTitle'));
  const [notifyMessage, setNotifyMessage] = useState(() => t('notifyDefaultMessage'));

  const studentsQuery = useQuery({
    queryKey: ['teacher', 'students', { search, className, trackCode, riskLevel, activity, sort, order, page }],
    queryFn: () =>
      http.get<TeacherStudentsResponse>('/teacher/students', {
        query: {
          search: search.trim() || undefined,
          className: className !== 'all' ? className : undefined,
          trackCode: trackCode !== 'all' ? trackCode : undefined,
          riskLevel: riskLevel !== 'all' ? riskLevel : undefined,
          activity: activity !== 'all' ? activity : undefined,
          sort,
          order,
          page,
          pageSize: 20,
        },
      }),
    enabled: Boolean(user && isTeacherOrAdmin),
  });

  const notifyMutation = useMutation({
    mutationFn: () =>
      http.post<{ sentCount: number }>('/teacher/students/notify', {
        studentIds: selectedIds,
        title: notifyTitle.trim(),
        message: notifyMessage.trim(),
      }),
    onSuccess: (res) => {
      toast.success(t('notifySuccess', { count: res.sentCount }));
      setNotifyOpen(false);
      setSelectedIds([]);
    },
    onError: () => {
      toast.error(t('notifyError'));
    },
  });

  const items = studentsQuery.data?.items ?? [];
  const total = studentsQuery.data?.total ?? 0;
  const classes = studentsQuery.data?.classes ?? [];
  const totalPages = Math.max(1, Math.ceil(total / 20));

  const allTrackCodes = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => it.tracks.forEach((tr) => set.add(tr.code)));
    return Array.from(set).sort();
  }, [items]);

  if (initialized && user && !isTeacherOrAdmin) {
    return <ForbiddenView />;
  }

  const riskLabel = (status: string) => {
    if (status === 'high') return t('riskHigh');
    if (status === 'medium') return t('riskMedium');
    if (status === 'low') return t('riskLow');
    return t('riskNone');
  };

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? items.map((it) => it.id) : []);
  };

  const toggleOne = (id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id)));
  };

  const handleSort = (col: string) => {
    if (sort === col) {
      setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSort(col);
      setOrder(col === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const handleExportCsv = async () => {
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (className !== 'all') qs.set('className', className);
      if (trackCode !== 'all') qs.set('trackCode', trackCode);
      if (riskLevel !== 'all') qs.set('riskLevel', riskLevel);
      if (activity !== 'all') qs.set('activity', activity);
      const res = await fetch(`${env.apiUrl}/teacher/students/export.csv?${qs.toString()}`, {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!res.ok) throw new Error('export failed');
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `danh-sach-sinh-vien-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t('csvSuccess'));
    } catch {
      toast.error(t('csvError'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title={t('title')}
          description={t('description', { total })}
          eyebrow={t('eyebrow')}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            className="gap-2"
            disabled={selectedIds.length === 0}
            onClick={() => setNotifyOpen(true)}
          >
            <Mail className="size-4" />
            {t('sendNotify', { count: selectedIds.length })}
          </Button>
          <Button variant="outline" className="gap-2" onClick={handleExportCsv}>
            <Download className="size-4" />
            {t('exportCsv')}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4 text-primary" />
            {t('filtersTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-5">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t('searchPlaceholder')}
                className="pl-9"
              />
            </div>

            <Select value={className} onValueChange={(v) => { setClassName(v); setPage(1); }}>
              <SelectTrigger>
                <SelectValue placeholder={t('classPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('allClasses')}</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={riskLevel} onValueChange={(v) => { setRiskLevel(v); setPage(1); }}>
              <SelectTrigger>
                <SelectValue placeholder={t('riskPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('allRisks')}</SelectItem>
                <SelectItem value="high">{t('riskHigh')}</SelectItem>
                <SelectItem value="medium">{t('riskMedium')}</SelectItem>
                <SelectItem value="low">{t('riskLow')}</SelectItem>
                <SelectItem value="none">{t('riskNone')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={activity} onValueChange={(v) => { setActivity(v); setPage(1); }}>
              <SelectTrigger>
                <SelectValue placeholder={t('activityPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('allActivity')}</SelectItem>
                <SelectItem value="active_7d">{t('active7d')}</SelectItem>
                <SelectItem value="inactive_7d">{t('inactive7d')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {allTrackCodes.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">{t('fieldsLabel')}</span>
              <Button size="sm" variant={trackCode === 'all' ? 'default' : 'outline'} onClick={() => setTrackCode('all')}>
                {t('allFields')}
              </Button>
              {allTrackCodes.map((tc) => (
                <Button key={tc} size="sm" variant={trackCode === tc ? 'default' : 'outline'} onClick={() => setTrackCode(tc)}>
                  {tc}
                </Button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {studentsQuery.isError ? (
        <ErrorState onRetry={() => studentsQuery.refetch()} />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={items.length > 0 && selectedIds.length === items.length}
                      onCheckedChange={(v) => toggleAll(Boolean(v))}
                      aria-label={t('selectAll')}
                    />
                  </TableHead>
                  <TableHead>
                    <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => handleSort('name')}>
                      {t('colStudent')} <ArrowUpDown className="size-3.5" />
                    </button>
                  </TableHead>
                  <TableHead>{t('colClass')}</TableHead>
                  <TableHead>{t('colTracks')}</TableHead>
                  <TableHead>
                    <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => handleSort('progress')}>
                      {t('colProgress')} <ArrowUpDown className="size-3.5" />
                    </button>
                  </TableHead>
                  <TableHead>
                    <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => handleSort('study_hours')}>
                      {t('colHours')} <ArrowUpDown className="size-3.5" />
                    </button>
                  </TableHead>
                  <TableHead>
                    <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => handleSort('xp')}>
                      {t('colXp')} <ArrowUpDown className="size-3.5" />
                    </button>
                  </TableHead>
                  <TableHead>
                    <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => handleSort('risk')}>
                      {t('colStatus')} <ArrowUpDown className="size-3.5" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">{t('colDetail')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {studentsQuery.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">
                      {t('loading')}
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">
                      {t('empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(row.id)}
                          onCheckedChange={(v) => toggleOne(row.id, Boolean(v))}
                          aria-label={row.fullName}
                        />
                      </TableCell>
                      <TableCell>
                        <Link href={`/teacher/students/${row.id}`} className="font-medium hover:underline">
                          {row.fullName}
                        </Link>
                        <div className="text-xs text-muted-foreground">{row.studentCode}</div>
                      </TableCell>
                      <TableCell className="text-sm">{row.className || '—'}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {row.tracks.length === 0 ? (
                            <span className="text-xs text-muted-foreground">{t('notEnrolled')}</span>
                          ) : (
                            row.tracks.map((tr) => (
                              <Badge key={tr.code} variant="outline" className="text-xs">
                                {tr.code}
                              </Badge>
                            ))
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm font-medium">{row.progressPercent}%</TableCell>
                      <TableCell className="text-sm">{row.weeklyStudyHours}h</TableCell>
                      <TableCell className="text-sm">
                        <span className="font-medium">{row.xp}</span>
                        <span className="ml-1 text-xs text-muted-foreground">({t('levelLabel', { level: row.level })})</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={RISK_VARIANT[row.riskStatus] ?? 'default'}>{riskLabel(row.riskStatus)}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="ghost" className="gap-1">
                          <Link href={`/teacher/students/${row.id}`}>
                            <Eye className="size-4" />
                            {t('viewAction')}
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
              <span>{t('pageInfo', { page, totalPages, total })}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  {t('prevPage')}
                </Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  {t('nextPage')}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={notifyOpen} onOpenChange={setNotifyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('notifyDialogTitle', { count: selectedIds.length })}</DialogTitle>
            <DialogDescription>{t('notifyDialogDesc')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input value={notifyTitle} onChange={(e) => setNotifyTitle(e.target.value)} placeholder={t('notifyTitlePlaceholder')} />
            <Textarea value={notifyMessage} onChange={(e) => setNotifyMessage(e.target.value)} rows={4} placeholder={t('notifyMessagePlaceholder')} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNotifyOpen(false)}>{t('cancel')}</Button>
            <Button disabled={notifyMutation.isPending || !notifyTitle.trim() || !notifyMessage.trim()} onClick={() => notifyMutation.mutate()}>
              {notifyMutation.isPending ? t('sending') : t('sendAction')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
