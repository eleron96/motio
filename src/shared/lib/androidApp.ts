// The Android app is installed from Motio itself, not from Google Play: the signed
// APK lies in the private storage bucket `app-releases` (migration 0198), which any
// signed-in person can read. VITE_ANDROID_APP=true says this server has that file;
// without it nothing on the site mentions the app.
//
// A lasting setting, not a feature flag: a server without the APK keeps it off.

import { classifyUsageDevice } from '@/shared/domain/usageDevice';

/** The download page. Under /app, so it asks to sign in first. */
export const ANDROID_APP_PATH = '/app/android';

export const offersAndroidApp = (value: unknown = import.meta.env.VITE_ANDROID_APP): boolean => (
  typeof value === 'string' && value.trim().toLowerCase() === 'true'
);

const readDevice = (userAgent: string, maxTouchPoints: number) => (
  classifyUsageDevice({ userAgent, maxTouchPoints, coarsePointer: false, shortSide: 0 })
);

export const isAndroidDevice = (userAgent: string = navigator.userAgent): boolean => (
  readDevice(userAgent, 0).os === 'android'
);

/**
 * Inside Motio the app is offered on a computer only. On a phone or a tablet,
 * Android or iOS, the workspace says nothing about it (owner's decision, 2026-12-24).
 */
export const isComputer = (
  userAgent: string = navigator.userAgent,
  maxTouchPoints: number = navigator.maxTouchPoints ?? 0,
): boolean => readDevice(userAgent, maxTouchPoints).device === 'desktop';
