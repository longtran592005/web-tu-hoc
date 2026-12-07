'use client';

import { AlertTriangle, Info, Lightbulb } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { CodeBlock } from '@/components/common/code-block';
import { MarkdownContent } from '@/components/common/markdown-content';
import type { LectureNoteBlock, LectureNoteCalloutTone } from '@/types';

const CALLOUT_STYLE: Record<LectureNoteCalloutTone, { className: string; icon: typeof Info }> = {
  note: { className: 'border-info/40 bg-info/5', icon: Info },
  warning: { className: 'border-destructive/40 bg-destructive/5', icon: AlertTriangle },
  tip: { className: 'border-success/40 bg-success/5', icon: Lightbulb },
};

export interface LectureNotesReaderProps {
  blocks: LectureNoteBlock[];
  /** Bấm vào mốc thời gian để tua video (chỉ dùng ở chế độ video) */
  onSeek?: (seconds: number) => void;
  sourceDocumentId?: string;
  sourceDocumentTitle?: string;
  className?: string;
}

/**
 * Hiển thị "Nội dung bài giảng" (Bổ sung B) ở dạng chỉ đọc cho sinh viên.
 *
 * Nội dung bài giảng KHÔNG tốn lượt AI: đây là tài liệu do giảng viên soạn và
 * xuất bản, được lưu dưới dạng mảng block JSON có phiên bản.
 */
export function LectureNotesReader({
  blocks,
  onSeek,
  sourceDocumentId,
  sourceDocumentTitle,
  className,
}: LectureNotesReaderProps) {
  const t = useTranslations('lectureNotes.callout');

  return (
    <div className={cn('space-y-4', className)}>
      {blocks.map((block) => {
        if (block.type === 'markdown') {
          return <MarkdownContent key={block.id} content={block.markdown} />;
        }

        if (block.type === 'code') {
          return (
            <div key={block.id} className="space-y-1">
              {block.videoTimestamp !== undefined && block.videoTimestamp !== null ? (
                <button
                  type="button"
                  onClick={() => onSeek?.(block.videoTimestamp!)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('jumpTo', { time: formatStamp(block.videoTimestamp) })}
                </button>
              ) : null}
              <CodeBlock
                code={block.code}
                language={block.language}
                fileName={block.fileName}
                highlightLines={block.highlightLines}
                runnable={block.runnable}
                videoTimestamp={block.videoTimestamp}
                onSeek={onSeek}
                sourceDocumentId={sourceDocumentId}
                sourceDocumentTitle={sourceDocumentTitle}
              />
            </div>
          );
        }

        if (block.type === 'image') {
          return (
            <figure key={block.id} className="space-y-1">
              {/* Ảnh do giảng viên dán link; dùng thẻ img thuần để không cần cấu hình domain */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={block.url}
                alt={block.caption ?? ''}
                width={960}
                height={420}
                className="w-full aspect-[960/420] object-cover rounded-xl border border-border"
                loading="lazy"
              />
              {block.caption ? (
                <figcaption className="text-center text-xs text-muted-foreground">{block.caption}</figcaption>
              ) : null}
            </figure>
          );
        }

        if (block.type === 'table') {
          return (
            <figure key={block.id} className="space-y-1 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    {block.headers.map((header, index) => (
                      <th key={index} className="border border-border bg-muted px-3 py-2 text-left font-medium">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="border border-border px-3 py-2 align-top">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {block.caption ? (
                <figcaption className="text-center text-xs text-muted-foreground">{block.caption}</figcaption>
              ) : null}
            </figure>
          );
        }

        const style = CALLOUT_STYLE[block.tone];
        const Icon = style.icon;
        return (
          <div key={block.id} className={cn('rounded-xl border p-3', style.className)}>
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Icon className="size-4" aria-hidden="true" />
              {block.title ?? t(block.tone)}
            </p>
            <div className="mt-1 text-sm">
              <MarkdownContent content={block.markdown} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Định dạng nhanh mốc thời gian cho nhãn nhỏ */
function formatStamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}
