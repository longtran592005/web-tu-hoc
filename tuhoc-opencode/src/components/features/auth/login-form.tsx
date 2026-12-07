'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { getErrorMessage, normalizeError } from '@/lib/errors';
import { ROLE_LANDING_ROUTE } from '@/lib/navigation';
import { createLoginSchema, type LoginFormValues } from '@/lib/schemas';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { DemoAccounts } from './demo-accounts';
import { toast } from 'sonner';
import { curriculumService } from '@/services/curriculum.service';
import type { UserRole } from '@/types';

/**
 * Form đăng nhập. Ở chế độ mock có thêm khối đăng nhập nhanh bằng tài khoản demo
 * để minh hoạ phân quyền giữa sinh viên / giảng viên / quản trị.
 */
export function LoginForm() {
  const t = useTranslations();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [loadingRole, setLoadingRole] = useState<UserRole | null>(null);
  const [loginError, setLoginError] = useState<{ code: string; message: string } | null>(null);

  const schema = useMemo(() => createLoginSchema(t), [t]);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { code: '', password: '', rememberMe: true },
  });

  const redirectAfter = async (role: UserRole) => {
    const next = searchParams.get('next');
    if (role === 'student' && !next) {
      try {
        const progress = await curriculumService.getMyOverallProgress();
        if (!progress.hasActiveRoadmap) {
          router.replace('/onboarding');
          return;
        }
      } catch {
        // Fallback to role landing route on error
      }
    }
    router.replace(next ?? ROLE_LANDING_ROUTE[role]);
  };

  const onSubmit = async (values: LoginFormValues) => {
    setLoginError(null);
    try {
      const user = await login(values);
      toast.success(t('auth.login.success'));
      await redirectAfter(user.role);
    } catch (error) {
      const err = normalizeError(error);
      setLoginError({ code: err.code, message: err.message });
      toast.error(err.message);
    }
  };

  const quickLogin = async (code: string, password: string, role: UserRole) => {
    setLoginError(null);
    setLoadingRole(role);
    try {
      const user = await login({ code, password, rememberMe: true });
      toast.success(t('auth.login.success'));
      await redirectAfter(user.role);
    } catch (error) {
      const err = normalizeError(error);
      setLoginError({ code: err.code, message: err.message });
      toast.error(err.message);
    } finally {
      setLoadingRole(null);
    }
  };

  const submitting = form.formState.isSubmitting;

  return (
    <div className="space-y-6">
      {loginError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <div className="flex-1">
            <p className="font-medium">{loginError.message}</p>
            {loginError.code === 'NETWORK_ERROR' && (
              <p className="mt-1 text-xs opacity-90">
                Hãy kiểm tra kết nối mạng hoặc đảm bảo backend API đang hoạt động tại cổng 8080.
              </p>
            )}
          </div>
          {loginError.code === 'NETWORK_ERROR' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 border-destructive/30 text-xs text-destructive hover:bg-destructive/10"
              onClick={() => form.handleSubmit(onSubmit)()}
            >
              Thử lại
            </Button>
          )}
        </div>
      ) : null}

      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit(onSubmit)(e);
          }}
          className="space-y-4"
          noValidate
        >
          <FormField
            control={form.control}
            name="code"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth.login.code')}</FormLabel>
                <FormControl>
                  <Input
                    autoComplete="username"
                    inputMode="text"
                    placeholder="2300273"
                    disabled={submitting}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth.login.password')}</FormLabel>
                <div className="relative">
                  <FormControl>
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="••••••"
                      disabled={submitting}
                      className="pr-10"
                      {...field}
                    />
                  </FormControl>
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="flex items-center justify-between gap-2">
            <FormField
              control={form.control}
              name="rememberMe"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={(value) => field.onChange(Boolean(value))} />
                  </FormControl>
                  <FormLabel className="cursor-pointer text-sm font-normal text-muted-foreground">
                    {t('auth.login.remember')}
                  </FormLabel>
                </FormItem>
              )}
            />
            <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">
              {t('auth.login.forgot')}
            </Link>
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <LogIn className="size-4" aria-hidden="true" />}
            {t('auth.login.submit')}
          </Button>
        </form>
      </Form>

      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <span className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-card px-2 text-xs uppercase tracking-wide text-muted-foreground">
            {t('auth.demo.title')}
          </span>
        </div>
      </div>

      <DemoAccounts onSelect={quickLogin} loadingRole={loadingRole} disabled={submitting} />
    </div>
  );
}
