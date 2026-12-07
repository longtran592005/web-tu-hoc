import type { Metadata } from 'next';
import { OnboardingWizard } from '@/components/features/curriculum/onboarding-wizard';

export const metadata: Metadata = {
  title: 'Khởi tạo Lộ trình Học tập | AI Learning Hub',
  description: 'Chọn lĩnh vực, kiểm tra đầu vào và nhận lộ trình học tập cá nhân hóa',
};

export default function OnboardingPage() {
  return (
    <div className="min-h-screen py-8">
      <OnboardingWizard />
    </div>
  );
}
