import React, { useState } from 'react';
import { t } from '@lingui/macro';
import { useAuthStore } from '@/features/auth/store/authStore';
import { usePlannerStore } from '@/features/planner/store/plannerStore';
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

interface RemoveExamplesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Runs once the examples are gone from the server. */
  onRemoved?: () => void;
}

/**
 * The one question behind every "Remove examples" button (the banner above the
 * screens and Settings → Display). The removal has no undo and also takes what
 * people added to the example projects themselves, so it names all of that
 * first. A failed removal is reported and leaves the question open for a retry.
 */
export const RemoveExamplesDialog: React.FC<RemoveExamplesDialogProps> = ({ open, onOpenChange, onRemoved }) => {
  const workspaceId = useAuthStore((state) => state.currentWorkspaceId);
  const clearSampleData = usePlannerStore((state) => state.clearSampleData);
  const [removing, setRemoving] = useState(false);

  const handleRemove = async () => {
    if (!workspaceId || removing) return;
    setRemoving(true);
    const result = await clearSampleData(workspaceId);
    setRemoving(false);
    if (result.error) {
      toast.error(t`Couldn't remove the examples. Try again.`);
      return;
    }
    onOpenChange(false);
    onRemoved?.();
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!removing) onOpenChange(next); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t`Delete the examples?`}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>
                {t`All projects, milestones, people and tasks from the template will be deleted, even if you changed them. Example projects take with them the milestones, notes and team lists you added, and example people their time off.`}
              </p>
              <p>
                {t`Your own tasks will stay, but without a project or assignee from the examples. This cannot be undone.`}
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={removing}>{t`Cancel`}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault();
              void handleRemove();
            }}
            disabled={removing}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {removing ? t`Removing…` : t`Delete`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
