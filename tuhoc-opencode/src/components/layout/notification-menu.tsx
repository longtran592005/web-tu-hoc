'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SupportedLocale } from '@/lib/constants';
import { notificationsService } from '@/services';
import { Icon } from '@/components/common/icon';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import type { AppNotification, NotificationType } from '@/types';

/** Icon đại diện cho từng loại thông báo */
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

const ICON_QUERY_KEY = ['notifications', 'summary'] as const;

/** Một dòng thông báo trong popover */
function NotificationRow({
  notification,
  onRead,
}: {
  notification: AppNotification;
  onRead: (id: string) => void;
}) {
  const t = useTranslations('notifications');
  const locale = useLocale() as SupportedLocale;

  const body = (
    <div className="flex gap-3">
      <span
        className={cn(
          'mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg',
          notification.read ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary',
        )}
        aria-hidden="true"
      >
        <Icon name={TYPE_ICON[notification.type]} className="size-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-start gap-2">
          <p className={cn('text-sm', notification.read ? 'font-normal' : 'font-medium')}>{notification.title}</p>
          {!notification.read ? <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" /> : null}
        </div>
        <p className="line-clamp-2 text-xs text-muted-foreground">{notification.body}</p>
        <p className="text-[11px] text-muted-foreground">{formatRelative(notification.createdAt, locale)}</p>
      </div>
    </div>
  );

  const baseClass =
    'block w-full rounded-lg px-2.5 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  if (notification.href) {
    return (
      <Link href={notification.href} prefetch={false} className={baseClass} onClick={() => onRead(notification.id)}>
        {body}
      </Link>
    );
  }

  return (
    <button type="button" className={baseClass} onClick={() => onRead(notification.id)}>
      {body}
    </button>
  );
}

/**
 * Menu thông báo trên topbar: hiển thị các thông báo mới nhất, cho phép đánh dấu
 * đã đọc từng cái hoặc tất cả. Trang danh sách đầy đủ thuộc mốc 6.
 */
export function NotificationMenu() {
  const t = useTranslations('notifications');
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ICON_QUERY_KEY,
    queryFn: () => notificationsService.getSummary(),
    staleTime: QUERY_STALE_TIME.short,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsService.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ICON_QUERY_KEY }),
  });

  const markAll = useMutation({
    mutationFn: () => notificationsService.markAllRead(),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ICON_QUERY_KEY });
      toast.success(t('markAllRead'), { description: `${result.updated}` });
    },
  });

  const unread = data?.unread ?? 0;
  const latest = data?.latest ?? [];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? t('unread', { count: unread }) : t('title')}
        >
          <Bell className="size-4" aria-hidden="true" />
          {unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 grid min-w-[1.1rem] place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <p className="text-sm font-semibold">{t('title')}</p>
          <div className="flex items-center gap-1">
            {unread > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                disabled={markAll.isPending}
                onClick={() => markAll.mutate()}
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                {t('markAllRead')}
              </Button>
            ) : null}
            <Link href="/notifications" prefetch={false} className="text-xs text-muted-foreground underline-offset-2 hover:underline">
              {t('viewAll')}
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex gap-3">
                <Skeleton className="size-8 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : latest.length === 0 ? (
          <div className="p-3">
            <EmptyState title={t('empty')} icon={<Bell className="size-5" />} className="border-0 bg-transparent py-6" />
          </div>
        ) : (
          <ScrollArea className="max-h-[22rem]">
            <div className="space-y-1 p-2">
              {latest.map((notification) => (
                <NotificationRow key={notification.id} notification={notification} onRead={(id) => markRead.mutate(id)} />
              ))}
            </div>
          </ScrollArea>
        )}
      </PopoverContent>
    </Popover>
  );
}
