'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import { LogOut, MessageSquare, Moon, Sun } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { NAV_SECTIONS, ROLE_LANDING_ROUTE } from '@/lib/navigation';
import { QUERY_STALE_TIME } from '@/lib/constants';
import { env } from '@/lib/env';
import { useAuth } from '@/hooks/use-auth';
import { useUiStore } from '@/stores/ui.store';
import { adminService, aiService, codeService, coursesService, essaysService, flashcardsService, knowledgeService, quizService, searchService } from '@/services';
import { Icon } from '@/components/common/icon';
import { Button } from '@/components/ui/button';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import type { NavItem } from '@/types';

/**
 * Bảng tìm kiếm nhanh (Ctrl/Cmd + K).
 *
 * Gồm điều hướng trong ứng dụng, môn học đang học và một vài hành động nhanh.
 * Tìm kiếm ngữ nghĩa đầy đủ (tài liệu, diễn đàn…) thuộc mốc 6.
 */
export function GlobalSearchDialog() {
  const t = useTranslations('command');
  const tNav = useTranslations();
  const router = useRouter();
  const open = useUiStore((state) => state.commandOpen);
  const setOpen = useUiStore((state) => state.setCommandOpen);
  const { user, role, logout, switchRole } = useAuth();
  const { setTheme, resolvedTheme } = useTheme();

  const { data: courses } = useQuery({
    queryKey: ['courses', 'list', 'search'],
    queryFn: () => coursesService.list(),
    staleTime: QUERY_STALE_TIME.static,
    enabled: open,
  });

  // Mốc 3: Ctrl+K tìm được cả hội thoại AI và kho FAQ (đều miễn phí).
  const { data: conversations } = useQuery({
    queryKey: ['ai', 'conversations', 'command'],
    queryFn: () => aiService.listConversations(),
    staleTime: QUERY_STALE_TIME.short,
    enabled: open,
  });

  const { data: faqEntries } = useQuery({
    queryKey: ['ai', 'faq', 'command'],
    queryFn: () => aiService.getFaqEntries(),
    staleTime: QUERY_STALE_TIME.medium,
    enabled: open,
  });

  // Mốc 4: Ctrl+K tìm được cả bộ thẻ, thẻ ghi nhớ, ngân hàng câu hỏi và khái niệm.
  // Tìm thẻ dùng ô nhập có trì hoãn nhẹ để không gọi service ở mỗi ký tự.
  const [term, setTerm] = useState('');
  const [debouncedTerm, setDebouncedTerm] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedTerm(term), 250);
    return () => window.clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    if (!open) {
      setTerm('');
      setDebouncedTerm('');
    }
  }, [open]);

  const { data: decks } = useQuery({
    queryKey: ['flashcards', 'decks', 'command'],
    queryFn: () => flashcardsService.listDecks(),
    staleTime: QUERY_STALE_TIME.short,
    enabled: open,
  });

  const { data: cardMatches } = useQuery({
    queryKey: ['flashcards', 'cards', 'command', debouncedTerm],
    queryFn: () => flashcardsService.searchCards(debouncedTerm, 6),
    staleTime: QUERY_STALE_TIME.short,
    enabled: open && debouncedTerm.trim().length >= 2,
  });

  const { data: banks } = useQuery({
    queryKey: ['quiz', 'banks', 'command'],
    queryFn: () => quizService.listBanks(),
    staleTime: QUERY_STALE_TIME.medium,
    enabled: open,
  });

  const { data: concepts } = useQuery({
    queryKey: ['knowledge', 'concepts', 'command'],
    queryFn: () => knowledgeService.listConcepts(),
    staleTime: QUERY_STALE_TIME.long,
    enabled: open,
  });

  // Mốc 5: Ctrl+K tìm được cả bài luyện code và đề tự luận (miễn phí, chỉ điều hướng).
  const { data: codeProblems } = useQuery({
    queryKey: ['code', 'problems', 'command', debouncedTerm],
    queryFn: () => codeService.listProblems({ search: debouncedTerm.trim() || undefined, sortBy: 'recent' }),
    staleTime: QUERY_STALE_TIME.short,
    enabled: open,
  });

  const { data: essays } = useQuery({
    queryKey: ['essays', 'list', 'command', debouncedTerm],
    queryFn: () => essaysService.listAssignments({ search: debouncedTerm.trim() || undefined, sortBy: 'due' }),
    staleTime: QUERY_STALE_TIME.medium,
    enabled: open,
  });

  // (Mốc 6): Ctrl+K truy vấn TÌM KIẾM TOÀN CỤC trên searchService — các nguồn
  // PDF/video/thẻ/code/diễn đàn/nhóm/note đều đi qua một endpoint duy nhất.
  const globalSearch = useQuery({
    queryKey: ['search', 'global', 'command', debouncedTerm],
    queryFn: () => searchService.query(debouncedTerm, 'keyword'),
    staleTime: QUERY_STALE_TIME.short,
    enabled: open && debouncedTerm.trim().length >= 2,
  });

  // Mốc 7c: Ctrl+K cho giảng viên/admin tìm sinh viên theo mã hoặc tên
  const isTeacherOrAdmin = role === 'teacher' || role === 'admin';
  const { data: studentResults } = useQuery({
    queryKey: ['admin', 'students', 'command', debouncedTerm],
    queryFn: () => adminService.searchStudents(debouncedTerm.trim()),
    staleTime: QUERY_STALE_TIME.short,
    enabled: open && isTeacherOrAdmin && debouncedTerm.trim().length >= 2,
  });

  const run = (action: () => void) => {
    setOpen(false);
    // Đóng dialog trước rồi mới điều hướng để tránh giật giao diện
    window.setTimeout(action, 0);
  };

  const navigationItems = NAV_SECTIONS.flatMap((section) =>
    section.items.filter((item) => item.status === 'ready' && (!role || item.roles.includes(role))),
  );

  const deckNameById = new Map((decks ?? []).map((deck) => [deck.id, deck.name]));

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder={t('placeholder')} value={term} onValueChange={setTerm} />
      <CommandList>
        <CommandEmpty>{t('noResults')}</CommandEmpty>

        {globalSearch.isError ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-destructive">
            <span>Không thể tìm kiếm lúc này.</span>
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => void globalSearch.refetch()}>
              Thử lại
            </Button>
          </div>
        ) : null}

        {globalSearch.data && globalSearch.data.results?.length > 0 ? (
          <>
            {(globalSearch.data.suggestions ?? []).length > 0 ? (
              <p className="px-3 pb-1 pt-2 text-[0.7rem] text-muted-foreground">
                {t('globalSuggestions', { items: (globalSearch.data.suggestions ?? []).slice(0, 3).join(' · ') })}
              </p>
            ) : null}
            <CommandGroup heading={`${t('groups.globalSearch')} · ${globalSearch.data.total}`}>
              {globalSearch.data.results.slice(0, 8).map((result) => (
                <CommandItem
                  key={`${result.entityType}-${result.id}`}
                  value={`${result.title} ${result.subtitle} ${result.snippet}`}
                  onSelect={() => run(() => router.push(result.href))}
                >
                  <Icon name={result.icon} className="mr-2 size-4 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">
                    {result.title}
                    {result.subtitle ? <span className="ml-1.5 text-xs text-muted-foreground">— {result.subtitle}</span> : null}
                  </span>
                  <CommandShortcut>{result.matchType === 'semantic' ? t('labels.semantic') : t('labels.keyword')}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        <CommandGroup heading={t('groups.navigation')}>
          {navigationItems.map((item: NavItem) => (
            <CommandItem
              key={item.key}
              value={`${tNav(item.labelKey)} ${item.href}`}
              onSelect={() => run(() => router.push(item.href))}
            >
              <Icon name={item.icon} className="mr-2 size-4 text-muted-foreground" />
              {tNav(item.labelKey)}
              <CommandShortcut>{item.href}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>

        {isTeacherOrAdmin && studentResults && studentResults.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading="Sinh viên (tìm theo mã/tên)">
              {studentResults.slice(0, 6).map((student) => (
                <CommandItem
                  key={student.id}
                  value={`${student.code} ${student.fullName} ${student.className ?? ''}`}
                  onSelect={() => run(() => router.push(role === 'admin' ? '/admin/users' : '/teacher/at-risk'))}
                >
                  <Icon name="user" className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{student.fullName}</span>
                  {student.className ? (
                    <span className="ml-2 text-xs text-muted-foreground">({student.className})</span>
                  ) : null}
                  <CommandShortcut>{student.code}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {courses && courses.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.courses')}>
              {courses.slice(0, 8).map((course) => (
                <CommandItem
                  key={course.id}
                  value={`${course.name} ${course.code} ${course.shortName}`}
                  onSelect={() => run(() => router.push('/library'))}
                >
                  <span
                    className="mr-2 size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: course.colorHex }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{course.name}</span>
                  <CommandShortcut>{course.code}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {decks && decks.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.decks')}>
              {decks.slice(0, 6).map((deck) => (
                <CommandItem
                  key={deck.id}
                  value={`${deck.name} ${deck.courseName} ${deck.courseShortName}`}
                  onSelect={() => run(() => router.push(`/flashcards/${deck.id}`))}
                >
                  <Icon name="layers" className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{deck.name}</span>
                  <CommandShortcut>{deck.courseShortName}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {cardMatches && cardMatches.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.cards')}>
              {cardMatches.map((card) => (
                <CommandItem
                  key={card.id}
                  value={`${card.front ?? ''} ${card.back ?? ''} ${(card.tags ?? []).join(' ')}`}
                  onSelect={() => run(() => router.push(`/flashcards/${card.deckId}`))}
                >
                  <Icon name="credit-card" className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{card.front}</span>
                  <CommandShortcut>{deckNameById.get(card.deckId) ?? t('labels.card')}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {banks && banks.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.quizzes')}>
              {banks.slice(0, 6).map((bank) => (
                <CommandItem
                  key={bank.id}
                  value={`${bank.title ?? ''} ${bank.courseName ?? ''} ${bank.courseShortName ?? ''} ${(bank.tags ?? []).join(' ')}`}
                  onSelect={() => run(() => router.push(`/quiz?bank=${bank.id}`))}
                >
                  <Icon name="list-checks" className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{bank.title}</span>
                  <CommandShortcut>{t('labels.questions', { count: bank.questionCount })}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {concepts && concepts.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.concepts')}>
              {concepts.slice(0, 8).map((concept) => (
                <CommandItem
                  key={concept.id}
                  value={`${concept.name ?? ''} ${concept.nameEn ?? ''} ${concept.courseShortName ?? ''} ${(concept.tags ?? []).join(' ')}`}
                  onSelect={() => run(() => router.push(`/knowledge-graph?concept=${concept.id}`))}
                >
                  <Icon name="share-2" className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{concept.name}</span>
                  <CommandShortcut>{concept.courseShortName}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {conversations && conversations.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.conversations')}>
              {conversations.slice(0, 6).map((conversation) => (
                <CommandItem
                  key={conversation.id}
                  value={`${conversation.title} ${conversation.lastMessagePreview}`}
                  onSelect={() => run(() => router.push(`/advisor?conv=${conversation.id}`))}
                >
                  <MessageSquare className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{conversation.title}</span>
                  <CommandShortcut>{t('labels.conversation')}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {faqEntries && faqEntries.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.faq')}>
              {faqEntries.slice(0, 6).map((entry) => (
                <CommandItem
                  key={entry.id}
                  value={`${entry.question} ${entry.answer} ${entry.courseName}`}
                  onSelect={() => run(() => router.push(`/advisor?q=${encodeURIComponent(entry.question)}`))}
                >
                  <Icon name="help-circle" className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{entry.question}</span>
                  <CommandShortcut>{entry.courseName}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {codeProblems && codeProblems.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.codeProblems')}>
              {codeProblems.slice(0, 6).map((problem) => (
                <CommandItem
                  key={problem.id}
                  value={`${problem.title ?? ''} ${problem.courseName ?? ''} ${problem.topic ?? ''} ${(problem.tags ?? []).join(' ')}`}
                  onSelect={() => run(() => router.push(`/code/${problem.id}`))}
                >
                  <Icon name="code-2" className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{problem.title}</span>
                  <CommandShortcut>{problem.courseShortName}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {essays && essays.length > 0 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('groups.essays')}>
              {essays.slice(0, 6).map((essay) => (
                <CommandItem
                  key={essay.id}
                  value={`${essay.title} ${essay.courseName} ${essay.chapterTitle ?? ''}`}
                  onSelect={() =>
                    run(() => router.push(role === 'student' ? `/essays/${essay.id}` : '/essays/review'))
                  }
                >
                  <Icon name="file-pen" className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate">{essay.title}</span>
                  <CommandShortcut>{essay.courseShortName}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        <CommandSeparator />
        <CommandGroup heading={t('groups.actions')}>
          <CommandItem
            value={t('actions.toggleTheme')}
            onSelect={() =>
              run(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'))
            }
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="mr-2 size-4 text-muted-foreground" />
            ) : (
              <Moon className="mr-2 size-4 text-muted-foreground" />
            )}
            {t('actions.toggleTheme')}
          </CommandItem>

          {env.useMock && user ? (
            <CommandItem
              value={t('actions.switchRole')}
              onSelect={() =>
                run(() => {
                  const next = user.role === 'student' ? 'teacher' : user.role === 'teacher' ? 'admin' : 'student';
                  void switchRole(next).then(() => router.replace(ROLE_LANDING_ROUTE[next]));
                })
              }
            >
              <Icon name="user-round" className="mr-2 size-4 text-muted-foreground" />
              {t('actions.switchRole')}
              <CommandShortcut>{user.role}</CommandShortcut>
            </CommandItem>
          ) : null}

          <CommandItem
            value={t('actions.logout')}
            onSelect={() =>
              run(() => {
                void logout().then(() => router.replace('/login'));
              })
            }
          >
            <LogOut className="mr-2 size-4 text-muted-foreground" />
            {t('actions.logout')}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
