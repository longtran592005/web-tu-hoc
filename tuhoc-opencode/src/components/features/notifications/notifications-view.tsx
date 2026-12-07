'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCheck, Trash2, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { DEFAULT_PAGE_SIZE, QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SupportedLocale } from '@/lib/constants';
import { notificationsService } from '@/services';
import type { NotificationFilters } from '@/services';
import { Icon } from '@/components/common/icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { ListSkeleton } from '@/components/common/skeletons';
import type { AppNotification, NotificationType } from '@/types';

/**
 * **Trang thông báo đầy đủ** (mốc 6, mục 8) — phần bổ sung cho menu chuông trên
 * Topbar: bộ lọc chưa-đọc/loại, đánh dấu từng dòng (tự đánh dấu khi nhấp vào),
 * xoá một thông báo (hộp thoại xác nhận thật) và "đánh dấu tất cả".
 */

const TYPE_ICON: Record<NotificationType, string> = {
  deadline: 'clock',
  streak: 'flame',
  badge: 'trophy',
  quest: 'list-checks',
  'ai-answer': 'sparkles',
  'teacher-reply': 'help-circle',
  'forum-reply': 'messages-square',
  'group-activity': 'users-round',
  'contribution-review': 'upload-cloud',
  'document-update': 'file-text',
  quota: 'database',
  system: 'settings-2',
  achievement: 'crown',
};

const FILTERABLE_TYPES: NotificationType[] = [
  'deadline',
  'streak',
  'badge',
  'quest',
  'forum-reply',
  'group-activity',
  'contribution-review',
  'document-update',
];

/** Loại thông báo → khoá bản dịch (i18n dùng camelCase, không dấu gạch) */
const TYPE_LABEL_KEY: Record<NotificationType, string> = {
  deadline: 'deadline',
  streak: 'streak',
  badge: 'badge',
  quest: 'quest',
  'ai-answer': 'aiAnswer',
  'teacher-reply': 'teacherReply',
  'forum-reply': 'forumReply',
  'group-activity': 'groupActivity',
  'contribution-review': 'contributionReview',
  'document-update': 'documentUpdate',
  quota: 'quota',
  system: 'system',
  achievement: 'achievement',
};

/**
 * Backend thật có thể sinh loại ngoài bảng (vd `deadline_reminder` từ job nhắc
 * hạn) — về nhãn "system" thay vì tạo key `types.undefined` (MISSING_MESSAGE).
 */
function typeLabelKey(type: string): string {
  return (TYPE_LABEL_KEY as Record<string, string>)[type] ?? 'system';
}

export function NotificationsView() {
  const t = useTranslations('notifications');
  const locale = useLocale() as SupportedLocale;
  const queryClient = useQueryClient();

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | NotificationType>('all');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<AppNotification | null>(null);

  const filters = useMemoFilters(unreadOnly, typeFilter, page);

  const listQuery = useQuery({
    queryKey: ['notifications', 'list', filters.unreadOnly, filters.types, filters.page],
    queryFn: () => notificationsService.list(filters),
    staleTime: QUERY_STALE_TIME.short,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsService.markRead(id),
    onSuccess: invalidate,
  });

  const markAll = useMutation({
    mutationFn: () => notificationsService.markAllRead(),
    onSuccess: (result) => {
      invalidate();
      toast.success(t('markAllRead'), { description: `${result.updated}` });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => notificationsService.remove(id),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidate();
      toast.success(t('deleted'));
    },
  });

  const data = listQuery.data;
  const items = data?.items ?? [];
  const unreadCount = data ? data.items.filter((item) => !item.read).length : 0;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 pb-10">
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button
            variant="outline"
            className="gap-2"
            disabled={markAll.isPending || unreadCount === 0}
            onClick={() => markAll.mutate()}
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            {t('markAllRead')}
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={unreadOnly ? 'unread' : 'all'} onValueChange={(value) => { setUnreadOnly(value === 'unread'); setPage(1); }}>
          <TabsList>
            <TabsTrigger value="all">{t('tabs.all')}</TabsTrigger>
            <TabsTrigger value="unread">{t('tabs.unread')}</TabsTrigger>
          </TabsList>
        </Tabs>

        <Select value={typeFilter} onValueChange={(value) => { setTypeFilter(value as typeof typeFilter); setPage(1); }}>
          <SelectTrigger className="w-56" aria-label={t('filterType')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('filterTypeAll')}</SelectItem>
            {FILTERABLE_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {t(`types.${typeLabelKey(type)}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {listQuery.isLoading ? (
        <ListSkeleton rows={6} />
      ) : items.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState title={t('empty')} description={t('emptyHint')} icon={<BellRing className="size-5" />} className="border-0 bg-transparent py-10" />
          </CardContent>
        </Card>
      ) : (
        <>
          <ul className="space-y-2">
            {items.map((notification) => (
              <li
                key={notification.id}
                className={cn(
                  'group flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:bg-accent/50',
                  !notification.read && 'border-primary/30 bg-primary/5',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg',
                    notification.read ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary',
                  )}
                  aria-hidden="true"
                >
                  <Icon name={TYPE_ICON[notification.type]} className="size-4" />
                </span>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={cn('text-sm', notification.read ? 'font-normal' : 'font-semibold')}>{notification.title}</p>
                    <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                      {t(`types.${typeLabelKey(notification.type)}`)}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{notification.body}</p>
                  <p className="text-[11px] text-muted-foreground">{formatRelative(notification.createdAt, locale)}</p>
                </div>

                <div className="flex shrink-0 items-center gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                  {!notification.read ? (
                    <Button size="icon" variant="ghost" className="size-7" aria-label={t('markRead')} onClick={() => markRead.mutate(notification.id)}>
                      <X className="size-3.5" aria-hidden="true" />
                    </Button>
                  ) : null}
                  <Button size="icon" variant="ghost" className="size-7 text-destructive" aria-label={t('delete')} onClick={() => setDeleteTarget(notification)}>
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>

          {data && data.page < data.totalPages ? (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setPage((current) => current + 1)}>
                {t('loadMore')}
              </Button>
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('deleteTitle')}
        description={t('deleteDescription', { title: deleteTarget?.title ?? '' })}
        confirmLabel={t('delete')}
        cancelLabel={t('deleteCancel')}
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}

/** Ghép bộ lọc — hàm nhỏ để tránh useEffect cài lại state vô hạn */
function useMemoFilters(unreadOnly: boolean, typeFilter: 'all' | NotificationType, page: number): NotificationFilters {
  return {
    unreadOnly,
    types: typeFilter === 'all' ? undefined : [typeFilter],
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}
