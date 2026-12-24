import React, { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { t } from '@lingui/macro';

import { Button } from '@/shared/ui/button';
import { formatTimeAgo } from '@/shared/lib/dateFnsLocale';
import { useLocaleStore } from '@/shared/store/localeStore';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';
import { toast } from '@/shared/ui/sonner';
import { ImageLightbox } from '@/shared/ui/image-lightbox';
import { LightboxImage, getClickedLightboxImage } from '@/shared/lib/lightboxImage';
import { linkifyHtml } from '@/shared/lib/linkifyHtml';
import { PersonAvatar } from '@/shared/components/PersonAvatar';
import type { TaskComment } from '@/features/planner/types/planner';
import { sanitizeCommentHtml, deleteTaskComment, updateTaskComment } from '@/infrastructure/tasks/taskCommentsRepository';
import { type TaskCommentMentionCandidate } from '@/shared/domain/taskCommentMentionCandidates';
import { cn } from '@/shared/lib/classNames';
import { CommentEditor } from './CommentEditor';

export interface TaskCommentItemProps {
  comment: TaskComment;
  currentUserId: string | null;
  isAdmin: boolean;
  workspaceId: string;
  mentionCandidates: TaskCommentMentionCandidate[];
  mentionsLoading: boolean;
  onUpdated: (updated: TaskComment) => void;
  onDeleted: (id: string) => void;
  /** Sent, not saved yet: shown dimmed, without edit or delete. */
  pending?: boolean;
}

export const TaskCommentItem: React.FC<TaskCommentItemProps> = ({
  comment,
  currentUserId,
  isAdmin,
  workspaceId,
  mentionCandidates,
  mentionsLoading,
  onUpdated,
  onDeleted,
  pending = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);

  const canEdit = !pending && comment.authorId === currentUserId;
  const canDelete = !pending && (comment.authorId === currentUserId || isAdmin);

  const locale = useLocaleStore((state) => state.locale);
  const timeAgo = formatTimeAgo(comment.createdAt, locale);

  const handleDelete = async () => {
    setDeleteLoading(true);
    const result = await deleteTaskComment(workspaceId, comment.id);
    setDeleteLoading(false);
    if (result.error) {
      toast(t`Failed to delete comment`, { description: result.error });
    } else {
      onDeleted(comment.id);
    }
    setDeleteOpen(false);
  };

  const handleSaveEdit = async (html: string) => {
    const result = await updateTaskComment(workspaceId, comment.id, html);
    if ('error' in result) {
      toast(t`Failed to update comment`, { description: result.error });
      // The editor keeps the text only when the save throws.
      throw new Error(result.error);
    }
    onUpdated(result.data);
    setEditing(false);
  };

  return (
    <div className={cn('group relative flex gap-2.5 py-2.5', pending && 'opacity-60')}>
      {/* Avatar */}
      <PersonAvatar
        userId={comment.authorId}
        name={comment.authorDisplayName}
        avatarUrl={comment.authorAvatarUrl}
        colorSeed={comment.authorId}
        size="sm"
        className="mt-0.5 h-7 w-7 shrink-0 text-[10px]"
      />

      <div className="min-w-0 flex-1">
        {/* Header */}
        <div className="mb-0.5 flex flex-wrap items-baseline gap-1.5">
          <span
            className={
              comment.authorStatus === 'PURGED'
                ? 'text-sm font-medium leading-none italic text-muted-foreground'
                : 'text-sm font-medium leading-none'
            }
          >
            {comment.authorDisplayName}
          </span>
          <span className="text-[10px] text-muted-foreground">{timeAgo}</span>
          {comment.isEdited && (
            <span className="text-[9px] text-muted-foreground/60">{t`(edited)`}</span>
          )}
        </div>

        {/* Body or editor */}
        {editing ? (
          <CommentEditor
            workspaceId={workspaceId}
            initialValue={comment.content}
            mentionCandidates={mentionCandidates}
            mentionsLoading={mentionsLoading}
            onSave={handleSaveEdit}
            onCancel={() => setEditing(false)}
            saveLabel={t`Update`}
          />
        ) : (
          <div
            className="comment-body rich-text-editor border-0 ring-0 p-0 min-h-0 text-sm [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_a]:[overflow-wrap:anywhere] [&_img]:cursor-zoom-in"
            dangerouslySetInnerHTML={{ __html: linkifyHtml(sanitizeCommentHtml(comment.content)) }}
            onClick={(event) => {
              const image = getClickedLightboxImage(event);
              if (image) setLightboxImage(image);
            }}
          />
        )}
      </div>

      {/* Actions menu – shown on hover */}
      {(canEdit || canDelete) && !editing && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-0 top-2 h-6 w-6 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
              aria-label={t`Comment actions`}
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-32">
            {canEdit && (
              <DropdownMenuItem onClick={() => setEditing(true)}>
                {t`Edit`}
              </DropdownMenuItem>
            )}
            {canDelete && (
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setDeleteOpen(true)}
              >
                {t`Delete`}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {/* Delete confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Delete comment?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {t`This comment will be permanently removed and cannot be recovered.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteLoading}>
              {t`Cancel`}
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void handleDelete()}
              disabled={deleteLoading}
            >
              {t`Delete`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
};
