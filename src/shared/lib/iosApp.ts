// The iPhone app is in the App Store, so the site only links to its page there.
// VITE_IOS_APP=true shows the link; without it nothing on the site mentions the app.
//
// A lasting setting, not a feature flag: another company's server decides for itself
// whether its start page offers the app.

export const IOS_APP_STORE_URL = 'https://apps.apple.com/app/motio-planner/id6849099012';

export const offersIosApp = (value: unknown = import.meta.env.VITE_IOS_APP): boolean => (
  typeof value === 'string' && value.trim().toLowerCase() === 'true'
);
