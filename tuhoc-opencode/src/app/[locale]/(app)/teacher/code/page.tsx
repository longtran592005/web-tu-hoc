import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function TeacherCodeRedirectPage({ params }: { params: { locale: string } }) {
  redirect(`/${params.locale}/teacher/problems`);
}
