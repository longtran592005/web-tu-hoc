import type { Metadata } from 'next';
import { CurriculumEditor } from '@/components/features/curriculum/curriculum-editor';

export const metadata: Metadata = {
  title: 'Quản lý lộ trình học tập - Giảng viên',
};

export default function TeacherCurriculumPage() {
  return <CurriculumEditor role="teacher" />;
}
