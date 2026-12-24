import React, { useState } from 'react';
import { t } from '@lingui/macro';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';
import { Button } from '@/shared/ui/button';
import { useAuthStore } from '@/features/auth/store/authStore';

/**
 * For a lost phone or a borrowed computer: ends the sign-in on every device.
 * Always asks first, on a computer too: it reaches further than "Sign out".
 */
export const SignOutEverywhereButton: React.FC = () => {
  const signOutEverywhere = useAuthStore((state) => state.signOutEverywhere);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    setFailed(false);
    const { error } = await signOutEverywhere();
    // On success the page is already leaving for the sign-in screen.
    if (!error) return;
    setBusy(false);
    setFailed(true);
  };

  return (
    <>
      <Button
        type="button"
        variant="link"
        size="sm"
        className="text-muted-foreground"
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        {t`Sign out on all devices`}
      </Button>
      <AlertDialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}>
        <AlertDialogContent className="w-[calc(100%-3rem)] max-w-[380px] rounded-2xl p-5">
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Sign out on all devices?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {t`You will be signed out here, in other browsers and in the phone apps. A device that is in use right now may stay signed in for up to a day.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              {t`Couldn't sign out on all devices. Check your connection and try again.`}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl" disabled={busy}>{t`Cancel`}</AlertDialogCancel>
            {/* Not AlertDialogAction: that one closes the window before the answer. */}
            <Button className="h-11 rounded-xl" disabled={busy} onClick={() => { void handleConfirm(); }}>
              {t`Sign out everywhere`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
