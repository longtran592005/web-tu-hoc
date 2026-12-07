'use client';

import { useState } from 'react';
import { MessagesSquare, MoreHorizontal, Pencil, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ListSkeleton } from '@/components/common/skeletons';
import { EmptyState } from '@/components/common/empty-state';
import type { AiConversation, ID } from '@/types';

export interface ConversationListProps {
  conversations: AiConversation[];
  activeId?: ID;
  isLoading?: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  onSelect: (conversationId: ID) => void;
  onCreate: () => void;
  onRename: (conversationId: ID, title: string) => void;
  onDelete: (conversationId: ID) => void;
  onTogglePin: (conversationId: ID) => void;
  className?: string;
}

/**
 * Danh sách hội thoại (mốc 3, mục 1): tạo mới, đổi tên, xoá (kèm xác nhận), ghim
 * và tìm kiếm. Ghim luôn nằm trên đầu.
 */
export function ConversationList({
  conversations,
  activeId,
  isLoading,
  search,
  onSearchChange,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onTogglePin,
  className,
}: ConversationListProps) {
  const t = useTranslations('advisor.history');
  const [renaming, setRenaming] = useState<AiConversation | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleting, setDeleting] = useState<AiConversation | null>(null);

  return (
    <div className={cn('flex h-full min-h-0 flex-col gap-3', className)}>
      <Button size="sm" className="w-full justify-start gap-2" onClick={onCreate}>
        <Plus className="size-4" aria-hidden="true" />
        {t('new')}
      </Button>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={t('searchPlaceholder')}
          className="h-8 pl-8 text-xs"
          aria-label={t('searchLabel')}
        />
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
        {isLoading ? (
          <ListSkeleton rows={4} />
        ) : conversations.length === 0 ? (
          <EmptyState
            icon={<MessagesSquare className="size-5" aria-hidden="true" />}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
            className="py-6"
          />
        ) : (
          conversations.map((conversation) => (
            <div
              key={conversation.id}
              className={cn(
                'group flex items-start gap-1 rounded-lg px-2 py-1.5 transition-colors',
                activeId === conversation.id ? 'bg-primary/10' : 'hover:bg-accent',
              )}
            >
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                aria-current={activeId === conversation.id ? 'true' : undefined}
                onClick={() => onSelect(conversation.id)}
              >
                <span className="flex items-center gap-1.5">
                  {conversation.pinned ? <Pin className="size-3 shrink-0 text-primary" aria-hidden="true" /> : null}
                  <span className="truncate text-xs font-medium">{conversation.title}</span>
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[0.68rem] text-muted-foreground">
                  {conversation.lastMessagePreview || t('noMessages')}
                </span>
                <span className="mt-0.5 flex items-center gap-2 text-[0.62rem] text-muted-foreground">
                  <span>{t('messages', { count: conversation.messageCount })}</span>
                  {conversation.quotaUsed > 0 ? <span>· {t('credits', { count: conversation.quotaUsed })}</span> : null}
                </span>
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-6 shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    aria-label={t('actions')}
                  >
                    <MoreHorizontal className="size-3.5" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem
                    className="text-xs"
                    onClick={() => {
                      setRenaming(conversation);
                      setRenameValue(conversation.title);
                    }}
                  >
                    <Pencil className="mr-2 size-3.5" aria-hidden="true" />
                    {t('rename')}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-xs" onClick={() => onTogglePin(conversation.id)}>
                    {conversation.pinned ? (
                      <PinOff className="mr-2 size-3.5" aria-hidden="true" />
                    ) : (
                      <Pin className="mr-2 size-3.5" aria-hidden="true" />
                    )}
                    {conversation.pinned ? t('unpin') : t('pin')}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-xs text-destructive" onClick={() => setDeleting(conversation)}>
                    <Trash2 className="mr-2 size-3.5" aria-hidden="true" />
                    {t('delete')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))
        )}
      </div>

      <Dialog open={Boolean(renaming)} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">{t('renameTitle')}</DialogTitle>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            aria-label={t('renameTitle')}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && renameValue.trim() && renaming) {
                onRename(renaming.id, renameValue.trim());
                setRenaming(null);
              }
            }}
          />
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRenaming(null)}>
              {t('cancel')}
            </Button>
            <Button
              size="sm"
              disabled={!renameValue.trim()}
              onClick={() => {
                if (renaming) onRename(renaming.id, renameValue.trim());
                setRenaming(null);
              }}
            >
              {t('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('deleteTitle')}
        description={t('deleteDescription')}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        destructive
        onConfirm={() => {
          if (deleting) onDelete(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}
