'use client';

import { BookOpen, ChevronDown, FileText, GraduationCap, Layers, Lightbulb, PlaySquare, User, Users, Code2, Compass } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AI_CHAT_MODES, AI_SEARCH_SCOPES } from '@/lib/constants';
import { formatTimecode } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { AdvisorContext, AiChatMode, AiScopeConfig, AiSearchScope, ID } from '@/types';

export interface CourseOption {
  id: ID;
  name: string;
}

export interface ModeScopeBarProps {
  mode: AiChatMode;
  onModeChange: (mode: AiChatMode) => void;
  scope: AiScopeConfig;
  onScopeChange: (scope: AiScopeConfig) => void;
  context?: AdvisorContext | null;
  courses?: CourseOption[];
  className?: string;
}

const MODE_ICON: Record<AiChatMode, typeof BookOpen> = {
  rag: BookOpen,
  socratic: Lightbulb,
  'code-explain': Code2,
  'career-advice': Compass,
};

const MODE_HINT_KEY: Record<AiChatMode, string> = {
  rag: 'modeHints.rag',
  socratic: 'modeHints.socratic',
  'code-explain': 'modeHints.codeExplain',
  'career-advice': 'modeHints.careerAdvice',
};

const MODE_LABEL_KEY: Record<AiChatMode, string> = {
  rag: 'modes.rag',
  socratic: 'modes.socratic',
  'code-explain': 'modes.codeExplain',
  'career-advice': 'modes.careerAdvice',
};

const SCOPE_ICON: Record<AiSearchScope, typeof Layers> = {
  all: Layers,
  'school-only': GraduationCap,
  'personal-only': User,
  course: BookOpen,
  document: FileText,
};

const SCOPE_LABEL_KEY: Record<AiSearchScope, string> = {
  all: 'scopes.all',
  'school-only': 'scopes.schoolOnly',
  'personal-only': 'scopes.personalOnly',
  course: 'scopes.course',
  document: 'scopes.document',
};

/**
 * Thanh chọn chế độ trả lời và phạm vi tìm kiếm (mốc 3, mục 2).
 *
 * Phạm vi đổi được giữa cuộc trò chuyện bằng chip "Phạm vi"; ngữ cảnh trang hiện
 * tại (tài liệu/video và vị trí đang xem) hiển thị ngay cạnh để người học biết AI
 * đang đọc gì.
 */
export function ModeScopeBar({
  mode,
  onModeChange,
  scope,
  onScopeChange,
  context,
  courses = [],
  className,
}: ModeScopeBarProps) {
  const t = useTranslations('advisor');
  const ScopeIcon = SCOPE_ICON[scope.scope];

  const contextLabel = context?.documentTitle
    ? context.documentKind === 'video'
      ? t('context.video', { title: context.documentTitle, time: formatTimecode(context.timeSeconds ?? 0) })
      : t('context.document', { title: context.documentTitle, page: context.pageNumber ?? 1 })
    : null;

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Select value={mode} onValueChange={(value) => onModeChange(value as AiChatMode)}>
        <SelectTrigger className="h-8 w-[13.5rem] text-xs" aria-label={t('modeLabel')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {AI_CHAT_MODES.map((item) => {
            const Icon = MODE_ICON[item];
            return (
              <SelectItem key={item} value={item} className="text-xs">
                <span className="flex items-center gap-2">
                  <Icon className="size-3.5" aria-hidden="true" />
                  {t(MODE_LABEL_KEY[item])}
                </span>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
            <ScopeIcon className="size-3.5" aria-hidden="true" />
            {t(SCOPE_LABEL_KEY[scope.scope])}
            <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{t('scopeTitle')}</p>
          <div className="space-y-1">
            {AI_SEARCH_SCOPES.filter((item) => item !== 'course' && item !== 'document').map((item) => {
              const Icon = SCOPE_ICON[item];
              const active = scope.scope === item;
              return (
                <button
                  key={item}
                  type="button"
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                    active ? 'bg-primary/10 text-primary' : 'hover:bg-accent',
                  )}
                  aria-pressed={active}
                  onClick={() => onScopeChange({ ...scope, scope: item, courseId: undefined, documentId: undefined })}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {t(SCOPE_LABEL_KEY[item])}
                </button>
              );
            })}
          </div>
          {courses.length > 0 ? (
            <div className="space-y-1 border-t border-border pt-2">
              <p className="text-xs font-medium text-muted-foreground">{t('scopes.course')}</p>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {courses.map((course) => {
                  const active = scope.scope === 'course' && scope.courseId === course.id;
                  return (
                    <button
                      key={course.id}
                      type="button"
                      className={cn(
                        'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                        active ? 'bg-primary/10 text-primary' : 'hover:bg-accent',
                      )}
                      aria-pressed={active}
                      onClick={() => onScopeChange({ ...scope, scope: 'course', courseId: course.id, documentId: undefined })}
                    >
                      <Users className="size-3.5" aria-hidden="true" />
                      {course.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </PopoverContent>
      </Popover>

      {contextLabel ? (
        <Badge variant="secondary" className="gap-1 rounded-full text-[0.65rem] font-normal">
          {context?.documentKind === 'video' ? (
            <PlaySquare className="size-3" aria-hidden="true" />
          ) : (
            <FileText className="size-3" aria-hidden="true" />
          )}
          {contextLabel}
        </Badge>
      ) : null}

      <span className="hidden text-[0.7rem] text-muted-foreground lg:inline">{t(MODE_HINT_KEY[mode])}</span>
    </div>
  );
}
