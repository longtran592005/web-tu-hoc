import type { Metadata } from 'next';
import { CurriculumEditor } from '@/components/features/curriculum/curriculum-editor';

export const metadata: Metadata = {
  title: 'Quản lý lộ trình học tập - Quản trị viên',
};

export default function AdminCurriculumPage() {
  return <CurriculumEditor role="admin" />;
}
