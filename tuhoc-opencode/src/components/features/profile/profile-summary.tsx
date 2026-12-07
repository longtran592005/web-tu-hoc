'use client';

import { BookOpen, Briefcase, Building2, CalendarDays, GraduationCap, IdCard, Mail, Phone, ShieldCheck, Star, University } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { SupportedLocale } from '@/lib/constants';
import { formatDateLong, formatNumber, formatScore } from '@/lib/format';
import { cohortLabel, kCohortLabel, SCHOOL } from '@/lib/school';
import { useAuth } from '@/hooks/use-auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RoleBadge } from '@/components/common/role-badge';
import { Separator } from '@/components/ui/separator';

function initials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? words[words.length - 1]?.[0] ?? '' : '';
  return `${first}${last}`.toUpperCase() || '?';
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <span className="mt-0.5 text-muted-foreground" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

/** Thẻ tóm tắt hồ sơ theo vai trò: sinh viên / giảng viên / quản trị. */
export function ProfileSummary({ badgesCount = 0 }: { badgesCount?: number }) {
  const t = useTranslations('profile');
  const locale = useLocale() as SupportedLocale;
  const { user } = useAuth();

  if (!user) return null;

  const student = user.studentProfile;
  const teacher = user.teacherProfile;
  const admin = user.adminProfile;

  return (
    <Card className="h-full">
      <CardContent className="space-y-4 p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Avatar className="size-20">
            {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
            <AvatarFallback className="bg-gradient-to-br from-primary to-violet text-xl font-semibold text-primary-foreground">
              {initials(user.fullName)}
            </AvatarFallback>
          </Avatar>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold tracking-tight">{user.fullName}</h2>
            {student ? (
              <p className="text-xs text-muted-foreground">
                Lớp {student.className} · {kCohortLabel(student.cohort)} · Ngành {student.majorName} · {SCHOOL.faculty}
              </p>
            ) : null}
            <div className="flex items-center justify-center gap-2">
              <RoleBadge role={user.role} />
              {badgesCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-violet/30 bg-violet/10 px-1.5 py-0.5 text-[11px] font-medium text-violet">
                  <Star className="size-3 fill-current" aria-hidden="true" />
                  {formatNumber(badgesCount)}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <Separator />

        <div className="divide-y divide-border/60">
          <InfoRow icon={<Mail className="size-4" />} label={t('email')} value={user.email} />
          {user.phone ? <InfoRow icon={<Phone className="size-4" />} label={t('phone')} value={user.phone} /> : null}
          <InfoRow
            icon={<IdCard className="size-4" />}
            label={student ? t('studentCode') : t('personalInfo')}
            value={student ? student.studentCode : user.code}
          />

          {student ? (
            <>
              <InfoRow
                icon={<GraduationCap className="size-4" />}
                label={t('className')}
                value={`Lớp ${student.className} · ${kCohortLabel(student.cohort)} · Ngành ${student.majorName} · ${SCHOOL.faculty}`}
              />
              <InfoRow icon={<University className="size-4" />} label={t('school')} value={SCHOOL.name} />
              <InfoRow icon={<BookOpen className="size-4" />} label={t('major')} value={student.majorName} />
              <InfoRow icon={<Building2 className="size-4" />} label={t('faculty')} value={SCHOOL.faculty} />
              <InfoRow
                icon={<Star className="size-4" />}
                label={t('gpa')}
                value={`${formatScore(student.gpa, 4)} · ${student.creditsEarned} ${t('credits')}`}
              />
              <InfoRow
                icon={<CalendarDays className="size-4" />}
                label={t('enrolledCourses')}
                value={student.enrolledCourseIds.length}
              />
            </>
          ) : null}

          {teacher ? (
            <>
              <InfoRow icon={<University className="size-4" />} label={t('school')} value={SCHOOL.name} />
              <InfoRow icon={<Briefcase className="size-4" />} label={t('department')} value={teacher.departmentName} />
              {teacher.academicTitle ? (
                <InfoRow icon={<GraduationCap className="size-4" />} label={t('academicTitle')} value={teacher.academicTitle} />
              ) : null}
              {teacher.officeHours ? (
                <InfoRow icon={<CalendarDays className="size-4" />} label={t('officeHours')} value={teacher.officeHours} />
              ) : null}
            </>
          ) : null}

          {admin ? (
            <InfoRow
              icon={<ShieldCheck className="size-4" />}
              label={t('adminLevel')}
              value={t(`levels.${admin.adminLevel}`)}
            />
          ) : null}

          <InfoRow
            icon={<CalendarDays className="size-4" />}
            label={t('memberSince')}
            value={formatDateLong(user.createdAt, locale)}
          />
        </div>

        {user.bio ? (
          <>
            <Separator />
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t('bio')}</p>
              <p className="text-sm text-muted-foreground">{user.bio}</p>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Danh sách môn đang học (dùng ở trang cá nhân của sinh viên) */
export function EnrolledCoursesCard({ courses }: { courses: Array<{ courseId: string; courseName: string; colorHex: string; progressPercent: number }> }) {
  const t = useTranslations('profile');
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('enrolledCourses')}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 sm:grid-cols-2">
          {courses.map((course) => (
            <li key={course.courseId} className="flex items-center gap-2.5 rounded-xl border border-border/70 p-2.5">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: course.colorHex }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-sm">{course.courseName}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{Math.round(course.progressPercent)}%</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
