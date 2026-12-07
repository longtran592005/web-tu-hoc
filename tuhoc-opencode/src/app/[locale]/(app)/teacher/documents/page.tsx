import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function TeacherDocumentsRedirectPage({ params }: { params: { locale: string } }) {
  redirect(`/${params.locale}/teacher/library`);
}
