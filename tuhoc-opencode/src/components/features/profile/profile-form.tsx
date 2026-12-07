'use client';

import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Save } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { getErrorMessage } from '@/lib/errors';
import { createProfileSchema, type ProfileFormValues } from '@/lib/schemas';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

const LEARNING_STYLES = ['visual', 'reading', 'practice', 'mixed'] as const;

/** Form cập nhật thông tin cá nhân và mục tiêu học tập. */
export function ProfileForm() {
  const t = useTranslations('profile');
  const tVal = useTranslations();
  const { user, updateProfile } = useAuth();
  const schema = useMemo(() => createProfileSchema(tVal), [tVal]);

  const student = user?.studentProfile;
  const isStudent = Boolean(student);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: user?.fullName ?? '',
      phone: user?.phone ?? '',
      bio: user?.bio ?? '',
      learningGoal: student?.learningGoal ?? '',
      careerInterest: student?.careerInterest ?? '',
      dailyStudyTargetMinutes: student?.dailyStudyTargetMinutes ?? 90,
      weeklyStudyTargetMinutes: student?.weeklyStudyTargetMinutes ?? 600,
      preferredLearningStyle: student?.preferredLearningStyle ?? 'mixed',
    },
  });

  const onSubmit = async (values: ProfileFormValues) => {
    try {
      await updateProfile({
        fullName: values.fullName,
        phone: values.phone,
        bio: values.bio,
        learningGoal: values.learningGoal,
        careerInterest: values.careerInterest,
        dailyStudyTargetMinutes: Number(values.dailyStudyTargetMinutes),
        weeklyStudyTargetMinutes: Number(values.weeklyStudyTargetMinutes),
        preferredLearningStyle: values.preferredLearningStyle,
      });
      toast.success(t('saveSuccess'));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const submitting = form.formState.isSubmitting;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="fullName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('fullName')}</FormLabel>
                <FormControl>
                  <Input autoComplete="name" disabled={submitting} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('phone')}</FormLabel>
                <FormControl>
                  <Input autoComplete="tel" placeholder="0912 345 678" disabled={submitting} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="bio"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('bio')}</FormLabel>
              <FormControl>
                <Textarea rows={3} maxLength={600} disabled={submitting} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {isStudent ? (
          <>
            <FormField
              control={form.control}
              name="learningGoal"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('learningGoal')}</FormLabel>
                  <FormControl>
                    <Textarea rows={2} maxLength={300} disabled={submitting} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="dailyStudyTargetMinutes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('dailyTarget')}</FormLabel>
                    <FormControl>
                      <Input type="number" min={15} max={600} step={5} disabled={submitting} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="weeklyStudyTargetMinutes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('weeklyTarget')}</FormLabel>
                    <FormControl>
                      <Input type="number" min={60} max={4000} step={30} disabled={submitting} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="preferredLearningStyle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('learningStyle')}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={submitting}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {LEARNING_STYLES.map((style) => (
                          <SelectItem key={style} value={style}>
                            {t(`styles.${style}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="careerInterest"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('careerInterest')}</FormLabel>
                  <FormControl>
                    <Input placeholder="backend, frontend, data…" disabled={submitting} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
            {t('save')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
