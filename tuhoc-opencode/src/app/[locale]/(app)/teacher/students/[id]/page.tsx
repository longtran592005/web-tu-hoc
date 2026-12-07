import { TeacherStudentDetailView } from '@/components/features/teacher/teacher-student-detail-view';

export const dynamic = 'force-dynamic';

export default async function TeacherStudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TeacherStudentDetailView studentId={id} />;
}
