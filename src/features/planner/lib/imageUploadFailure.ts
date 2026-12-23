import { t } from '@lingui/macro';
import { TaskImageError, type TaskImageErrorReason } from '@/shared/domain/taskImagePreparation';
import { toast } from '@/shared/ui/sonner';

const describeReason = (reason: TaskImageErrorReason) => {
  switch (reason) {
    case 'too-large':
      return t`Maximum image size is 5 MB.`;
    case 'heic':
      return t`This browser can't open HEIC photos. Save the photo as JPEG and add it again.`;
    case 'unreadable':
      return t`Couldn't open this image. The file may be damaged.`;
  }
};

/** Why a picture did not go up, the same for a description, a comment and a subtask. */
export const showImageUploadFailure = (error: unknown) => {
  const message = error instanceof TaskImageError
    ? describeReason(error.reason)
    : error instanceof Error ? error.message : '';
  toast(t`Failed to upload image`, message ? { description: message } : undefined);
};
