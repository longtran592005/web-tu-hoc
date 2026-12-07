'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { ArrowLeft, Info, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { CODE_JUDGE, QUERY_STALE_TIME } from '@/lib/constants';
import { readCodeDraft } from '@/lib/code-draft';
import { env } from '@/lib/env';
import { codeService } from '@/services';
import { useDebouncedEffect } from '@/hooks/use-debounced-effect';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { PageHeader } from '@/components/common/page-header';
import { CodeEditor } from './code-editor';
import { CODE_LANGUAGE_EXTENSION, CODE_LANGUAGE_LABEL } from '@/services/mock/data/code';
import type { CodeLanguage } from '@/types';

const LANGUAGES: CodeLanguage[] = ['c', 'cpp', 'java', 'python', 'javascript', 'sql'];

/** Mã gốc mẫu cho từng ngôn ngữ — chỉ để người học có chỗ bắt đầu */
const TEMPLATE: Record<CodeLanguage, string> = {
  c: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello AI Learning Hub\\n");\n    return 0;\n}\n',
  cpp: '#include <iostream>\n\nint main() {\n    std::cout << "Hello AI Learning Hub" << std::endl;\n    return 0;\n}\n',
  java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello AI Learning Hub");\n    }\n}\n',
  python: 'def main():\n    print("Hello AI Learning Hub")\n\n\nif __name__ == "__main__":\n    main()\n',
  javascript:
    '// Trả về giá trị trong solve(input) để hệ thống chấm điểm.\nfunction solve(input) {\n  return input.trim();\n}\n\nsolve("Hello AI Learning Hub");\n',
  sql: '-- Cơ sở dữ liệu mẫu chỉ có khi mở một bài SQL cụ thể.\nSELECT 1 AS hello;\n',
};

function isCodeLanguage(value: string | null): value is CodeLanguage {
  return Boolean(value) && (LANGUAGES as readonly string[]).includes(value as string);
}

/**
 * **Sân chơi code** `/code/playground` (mốc 5; nối tiếp "Mở trong trình luyện code"
 * của mốc 2).
 *
 * Đây là vùng soạn mã **tự do, miễn phí**: không chấm điểm, không tốn lượt AI. Để
 * chạy/nộp, người học mở một bài cụ thể trong danh sách gợi ý bên dưới. Bản nháp
 * sân chơi được tự lưu theo tài khoản; mã đến từ bài giảng được đọc qua cầu nối
 * `lib/code-draft.ts`.
 */
export function PlaygroundView() {
  const t = useTranslations('code.playground');
  const router = useRouter();
  const searchParams = useSearchParams();

  const queryLanguage = searchParams.get('lang');
  const [language, setLanguage] = useState<CodeLanguage>(isCodeLanguage(queryLanguage) ? queryLanguage : 'javascript');
  const [code, setCode] = useState('');
  const [sourceTitle, setSourceTitle] = useState<string | null>(null);
  const [sourceDocumentId, setSourceDocumentId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  /* ------------------------------ Nạp bản nháp ------------------------------ */
  useEffect(() => {
    let cancelled = false;

    const bridge = readCodeDraft();
    const inline = searchParams.get('code');

    // DATA-1: GET /code/playground/draft là STUB 501 theo hợp đồng — chỉ nạp
    // bản nháp server ở chế độ mock; chạy thật dùng mã mẫu/cầu nối cục bộ.
    void (env.useMock ? codeService.getPlaygroundDraft().catch(() => null) : Promise.resolve(null)).then((draft) => {
        if (cancelled) return;
        if (inline) {
          setCode(inline);
          setSourceTitle(null);
          setSourceDocumentId(null);
        } else if (bridge && (!queryLanguage || bridge.language === queryLanguage)) {
          setCode(bridge.code);
          setSourceTitle(bridge.sourceDocumentTitle ?? bridge.fileName ?? null);
          setSourceDocumentId(bridge.sourceDocumentId ?? null);
          setLanguage(bridge.language);
        } else if (draft && draft.language === (isCodeLanguage(queryLanguage) ? queryLanguage : draft.language)) {
          setCode(draft.code);
          setLanguage(draft.language);
        } else {
          setCode(TEMPLATE[isCodeLanguage(queryLanguage) ? queryLanguage : 'javascript']);
        }
        setSavedAt(draft?.updatedAt ?? null);
        setLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setCode(TEMPLATE['javascript']);
        setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
    // Chỉ chạy một lần khi vào trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------ Tự lưu nháp ------------------------------ */
  useDebouncedEffect(
    () => {
      if (!loaded) return;
      // DATA-1: PUT /code/playground/draft là STUB 501 — chỉ tự lưu server ở
      // chế độ mock; chạy thật giữ mã trong phiên hiện tại.
      if (!env.useMock) return;
      void codeService.savePlaygroundDraft(language, code).then((draft) => setSavedAt(draft.updatedAt));
    },
    [code, language, loaded],
    CODE_JUDGE.draftAutosaveMs,
    { enabled: loaded },
  );

  const suggestionsQuery = useQuery({
    queryKey: ['code', 'problems', 'playground', language],
    queryFn: () => codeService.listProblems({ language, sortBy: 'recent' }),
    staleTime: QUERY_STALE_TIME.medium,
  });

  const suggestions = useMemo(() => (suggestionsQuery.data ?? []).slice(0, 5), [suggestionsQuery.data]);

  const handleLanguageChange = (next: CodeLanguage) => {
    setLanguage(next);
    if (!code.trim()) setCode(TEMPLATE[next]);
  };

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ms-2" onClick={() => router.push('/code')}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('back')}
      </Button>

      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        eyebrow={t('eyebrow')}
        actions={
          <Badge variant="outline" className="gap-1 font-normal">
            <Info className="size-3" aria-hidden="true" />
            {t('freeBadge')}
          </Badge>
        }
      />

      {sourceTitle ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-info/30 bg-info/5 p-3 text-xs text-muted-foreground">
          <Info className="size-3.5 text-info" aria-hidden="true" />
          <span>{t('fromLecture', { title: sourceTitle })}</span>
          {sourceDocumentId ? (
            <Button
              size="sm"
              variant="link"
              className="h-auto p-0 text-xs"
              onClick={() => router.push(`/documents/${sourceDocumentId}`)}
            >
              {t('openDocument')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="text-sm">{t('editorTitle')}</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={language} onValueChange={(value) => handleLanguageChange(value as CodeLanguage)}>
                <SelectTrigger className="w-36" aria-label={t('language')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {CODE_LANGUAGE_LABEL[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" onClick={() => setResetOpen(true)}>
                <Trash2 className="size-4" aria-hidden="true" />
                {t('reset')}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            <CodeEditor language={language} value={code} onChange={setCode} className="h-[460px]" />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1" aria-live="polite">
                <Save className="size-3" aria-hidden="true" />
                {savedAt ? t('draftSaved', { time: savedAt.slice(11, 16) }) : t('draftIdle')}
              </span>
              <span>{t('fileHint', { extension: CODE_LANGUAGE_EXTENSION[language] })}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('sizeLimit', { chars: CODE_JUDGE.maxCodeChars, lines: CODE_JUDGE.maxCodeLines })}
            </p>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">{t('suggestions.title', { language: CODE_LANGUAGE_LABEL[language] })}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 pt-0">
            <p className="text-xs text-muted-foreground">{t('suggestions.description')}</p>
            {suggestionsQuery.isPending ? (
              <p className="text-xs text-muted-foreground">{t('suggestions.loading')}</p>
            ) : suggestions.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t('suggestions.empty')}</p>
            ) : (
              <ul className="space-y-2">
                {suggestions.map((problem) => (
                  <li key={problem.id}>
                    <button
                      type="button"
                      className="w-full rounded-lg border border-border p-2 text-left transition-colors hover:border-primary/40 hover:bg-muted/40"
                      onClick={() => router.push(`/code/${problem.id}?lang=${language}`)}
                    >
                      <span className="block truncate text-xs font-medium">{problem.title}</span>
                      <span className="block truncate text-[0.7rem] text-muted-foreground">
                        {problem.courseShortName} · {problem.topic}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="space-y-1 border-t border-border pt-3">
              <Label className="text-xs">{t('note.title')}</Label>
              <p className="text-xs text-muted-foreground">{t('note.description')}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title={t('resetConfirm.title')}
        description={t('resetConfirm.description')}
        destructive
        confirmLabel={t('resetConfirm.action')}
        onConfirm={() => {
          setResetOpen(false);
          setCode(TEMPLATE[language]);
          setSavedAt(null);
          toast.success(t('resetDone'));
        }}
      />
    </div>
  );
}
