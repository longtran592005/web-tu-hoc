'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { notificationsService } from '@/services';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import type { NotificationPreferences } from '@/types';

const PREFS_KEY = ['notifications', 'preferences'] as const;

/** Cài đặt kênh nhận thông báo và giờ yên tĩnh. */
export function NotificationSettings() {
  const t = useTranslations('settings.notifications');
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: PREFS_KEY,
    queryFn: () => notificationsService.getPreferences(),
    staleTime: QUERY_STALE_TIME.static,
  });

  const mutation = useMutation({
    mutationFn: (patch: Partial<NotificationPreferences>) => notificationsService.updatePreferences(patch),
    onSuccess: (next) => {
      queryClient.setQueryData(PREFS_KEY, next);
      toast.success(t('title'));
    },
    onError: () => toast.error('Không lưu được cài đặt.'),
  });

  if (isLoading || !data) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-4 w-32" />
        </CardHeader>
        <CardContent className="space-y-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  const toggleChannel = (key: keyof NotificationPreferences['channels'], value: boolean) => {
    mutation.mutate({ channels: { ...data.channels, [key]: value } });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('title')}</CardTitle>
        <CardDescription>{t('push')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Row label={t('inApp')}>
          <Switch
            checked={data.channels.inApp}
            disabled={mutation.isPending}
            onCheckedChange={(checked) => toggleChannel('inApp', checked)}
          />
        </Row>
        <Row label={t('emailNotifications')}>
          <Switch
            checked={data.channels.email}
            disabled={mutation.isPending}
            onCheckedChange={(checked) => toggleChannel('email', checked)}
          />
        </Row>
        <Row label={t('push')}>
          <Switch
            checked={data.channels.browserPush}
            disabled={mutation.isPending}
            onCheckedChange={(checked) => toggleChannel('browserPush', checked)}
          />
        </Row>

        <div className="rounded-xl border border-border/70 p-3">
          <Row label={t('quietHours')}>
            <Switch
              checked={data.quietHours.enabled}
              disabled={mutation.isPending}
              onCheckedChange={(checked) => mutation.mutate({ quietHours: { ...data.quietHours, enabled: checked } })}
            />
          </Row>
          {data.quietHours.enabled ? (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="quiet-from" className="text-xs text-muted-foreground">
                  {t('quietHours')} (từ)
                </Label>
                <Input
                  id="quiet-from"
                  type="time"
                  value={data.quietHours.from}
                  onChange={(event) => mutation.mutate({ quietHours: { ...data.quietHours, from: event.target.value } })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="quiet-to" className="text-xs text-muted-foreground">
                  {t('quietHours')} (đến)
                </Label>
                <Input
                  id="quiet-to"
                  type="time"
                  value={data.quietHours.to}
                  onChange={(event) => mutation.mutate({ quietHours: { ...data.quietHours, to: event.target.value } })}
                />
              </div>
            </div>
          ) : null}
        </div>

        <Row label={t('digest')}>
          <Switch
            checked={data.dailyDigest}
            disabled={mutation.isPending}
            onCheckedChange={(checked) => mutation.mutate({ dailyDigest: checked })}
          />
        </Row>

        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => void queryClient.invalidateQueries({ queryKey: PREFS_KEY })}>
            {t('title')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Label className="cursor-default font-normal">{label}</Label>
      {children}
    </div>
  );
}
