import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({
  auth: { user: null as { id: string } | null },
  locale: { locale: 'en' },
  fetchAndroidRelease: vi.fn(),
  createAndroidDownloadUrl: vi.fn(),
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
vi.mock('@/infrastructure/mobile-app/androidAppRepository', () => ({
  fetchAndroidRelease: mocks.fetchAndroidRelease,
  createAndroidDownloadUrl: mocks.createAndroidDownloadUrl,
}));

import { LandingAndroidApp } from '@/features/marketing/components/landing/LandingSections';
import AndroidAppPage from '@/features/mobile-app/pages/AndroidAppPage';
import { isComputer } from '@/shared/lib/androidApp';

const renderPage = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
    <MemoryRouter><AndroidAppPage /></MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => {
  mocks.auth.user = null;
  mocks.fetchAndroidRelease.mockReset().mockResolvedValue({ versionName: '0.4.4', fileName: 'Motio-0.4.4-35.apk' });
  mocks.createAndroidDownloadUrl.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the Android app on the start page', () => {
  it('is not mentioned on a server without the app', () => {
    vi.stubEnv('VITE_ANDROID_APP', 'false');
    const { container } = render(<MemoryRouter><LandingAndroidApp /></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
  });

  it('sends a guest to sign-up and brings them back to the download', () => {
    vi.stubEnv('VITE_ANDROID_APP', 'true');
    render(<MemoryRouter><LandingAndroidApp /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Get the app →' }))
      .toHaveAttribute('href', '/auth?intent=register&redirect=%2Fapp%2Fandroid');
  });

  it('lets a person with an account sign in instead of signing up', () => {
    vi.stubEnv('VITE_ANDROID_APP', 'true');
    render(<MemoryRouter><LandingAndroidApp /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'sign in' })).toHaveAttribute('href', '/auth?redirect=%2Fapp%2Fandroid');
  });

  it('takes a signed-in person straight to the download', () => {
    vi.stubEnv('VITE_ANDROID_APP', 'true');
    mocks.auth.user = { id: 'user-1' };
    render(<MemoryRouter><LandingAndroidApp /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Get the app →' })).toHaveAttribute('href', '/app/android');
    expect(screen.queryByRole('link', { name: 'sign in' })).toBeNull();
  });
});

describe('the download page', () => {
  it('names the current version and asks for its file', async () => {
    mocks.createAndroidDownloadUrl.mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderPage();
    expect(await screen.findByText(/Version 0\.4\.4\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Download the app' }));
    expect(mocks.createAndroidDownloadUrl).toHaveBeenCalledWith({ versionName: '0.4.4', fileName: 'Motio-0.4.4-35.apk' });
    // The failed start is said out loud, and the button works again.
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the download');
    expect(screen.getByRole('button', { name: 'Download the app' })).toBeEnabled();
  });

  it('says so when the app cannot be read, without steps nobody can follow', async () => {
    mocks.fetchAndroidRelease.mockRejectedValue(new Error('not found'));
    renderPage();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('cannot be downloaded right now'));
    expect(screen.queryByRole('button', { name: 'Download the app' })).toBeNull();
    expect(screen.queryByText('How to install')).toBeNull();

    mocks.fetchAndroidRelease.mockResolvedValue({ versionName: '0.4.4', fileName: 'Motio-0.4.4-35.apk' });
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'Download the app' })).toBeInTheDocument();
  });
});

describe('where Motio itself offers the app', () => {
  const agents = {
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36',
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36',
    androidPhone: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36',
    androidTablet: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36',
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
  };

  it('is on a computer only: never on a phone or a tablet', () => {
    expect(isComputer(agents.mac, 0)).toBe(true);
    expect(isComputer(agents.windows, 10)).toBe(true);
    expect(isComputer(agents.androidPhone, 5)).toBe(false);
    expect(isComputer(agents.androidTablet, 5)).toBe(false);
    expect(isComputer(agents.iphone, 5)).toBe(false);
    // An iPad calls itself a Mac; the touch screen gives it away.
    expect(isComputer(agents.mac, 5)).toBe(false);
  });
});
