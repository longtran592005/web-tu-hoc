'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, KeyRound, Loader2, MailCheck, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { getErrorMessage } from '@/lib/errors';
import {
  createForgotSchema,
  createResetPasswordSchema,
  type ForgotFormValues,
  type ResetPasswordFormValues,
} from '@/lib/schemas';
import { authService } from '@/services';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

/**
 * Luồng quên mật khẩu hai bước: gửi yêu cầu → đặt lại mật khẩu bằng mã nhận được.
 * Ở chế độ mock, mã đặt lại được trả về ngay trong thông báo để tiện thử nghiệm.
 */
export function ForgotPasswordForm() {
  const t = useTranslations();
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [maskedEmail, setMaskedEmail] = useState('');

  const requestSchema = useMemo(() => createForgotSchema(t), [t]);
  const resetSchema = useMemo(() => createResetPasswordSchema(t), [t]);

  const requestForm = useForm<ForgotFormValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: { email: '' },
  });

  const resetForm = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { token: '', password: '', confirmPassword: '' },
  });

  const onRequest = async (values: ForgotFormValues) => {
    try {
      const result = await authService.requestPasswordReset(values);
      setMaskedEmail(result.maskedEmail);
      setStep('reset');
      toast.success(t('auth.forgot.sent'), { description: result.message });
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const onReset = async (values: ResetPasswordFormValues) => {
    try {
      await authService.resetPassword(values);
      toast.success(t('auth.forgot.resetSuccess'));
      router.replace('/login');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  if (step === 'reset') {
    const submitting = resetForm.formState.isSubmitting;
    return (
      <div className="space-y-5">
        <Alert>
          <MailCheck className="size-4" aria-hidden="true" />
          <AlertTitle>{t('auth.forgot.submit')}</AlertTitle>
          <AlertDescription>{t('auth.forgot.sent')} · {maskedEmail}</AlertDescription>
        </Alert>

        <Form {...resetForm}>
          <form onSubmit={resetForm.handleSubmit(onReset)} className="space-y-4" noValidate>
            <FormField
              control={resetForm.control}
              name="token"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('auth.forgot.token')}</FormLabel>
                  <FormControl>
                    <Input placeholder="ALH-XXXXXX" className="font-mono" disabled={submitting} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={resetForm.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('auth.forgot.newPassword')}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" disabled={submitting} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={resetForm.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('auth.forgot.confirmPassword')}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" disabled={submitting} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <KeyRound className="size-4" aria-hidden="true" />}
              {t('auth.forgot.submitReset')}
            </Button>

            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => setStep('request')}
              disabled={submitting}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t('auth.forgot.backToLogin')}
            </Button>
          </form>
        </Form>
      </div>
    );
  }

  const submitting = requestForm.formState.isSubmitting;

  return (
    <Form {...requestForm}>
      <form onSubmit={requestForm.handleSubmit(onRequest)} className="space-y-4" noValidate>
        <FormField
          control={requestForm.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('auth.forgot.email')}</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" placeholder="email@alh.edu.vn" disabled={submitting} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
          {t('auth.forgot.submit')}
        </Button>

        <Button type="button" variant="ghost" className="w-full" asChild>
          <Link href="/login">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('auth.forgot.backToLogin')}
          </Link>
        </Button>
      </form>
    </Form>
  );
}
