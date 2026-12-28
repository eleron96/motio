import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  auth: { user: null as { id: string } | null },
  locale: { locale: 'en' },
}));

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, idx) => acc + str + (values[idx] ?? ''), ''),
  Trans: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/features/auth/store/authStore', () => ({
  useAuthStore: (selector: (state: typeof mocks.auth) => unknown) => selector(mocks.auth),
}));
vi.mock('@/shared/store/localeStore', () => ({
  useLocaleStore: (selector: (state: typeof mocks.locale) => unknown) => selector(mocks.locale),
}));

import { LandingFooter } from '@/features/marketing/components/landing/LandingFooter';
import { LandingHeroApps } from '@/features/marketing/components/landing/LandingHeroApps';
import { LandingIosApp } from '@/features/marketing/components/landing/LandingSections';

const STORE_PAGE = 'https://apps.apple.com/app/motio-planner/id6849099012';

const renderOffer = (env: { ios: string; android: string }) => {
  vi.stubEnv('VITE_IOS_APP', env.ios);
  vi.stubEnv('VITE_ANDROID_APP', env.android);
  return render(<MemoryRouter><LandingHeroApps /><LandingIosApp /><LandingFooter /></MemoryRouter>);
};

const badge = () => screen.queryByRole('link', { name: 'Download on the App Store' });

afterEach(() => {
  vi.unstubAllEnvs();
  mocks.locale.locale = 'en';
});

describe('the iPhone app on the start page', () => {
  it('is not mentioned on a server that does not offer it', () => {
    renderOffer({ ios: 'false', android: 'true' });
    expect(badge()).toBeNull();
    expect(screen.queryByText('Motio for iPhone')).toBeNull();
    expect(screen.queryByText(/trademarks of Apple/)).toBeNull();
    expect(screen.getByRole('link', { name: 'New: Motio for Android' })).toBeInTheDocument();
  });

  it('links the badge and the button to the App Store page', () => {
    renderOffer({ ios: 'true', android: 'false' });
    expect(badge()).toHaveAttribute('href', STORE_PAGE);
    expect(screen.getByRole('link', { name: 'Open the App Store →' })).toHaveAttribute('href', STORE_PAGE);
    expect(screen.queryByRole('link', { name: 'New: Motio for Android' })).toBeNull();
  });

  it("follows Apple's rules: one badge, ahead of Android, with the trademark line", () => {
    renderOffer({ ios: 'true', android: 'true' });
    expect(screen.getAllByAltText('Download on the App Store')).toHaveLength(1);
    const android = screen.getByRole('link', { name: 'New: Motio for Android' });
    expect(badge()!.compareDocumentPosition(android) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(/trademarks of Apple Inc\./)).toBeInTheDocument();
  });

  it.each(['en', 'ru', 'de'])('shows the badge in the language of the page: %s', (locale) => {
    mocks.locale.locale = locale;
    renderOffer({ ios: 'true', android: 'true' });
    expect(screen.getByAltText('Download on the App Store').getAttribute('src')).toContain(`badge-${locale}`);
  });
});
