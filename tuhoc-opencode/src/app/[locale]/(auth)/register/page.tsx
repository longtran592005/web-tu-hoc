import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthShell } from '@/components/features/auth/auth-shell';
import { RegisterForm } from '@/components/features/auth/register-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.register');
  return { title: t('title'), description: t('subtitle') };
}

/** Trang tạo tài khoản mới (sinh viên hoặc giảng viên). */
export default async function RegisterPage() {
  const t = await getTranslations('auth.register');

  return (
    <AuthShell title={t('title')} subtitle={t('subtitle')}>
      <RegisterForm />
    </AuthShell>
  );
}
