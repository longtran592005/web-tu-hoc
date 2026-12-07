'use client';

import { Loader2 } from 'lucide-react';
import { isValidElement, type ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  destructive?: boolean;
  variant?: 'default' | 'destructive';
  loading?: boolean;
}

/** Hộp thoại xác nhận dùng chung cho các hành động quan trọng. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  onConfirm,
  destructive = false,
  variant,
  loading = false,
}: ConfirmDialogProps) {
  const isDestructive = destructive || variant === 'destructive';
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {
            // `asChild` chỉ dùng được khi mô tả là một phần tử React; nếu là chuỗi
            // (trường hợp phổ biến) thì render trực tiếp để tránh lỗi Radix Slot.
            description ? (
              isValidElement(description) ? (
                <AlertDialogDescription asChild>{description}</AlertDialogDescription>
              ) : (
                <AlertDialogDescription>{description}</AlertDialogDescription>
              )
            ) : null
          }
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={loading}
            className={cn(isDestructive && 'bg-destructive text-destructive-foreground hover:bg-destructive/90')}
            onClick={(event) => {
              event.preventDefault();
              void onConfirm();
            }}
          >
            {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
