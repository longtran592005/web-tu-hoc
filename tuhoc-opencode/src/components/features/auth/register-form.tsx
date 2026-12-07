'use client';

import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Loader2, UserPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { getErrorMessage } from '@/lib/errors';
import { ROLE_LANDING_ROUTE } from '@/lib/navigation';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { createRegisterSchema, type RegisterFormValues } from '@/lib/schemas';
import {
  CLASS_OPTIONS,
  MAJORS,
  classFromStudentCode,
  cohortFromStudentCode,
  cohortLabel,
  isValidStudentCode,
  type ClassCode,
} from '@/lib/school';
import { useAuth } from '@/hooks/use-auth';
import { coursesService } from '@/services';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

/**
 * Form đăng ký tài khoản sinh viên.
 * Tài khoản giảng viên và quản trị viên do Quản trị viên cấp trong trang Quản lý người dùng.
 */
export function RegisterForm() {
  const t = useTranslations();
  const router = useRouter();
  const { register } = useAuth();
  const schema = useMemo(() => createRegisterSchema(t), [t]);

  const { data: majorsData } = useQuery({
    queryKey: ['majors'],
    queryFn: () => coursesService.listMajors(),
    staleTime: QUERY_STALE_TIME.static,
  });

  const majors = useMemo(() => {
    if (majorsData && majorsData.length > 0) return majorsData;
    return MAJORS.map((m) => ({ id: m.id, code: m.code, name: m.nameVi }));
  }, [majorsData]);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: '',
      code: '',
      email: '',
      role: 'student',
      majorId: 'maj_cntt',
      className: 'DH12-CNTT',
      password: '',
      confirmPassword: '',
      agreeTerms: false,
    },
  });

  const code = form.watch('code');
  const selectedClass = form.watch('className');
  const derivedClass = classFromStudentCode(code);
  const derivedCohort = cohortFromStudentCode(code);
  const submitting = form.formState.isSubmitting;

  // Tự động gợi ý lớp khi nhập mã sinh viên hợp lệ nếu người dùng chưa chọn
  useEffect(() => {
    if (derivedClass && (!selectedClass || selectedClass === 'DH12-CNTT')) {
      form.setValue('className', derivedClass);
    }
  }, [derivedClass, form, selectedClass]);

  const onSubmit = async (values: RegisterFormValues) => {
    try {
      const user = await register({
        fullName: values.fullName,
        code: values.code,
        email: values.email || undefined,
        role: 'student',
        majorId: values.majorId || undefined,
        className: (values.className as ClassCode) || undefined,
        password: values.password,
        confirmPassword: values.confirmPassword,
        agreeTerms: values.agreeTerms,
      });

      if (user?.status === 'pending' || (user as any)?.pendingApproval) {
        toast.success(
          'Đăng ký tài khoản thành công! Vui lòng chờ Giảng viên hoặc Quản trị viên phê duyệt trước khi đăng nhập.',
          { duration: 8000 }
        );
        router.replace('/login');
        return;
      }

      toast.success(t('auth.register.success'));
      router.replace(ROLE_LANDING_ROUTE[user.role]);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('auth.register.fullName')}</FormLabel>
              <FormControl>
                <Input autoComplete="name" placeholder="Nguyễn Văn A" disabled={submitting} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="code"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth.register.code')}</FormLabel>
                <FormControl>
                  <Input
                    autoComplete="username"
                    inputMode="numeric"
                    placeholder="2300273"
                    maxLength={7}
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
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t('auth.register.email')}
                  <span className="ml-1 font-normal text-muted-foreground">({t('common.optional')})</span>
                </FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="email"
                    placeholder="email@alh.edu.vn"
                    disabled={submitting}
                    {...field}
                    value={field.value ?? ''}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="majorId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth.register.major')}</FormLabel>
                <Select value={field.value || undefined} onValueChange={field.onChange} disabled={submitting}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder={t('common.optional')} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {majors.map((major) => (
                      <SelectItem key={major.id} value={major.id}>
                        {major.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="className"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Lớp sinh hoạt{' '}
                  {isValidStudentCode(code) && derivedCohort ? (
                    <span className="text-xs font-normal text-muted-foreground">({cohortLabel(derivedCohort)})</span>
                  ) : null}
                </FormLabel>
                <Select value={field.value || 'DH12-CNTT'} onValueChange={field.onChange} disabled={submitting}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Chọn lớp" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CLASS_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth.register.password')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" disabled={submitting} {...field} />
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
                <FormLabel>{t('auth.register.confirmPassword')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" disabled={submitting} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="agreeTerms"
          render={({ field }) => (
            <FormItem className="space-y-1">
              <div className="flex items-start space-x-2">
                <FormControl>
                  <Checkbox
                    className="mt-0.5"
                    checked={field.value}
                    onCheckedChange={(value) => field.onChange(Boolean(value))}
                    disabled={submitting}
                  />
                </FormControl>
                <FormLabel className="cursor-pointer text-sm font-normal leading-snug text-muted-foreground">
                  {t('auth.register.agree')}
                </FormLabel>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <UserPlus className="size-4" aria-hidden="true" />
          )}
          {t('auth.register.submit')}
        </Button>

        <p className="text-center text-sm text-muted-foreground">
          {t('auth.register.haveAccount')}{' '}
          <Link href="/login" className="font-medium text-primary hover:underline">
            {t('auth.register.loginNow')}
          </Link>
        </p>
      </form>
    </Form>
  );
}
