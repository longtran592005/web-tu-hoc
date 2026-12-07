import { z } from 'zod';
import { STUDENT_CODE_REGEX } from './school';

/**
 * Hàm dịch rút gọn, tương thích với `useTranslations()` của next-intl.
 * Truyền vào các schema để thông báo lỗi hiển thị đúng ngôn ngữ hiện hành.
 */
export type TranslateFn = (key: string, values?: Record<string, string | number>) => string;

const MIN_PASSWORD = 6;

/**
 * Bộ schema zod dùng chung cho form. Được tạo theo hàm để lấy thông báo lỗi
 * đã bản địa hoá thay vì hardcode tiếng Việt.
 */

export function createLoginSchema(t: TranslateFn) {
  return z.object({
    code: z.string().min(1, t('validation.codeRequired')).max(32),
    password: z.string().min(MIN_PASSWORD, t('validation.passwordMin', { min: MIN_PASSWORD })),
    rememberMe: z.boolean(),
  });
}
export type LoginFormValues = z.infer<ReturnType<typeof createLoginSchema>>;

export function createRegisterSchema(t: TranslateFn) {
  return z
    .object({
      fullName: z.string().min(2, t('validation.nameMin')),
      code: z.string().min(1, t('validation.codeRequired')),
      email: z
        .string()
        .optional()
        .refine((value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
          message: t('validation.emailInvalid'),
        }),
      role: z.enum(['student', 'teacher']).default('student'),
      majorId: z.string().optional(),
      className: z.string().optional(),
      password: z.string().min(MIN_PASSWORD, t('validation.passwordMin', { min: MIN_PASSWORD })),
      confirmPassword: z.string().min(MIN_PASSWORD, t('validation.passwordMin', { min: MIN_PASSWORD })),
      agreeTerms: z.boolean(),
    })
    .refine((values) => values.role !== 'student' || STUDENT_CODE_REGEX.test(values.code.trim()), {
      path: ['code'],
      message: t('validation.studentCodeInvalid'),
    })
    .refine((values) => values.password === values.confirmPassword, {
      path: ['confirmPassword'],
      message: t('validation.passwordMismatch'),
    })
    .refine((values) => values.agreeTerms, {
      path: ['agreeTerms'],
      message: t('validation.agreeTerms'),
    });
}
export type RegisterFormValues = z.infer<ReturnType<typeof createRegisterSchema>>;

export function createForgotSchema(t: TranslateFn) {
  return z.object({
    email: z.string().min(1, t('validation.required')).email(t('validation.emailInvalid')),
  });
}
export type ForgotFormValues = z.infer<ReturnType<typeof createForgotSchema>>;

export function createResetPasswordSchema(t: TranslateFn) {
  return z
    .object({
      token: z.string().min(4, t('validation.required')),
      password: z.string().min(MIN_PASSWORD, t('validation.passwordMin', { min: MIN_PASSWORD })),
      confirmPassword: z.string().min(MIN_PASSWORD, t('validation.passwordMin', { min: MIN_PASSWORD })),
    })
    .refine((values) => values.password === values.confirmPassword, {
      path: ['confirmPassword'],
      message: t('validation.passwordMismatch'),
    });
}
export type ResetPasswordFormValues = z.infer<ReturnType<typeof createResetPasswordSchema>>;

export function createProfileSchema(t: TranslateFn) {
  return z.object({
    fullName: z.string().min(2, t('validation.nameMin')),
    phone: z.string().optional(),
    bio: z.string().max(600).optional(),
    learningGoal: z.string().max(300).optional(),
    careerInterest: z.string().optional(),
    dailyStudyTargetMinutes: z.coerce.number().int().min(15, t('validation.numberRange', { min: 15, max: 600 })).max(600),
    weeklyStudyTargetMinutes: z.coerce.number().int().min(60, t('validation.numberRange', { min: 60, max: 4000 })).max(4000),
    preferredLearningStyle: z.enum(['visual', 'reading', 'practice', 'mixed']),
  });
}
export type ProfileFormValues = z.infer<ReturnType<typeof createProfileSchema>>;

export function createChangePasswordSchema(t: TranslateFn) {
  return z
    .object({
      currentPassword: z.string().min(1, t('validation.required')),
      newPassword: z.string().min(MIN_PASSWORD, t('validation.passwordMin', { min: MIN_PASSWORD })),
      confirmPassword: z.string().min(MIN_PASSWORD, t('validation.passwordMin', { min: MIN_PASSWORD })),
    })
    .refine((values) => values.newPassword === values.confirmPassword, {
      path: ['confirmPassword'],
      message: t('validation.passwordMismatch'),
    });
}
export type ChangePasswordFormValues = z.infer<ReturnType<typeof createChangePasswordSchema>>;

export { MIN_PASSWORD };
