'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Loader2, MonitorSmartphone, ShieldCheck, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { createChangePasswordSchema, type ChangePasswordFormValues } from '@/lib/schemas';
import { authService } from '@/services';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

/** Cài đặt bảo mật: đổi mật khẩu và quản lý thiết bị đã đăng nhập. */
export function SecuritySettings() {
  const t = useTranslations('settings.security');
  const tRoot = useTranslations();
  const queryClient = useQueryClient();
  const schema = useMemo(() => createChangePasswordSchema(tRoot), [tRoot]);
  const [revoking, setRevoking] = useState<string | null>(null);

  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const { data: devices, isLoading } = useQuery({
    queryKey: ['auth', 'devices'],
    queryFn: () => authService.getLoginDevices(),
    staleTime: QUERY_STALE_TIME.static,
  });

  const changePassword = useMutation({
    mutationFn: (values: ChangePasswordFormValues) => authService.changePassword(values),
    onSuccess: () => {
      toast.success(t('changePassword'));
      form.reset();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const revoke = async (deviceId: string) => {
    setRevoking(deviceId);
    try {
      await authService.revokeDevice(deviceId);
      toast.success(t('revoked'));
      void queryClient.invalidateQueries({ queryKey: ['auth', 'devices'] });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setRevoking(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="size-4 text-primary" aria-hidden="true" />
            {t('changePassword')}
          </CardTitle>
          <CardDescription>{t('currentPassword')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((values) => changePassword.mutate(values))}
              className="grid max-w-2xl gap-4 sm:grid-cols-3"
              noValidate
            >
              <FormField
                control={form.control}
                name="currentPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('currentPassword')}</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="current-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="newPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('newPassword')}</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('confirmPassword')}</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="sm:col-span-3">
                <Button type="submit" disabled={changePassword.isPending}>
                  {changePassword.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
                  {t('changePassword')}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MonitorSmartphone className="size-4 text-primary" aria-hidden="true" />
            {t('devices')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 2 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          ) : (
            <ul className="space-y-2">
              {(devices ?? []).map((device) => (
                <li key={device.id} className="flex items-center gap-3 rounded-xl border border-border/70 p-3">
                  <MonitorSmartphone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">{device.device}</p>
                      {device.current ? (
                        <Badge variant="outline" className="shrink-0 border-success/30 bg-success/10 text-[10px] text-success">
                          {t('current')}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {t('ip')}: {device.ip} · {device.location}
                    </p>
                  </div>
                  {device.current ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 gap-1 text-destructive hover:text-destructive"
                      disabled={revoking === device.id}
                      onClick={() => void revoke(device.id)}
                    >
                      {revoking === device.id ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                      {t('revoke')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
