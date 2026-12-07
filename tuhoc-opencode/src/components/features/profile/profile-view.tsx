'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { coursesService, gamificationService } from '@/services';
import { useAuth } from '@/hooks/use-auth';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { EnrolledCoursesCard, ProfileSummary } from './profile-summary';
import { ProfileForm } from './profile-form';

/**
 * Trang cá nhân: thẻ tóm tắt hồ sơ, form cập nhật thông tin và danh sách môn
 * đang học (chỉ sinh viên). Dữ liệu huy hiệu dùng chung cache với topbar.
 */
export function ProfileView() {
  const t = useTranslations('profile');
  const { user } = useAuth();
  const isStudent = Boolean(user?.studentProfile);

  const rewardsQuery = useQuery({
    queryKey: ['gamification', 'rewards'],
    queryFn: () => gamificationService.getRewards(),
    staleTime: QUERY_STALE_TIME.medium,
    enabled: isStudent,
  });

  const coursesQuery = useQuery({
    queryKey: ['courses', 'enrolled'],
    queryFn: () => coursesService.getEnrolled(),
    staleTime: QUERY_STALE_TIME.medium,
    enabled: isStudent,
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('subtitle')} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <ProfileSummary badgesCount={rewardsQuery.data?.badgeCollection?.totalEarned ?? 0} />
        </div>

        <div className="space-y-6 lg:col-span-2">
          {isStudent ? (
            coursesQuery.isLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : coursesQuery.isError ? (
              <ErrorState error={coursesQuery.error} onRetry={() => void coursesQuery.refetch()} />
            ) : (
              <EnrolledCoursesCard
                courses={(coursesQuery.data ?? []).map((course) => ({
                  courseId: course.id,
                  courseName: course.name,
                  colorHex: course.colorHex,
                  progressPercent: course.progressPercent,
                }))}
              />
            )
          ) : null}

          <ProfileForm />
        </div>
      </div>
    </div>
  );
}
