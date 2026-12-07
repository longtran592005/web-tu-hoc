'use client';

import { Bookmark, RotateCcw, Search, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { Course, DifficultyLevel, DocumentFilters, DocumentTag, OfficialLevel, ResourceType, Semester } from '@/types';

const RESOURCE_TYPES: ResourceType[] = ['pdf', 'slide', 'docx', 'pptx', 'video', 'youtube', 'article', 'link'];
const DIFFICULTIES: DifficultyLevel[] = ['easy', 'medium', 'hard'];
const LEVELS: OfficialLevel[] = ['required', 'reference', 'optional'];
const SORTS: NonNullable<DocumentFilters['sortBy']>[] = ['recent', 'title', 'popular', 'duration', 'progress', 'rating'];

export interface LibraryFiltersProps {
  filters: DocumentFilters;
  onChange: (patch: Partial<DocumentFilters>) => void;
  onReset: () => void;
  courses: Course[];
  semesters: Semester[];
  tags: DocumentTag[];
  /** Tab đang mở: tài liệu nhà trường hay tài liệu của tôi */
  scope: 'school' | 'personal' | 'community';
  className?: string;
}

/**
 * Thanh lọc học liệu: môn, học kỳ, loại, độ khó, tag, mức bắt buộc, sắp xếp.
 *
 * Toàn bộ lựa chọn được lưu lại (localStorage) nên khi quay lại trang người học
 * không phải thiết lập lại (mục 2 mốc 2 — "lọc và lưu lại lựa chọn").
 */
export function LibraryFilters({
  filters,
  onChange,
  onReset,
  courses,
  semesters,
  tags,
  scope,
  className,
}: LibraryFiltersProps) {
  const t = useTranslations('library');
  const tTypes = useTranslations('library.types');
  const selectedTags = filters.tagIds ?? [];
  const activeCount =
    (filters.courseId && filters.courseId !== 'all' ? 1 : 0) +
    (filters.semesterId && filters.semesterId !== 'all' ? 1 : 0) +
    (filters.resourceType && filters.resourceType !== 'all' ? 1 : 0) +
    (filters.difficulty && filters.difficulty !== 'all' ? 1 : 0) +
    (filters.officialLevel && filters.officialLevel !== 'all' ? 1 : 0) +
    (selectedTags.length > 0 ? 1 : 0) +
    (filters.onlyFavorites ? 1 : 0);

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={filters.search ?? ''}
            onChange={(event) => onChange({ search: event.target.value, page: 1 })}
            placeholder={t('searchPlaceholder')}
            className="pl-10"
            aria-label={t('searchPlaceholder')}
          />
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={filters.sortBy ?? 'recent'}
            onValueChange={(value) => onChange({ sortBy: value as DocumentFilters['sortBy'], page: 1 })}
          >
            <SelectTrigger className="w-[172px]" aria-label={t('filters.sort')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {t(`sort.${sort}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="icon" onClick={onReset} aria-label={t('filters.reset')} disabled={activeCount === 0 && !filters.search}>
            <RotateCcw className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={filters.courseId ?? 'all'} onValueChange={(value) => onChange({ courseId: value, chapterId: 'all', page: 1 })}>
          <SelectTrigger className="h-9 w-[190px] text-xs" aria-label={t('filters.course')}>
            <SelectValue placeholder={t('filters.course')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('filters.allCourses')}</SelectItem>
            {courses.map((course) => (
              <SelectItem key={course.id} value={course.id}>
                {course.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.semesterId ?? 'all'} onValueChange={(value) => onChange({ semesterId: value, page: 1 })}>
          <SelectTrigger className="h-9 w-[170px] text-xs" aria-label={t('filters.semester')}>
            <SelectValue placeholder={t('filters.semester')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('filters.allSemesters')}</SelectItem>
            {semesters.map((semester) => (
              <SelectItem key={semester.id} value={semester.id}>
                {semester.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.resourceType ?? 'all'}
          onValueChange={(value) => onChange({ resourceType: value as DocumentFilters['resourceType'], page: 1 })}
        >
          <SelectTrigger className="h-9 w-[150px] text-xs" aria-label={t('filters.type')}>
            <SelectValue placeholder={t('filters.type')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('filters.allTypes')}</SelectItem>
            {RESOURCE_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {tTypes(type)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.difficulty ?? 'all'}
          onValueChange={(value) => onChange({ difficulty: value as DocumentFilters['difficulty'], page: 1 })}
        >
          <SelectTrigger className="h-9 w-[140px] text-xs" aria-label={t('filters.difficulty')}>
            <SelectValue placeholder={t('filters.difficulty')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('filters.allDifficulties')}</SelectItem>
            {DIFFICULTIES.map((level) => (
              <SelectItem key={level} value={level}>
                {t(`difficulty.${level}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {scope === 'school' ? (
          <Select
            value={filters.officialLevel ?? 'all'}
            onValueChange={(value) => onChange({ officialLevel: value as DocumentFilters['officialLevel'], page: 1 })}
          >
            <SelectTrigger className="h-9 w-[150px] text-xs" aria-label={t('filters.level')}>
              <SelectValue placeholder={t('filters.level')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('filters.allLevels')}</SelectItem>
              {LEVELS.map((level) => (
                <SelectItem key={level} value={level}>
                  {t(`level.${level}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
              {t('filters.tags')}
              {selectedTags.length > 0 ? (
                <Badge variant="secondary" className="px-1.5 text-[10px]">
                  {selectedTags.length}
                </Badge>
              ) : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="max-h-80 w-64 overflow-auto">
            <div className="space-y-2">
              {tags.map((tag) => {
                const checked = selectedTags.includes(tag.id);
                return (
                  <div key={tag.id} className="flex items-center gap-2">
                    <Checkbox
                      id={`tag-${tag.id}`}
                      checked={checked}
                      onCheckedChange={(value) =>
                        onChange({
                          tagIds: value ? [...selectedTags, tag.id] : selectedTags.filter((id) => id !== tag.id),
                          page: 1,
                        })
                      }
                    />
                    <Label htmlFor={`tag-${tag.id}`} className="flex-1 cursor-pointer text-sm font-normal">
                      {tag.name}
                    </Label>
                    <span className="text-xs text-muted-foreground">{tag.usageCount}</span>
                  </div>
                );
              })}
              {tags.length === 0 ? <p className="text-sm text-muted-foreground">{t('filters.noTags')}</p> : null}
            </div>
          </PopoverContent>
        </Popover>

        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input px-3 text-xs">
          <Switch checked={filters.onlyFavorites ?? false} onCheckedChange={(value) => onChange({ onlyFavorites: value, page: 1 })} />
          <span className="flex items-center gap-1">
            <Bookmark className="size-3.5" aria-hidden="true" />
            {t('filters.favorites')}
          </span>
        </label>

        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input px-3 text-xs">
          <Switch
            checked={filters.semanticSearch ?? false}
            onCheckedChange={(value) => onChange({ semanticSearch: value, page: 1 })}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex items-center gap-1">
                <Sparkles className="size-3.5" aria-hidden="true" />
                {t('filters.semantic')}
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">{t('filters.semanticHint')}</TooltipContent>
          </Tooltip>
        </label>

        {activeCount > 0 ? (
          <button type="button" onClick={onReset} className="text-xs text-primary underline-offset-2 hover:underline">
            {t('filters.clearCount', { count: activeCount })}
          </button>
        ) : null}
      </div>
    </div>
  );
}
