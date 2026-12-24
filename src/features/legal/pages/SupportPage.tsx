import { Link } from 'react-router-dom';
import { t, Trans } from '@lingui/macro';
import { userGuideUrl } from '@/shared/lib/docsLinks';
import { useLocaleStore } from '@/shared/store/localeStore';

const CONTACT = 'inbox@nikog.net';

/** The App Store listing of the iPhone app links here: Apple requires a page with a way to reach us. */
const SupportPage = () => {
  const locale = useLocaleStore((state) => state.locale);

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200">
        <div className="mx-auto max-w-3xl px-4 py-4 sm:px-6">
          <Link to="/" className="text-sm font-semibold text-slate-900 hover:text-primary">
            ← Motio
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <article className="prose prose-sm max-w-none text-slate-700">
          <h1 className="text-xl font-semibold text-slate-900">{t`Motio Support`}</h1>
          <p>
            <Trans>
              Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. Tell us whether the problem is on the
              website, in the iPhone app or in the Android app, and the app version: on iPhone it is at the
              bottom of App settings, on Android at the bottom of the menu.
            </Trans>
          </p>
          <ul>
            <li>
              <a href={userGuideUrl(locale)} target="_blank" rel="noopener">{t`User guide`}</a>
            </li>
            <li>
              <Trans>
                Report content: “Report” in the menu of a task or note, or on a member’s page, in the
                iPhone app, or an email to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
              </Trans>
            </li>
            <li>
              <Trans>
                Delete your account: Account settings → Delete account in the phone apps, or Account
                settings → Danger zone on the website.
              </Trans>
            </li>
            <li><Link to="/privacy">{t`Privacy Policy`}</Link></li>
            <li><Link to="/terms">{t`Terms of Service`}</Link></li>
          </ul>
        </article>
      </main>
    </div>
  );
};

export default SupportPage;
