'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { QUERY_STALE_TIME, type SupportedLocale } from '@/lib/constants';
import { formatDate, formatTimecode } from '@/lib/format';
import { studyService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ListSkeleton } from '@/components/common/skeletons';
import type { StudySessionFilters } from '@/types';

export interface StudySessionTableProps {
  filters: StudySessionFilters;
  page: number;
  onPageChange: (page: number) => void;
}

/**
 * Bảng danh sách phiên học (mục 2.5) — mỗi dòng gồm giờ bắt đầu/kết thúc, nội
 * dung, thời gian học hiệu quả và huy hiệu cảnh báo nếu phiên bị tạm dừng bất
 * thường (phục vụ chống gian lận).
 */
export function StudySessionTable({ filters, page, onPageChange }: StudySessionTableProps) {
  const t = useTranslations('stats.sessions');
  const locale = useLocale() as SupportedLocale;
  // Giờ bắt đầu/kết thúc hiển thị theo múi giờ của người học (không dùng ISO UTC)
  const timeFormatter = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const sessionsQuery = useQuery({
    queryKey: ['study', 'sessions', filters, page],
    queryFn: () => studyService.getSessions({ ...filters, page, pageSize: 10 }),
    staleTime: QUERY_STALE_TIME.short,
  });

  const result = sessionsQuery.data;
  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{t('title')}</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {sessionsQuery.isPending ? (
          <ListSkeleton rows={4} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('columns.time')}</TableHead>
                    <TableHead>{t('columns.content')}</TableHead>
                    <TableHead className="text-right">{t('columns.effective')}</TableHead>
                    <TableHead className="text-right">{t('columns.paused')}</TableHead>
                    <TableHead className="text-right">{t('columns.progress')}</TableHead>
                    <TableHead className="text-right">{t('columns.xp')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(result?.items ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                        {t('empty')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    (result?.items ?? []).map((session) => (
                      <TableRow key={session.id}>
                        <TableCell className="whitespace-nowrap text-xs tabular-nums">
                          <span className="block">{formatDate(session.startedAt, locale)}</span>
                          <span className="text-muted-foreground">
                            {timeFormatter.format(new Date(session.startedAt))}
                            {session.endedAt ? ` – ${timeFormatter.format(new Date(session.endedAt))}` : ''}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-[280px]">
                          <span className="block truncate text-sm">{session.resourceTitle}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {session.courseName ?? t('noCourse')}
                            {session.suspicious ? (
                              <Badge variant="outline" className="ml-2 border-warning/50 bg-warning/15 font-normal text-warning-foreground">
                                {t('suspicious')}
                              </Badge>
                            ) : null}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-sm tabular-nums">
                          {formatTimecode(session.activeSeconds)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">
                          {session.pausedSeconds > 0 ? formatTimecode(session.pausedSeconds) : '—'}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                          {session.completionPercent}%
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                          {session.xpEarned > 0 ? `+${session.xpEarned}` : '—'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {totalPages > 1 ? (
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">{t('pageOf', { page, total: totalPages, count: result?.total ?? 0 })}</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
                    {t('previous')}
                  </Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
                    {t('next')}
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
