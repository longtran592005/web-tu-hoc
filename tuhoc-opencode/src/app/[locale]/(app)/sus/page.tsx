import type { Metadata } from 'next';
import { SusSurveyView } from '@/components/features/feedback/sus-survey-view';

export const metadata: Metadata = {
  title: 'Khảo sát trải nghiệm học tập (SUS)',
  description: 'Đánh giá mức độ hài lòng và thuận tiện khi sử dụng nền tảng (Brooke 1996, ẩn danh)',
};

export default function SusPage() {
  return <SusSurveyView />;
}
