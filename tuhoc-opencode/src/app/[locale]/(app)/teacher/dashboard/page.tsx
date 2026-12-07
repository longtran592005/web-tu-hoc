import { redirect } from 'next/navigation';

/**
 * Mốc 7b.1: Gộp /teacher và /teacher/dashboard về một route chính là /teacher.
 * Trang này chuyển hướng vĩnh viễn về /teacher, giữ nguyên locale hiện tại.
 */
export const dynamic = 'force-dynamic';

export default function TeacherDashboardRedirectPage({ params }: { params: { locale: string } }) {
  redirect(`/${params.locale}/teacher`);
}
