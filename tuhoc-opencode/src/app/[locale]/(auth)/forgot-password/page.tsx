import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthShell } from '@/components/features/auth/auth-shell';
import { ForgotPasswordForm } from '@/components/features/auth/forgot-password-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.forgot');
  return { title: t('title'), description: t('subtitle') };
}

/** Trang quên mật khẩu: gửi yêu cầu rồi đặt lại mật khẩu bằng mã nhận được. */
export default async function ForgotPasswordPage() {
  const t = await getTranslations('auth.forgot');

  return (
    <AuthShell title={t('title')} subtitle={t('subtitle')}>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
