'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FileWarning, Loader2 } from 'lucide-react';
import { Document as PdfDocument, Page as PdfPage, pdfjs } from 'react-pdf';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// Worker được phục vụ tĩnh từ /public/pdfjs (xem scripts/copy-pdf-assets.mjs)
pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';

/**
 * Tuỳ chọn cho pdf.js: font chuẩn + bảng mã rời, phục vụ từ /public/pdfjs nên
 * trình đọc chạy được cả khi không có mạng.
 *
 * Phải giữ nguyên tham chiếu giữa các lần render, nếu không react-pdf sẽ tải lại
 * tài liệu mỗi lần cha render (kèm cảnh báo "options prop changed").
 */
const PDF_DOCUMENT_OPTIONS = {
  standardFontDataUrl: '/pdfjs/standard_fonts/',
  cMapUrl: '/pdfjs/cmaps/',
  cMapPacked: true,
};

export interface PdfCanvasProps {
  /** Đường dẫn tệp PDF (mock: /sample/tai-lieu-mau.pdf) */
  fileUrl: string;
  /** Trang đang xem (1-based) */
  page: number;
  /** Mức thu phóng, 1 = vừa khung */
  zoom: number;
  /** Chế độ đọc gọn (ẩn thanh bên) để trang rộng hơn */
  wide?: boolean;
  /** Bôi đen văn bản trong trang để tạo ghi chú neo theo đoạn */
  onTextSelected?: (selection: { text: string; pageNumber: number }) => void;
  onDocumentLoad?: (info: { numPages: number }) => void;
  onPageRender?: (pageNumber: number) => void;
  /** Đoạn văn bản cần làm nổi bật (từ tìm kiếm trong tài liệu) */
  highlightText?: string;
  className?: string;
}

/**
 * Khung vẽ PDF dùng react-pdf (pdf.js).
 *
 * Được nạp động (`next/dynamic`, ssr:false) ở `document-viewer.tsx` để không kéo
 * pdf.js vào bundle ban đầu (mục 9 — lazy load PDF).
 */
export function PdfCanvas({
  fileUrl,
  page,
  zoom,
  wide = false,
  onTextSelected,
  onDocumentLoad,
  onPageRender,
  highlightText,
  className,
}: PdfCanvasProps) {
  const t = useTranslations('documents.viewer');
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(720);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setContainerWidth(Math.max(320, Math.min(width - 32, wide ? 1100 : 860)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [wide]);

  /** Bắt sự kiện bôi đen văn bản để tạo ghi chú có neo */
  const handleMouseUp = useCallback(() => {
    if (!onTextSelected) return;
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? '';
    if (!selection || text.length < 3) return;
    const anchorNode = selection.anchorNode;
    if (!anchorNode || !containerRef.current?.contains(anchorNode)) return;
    onTextSelected({ text: text.slice(0, 300), pageNumber: page });
    selection.removeAllRanges();
  }, [onTextSelected, page]);

  if (failed) {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-10 text-center', className)}>
        <FileWarning className="size-8 text-muted-foreground" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-medium">{t('pdfFailedTitle')}</p>
          <p className="text-xs text-muted-foreground">{t('pdfFailedDescription')}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setFailed(false)}>
          {t('pdfRetry')}
        </Button>
      </div>
    );
  }

  return (
    <div ref={containerRef} onMouseUp={handleMouseUp} className={cn('flex flex-col items-center gap-4', className)}>
      <PdfDocument
        file={fileUrl}
        options={PDF_DOCUMENT_OPTIONS}
        onLoadSuccess={({ numPages }) => onDocumentLoad?.({ numPages })}
        onLoadError={() => setFailed(true)}
        loading={
          <div className="w-full max-w-3xl space-y-3">
            <Skeleton className="h-[520px] w-full rounded-xl" />
            <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              {t('pdfLoading')}
            </p>
          </div>
        }
        error={
          <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-center text-sm text-destructive">
            {t('pdfFailedTitle')}
          </div>
        }
      >
        <PdfPage
          pageNumber={page}
          width={Math.round(containerWidth * zoom)}
          renderAnnotationLayer={false}
          renderTextLayer
          onRenderSuccess={() => onPageRender?.(page)}
          loading={<Skeleton className="h-[520px] w-full max-w-3xl rounded-xl" />}
        />
      </PdfDocument>

      {highlightText ? (
        <p className="rounded-full border border-warning/50 bg-warning/15 px-3 py-1 text-xs text-warning-foreground" role="status">
          {t('searchHighlight', { text: highlightText })}
        </p>
      ) : null}
    </div>
  );
}

export default PdfCanvas;
