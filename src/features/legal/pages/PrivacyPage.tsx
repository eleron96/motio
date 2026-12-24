import { Link } from 'react-router-dom';
import { useLocaleStore } from '@/shared/store/localeStore';

const CONTACT = 'inbox@nikog.net';
const SITE = 'motio.nikog.net';
const UPDATED_EN = 'December 24, 2026';
const UPDATED_RU = '24 декабря 2026 г.';

function PrivacyContentEn() {
  return (
    <article className="prose prose-sm max-w-none text-slate-700">
      <h1 className="text-xl font-semibold text-slate-900">Privacy Policy</h1>
      <p className="text-xs text-slate-400">Last updated: {UPDATED_EN}</p>

      <h2>1. Introduction</h2>
      <p>
        This Privacy Policy describes how Motio ({SITE}) collects, uses, and protects
        personal data in accordance with the General Data Protection Regulation (GDPR).
        It covers the website and the Motio apps for iPhone and Android.
      </p>
      <p>
        Data Controller: Motio ({SITE}). Contact:{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <h2>2. Data We Collect</h2>
      <ul>
        <li>Email address</li>
        <li>Display name</li>
        <li>Profile photo (avatar) — optional, uploaded by the user</li>
        <li>Activity data within your workspace (tasks, comments, assignments)</li>
        <li>
          Pictures you add to tasks, subtasks and comments. The phone apps use the camera
          only when you choose to take a picture
        </li>
        <li>Interface preferences (language, time zone, settings)</li>
        <li>Browser push subscription — only if you turn on notifications</li>
        <li>
          iPhone app: a notification address (Apple push token) and an installation
          number — only if you turn on notifications
        </li>
        <li>
          Website usage statistics: once a day, the type of device (phone, tablet or computer),
          its operating system, whether Motio is installed as an app, and which planner
          view you use (see section 7)
        </li>
        <li>
          Website technical data: anonymous visit statistics and error reports (see
          sections 5 and 7)
        </li>
      </ul>

      <h2>3. Purpose and Legal Basis</h2>
      <p>
        We process your data solely to provide the Service: user authentication,
        workspace collaboration, task management, and in-app notifications.
      </p>
      <p>
        Legal basis: performance of a contract (providing the Service you were invited
        to use) and legitimate interest in operating a functional collaboration tool.
      </p>
      <p>
        Essential emails about your account and the Service — such as security notices,
        planned maintenance affecting availability, and material changes to these terms —
        are sent to your account email as part of providing the Service and cannot be
        opted out of while your account is active. Product news and tips are separate:
        they are sent only if you enable them in your account settings, and every such
        email includes a one-click unsubscribe.
      </p>

      <h2>4. Data Storage and Retention</h2>
      <p>
        All personal data is stored on servers located in Moscow, Russian Federation
        (TimeWeb hosting). Data is retained for the duration of your use of the Service.
      </p>
      <p>
        You can delete your account in the phone apps (Account settings → Delete account)
        or on the website (Account settings → Danger zone). For 30 days you can restore it
        by signing in again. After that your email, profile photo, sign-in details and the
        files you uploaded are removed for good. Tasks and comments in shared workspaces
        stay with the team, and your name stays next to them so that the team can see who
        did what. To have your name removed as well, write to us (see section 6).
      </p>
      <p>
        The phone apps keep a copy of the plan on the phone so that it opens offline.
      </p>

      <h2>5. Service Providers and Third Parties</h2>
      <p>
        We do not sell or trade your personal data. Workspace data is visible only to
        members of the workspaces you belong to.
      </p>
      <p>
        To run the Service we rely on a few providers, and each receives only what its
        job needs:
      </p>
      <ul>
        <li>Hosting — TimeWeb, servers in Moscow, Russian Federation.</li>
        <li>
          Email delivery — our email (SMTP) provider receives your email address and the
          message when we send sign-up confirmations, invitations and notifications.
        </li>
        <li>
          Browser notifications — if you turn them on, your browser's push service
          (Google, Apple or Mozilla, depending on the browser) delivers them. The message
          content is encrypted, and the push service cannot read it.
        </li>
        <li>
          iPhone notifications — if you turn them on, Apple delivers them. Apple receives
          the device token and the text of the notification.
        </li>
        <li>
          Android notifications — the app asks our server for them itself, so no other
          company takes part.
        </li>
      </ul>
      <p>
        Face ID, Touch ID and the Android screen lock are checked by the phone itself. Motio
        never receives face or fingerprint data.
      </p>
      <p>
        Visit statistics and error reports are collected by tools that run on our own
        server; they are not shared with anyone.
      </p>

      <h2>6. Your Rights (GDPR)</h2>
      <p>You have the right to:</p>
      <ul>
        <li>Access your personal data</li>
        <li>Rectify inaccurate or incomplete data</li>
        <li>Request erasure of your data ("right to be forgotten")</li>
        <li>Restrict or object to processing</li>
        <li>Data portability</li>
        <li>Withdraw consent at any time</li>
      </ul>
      <p>
        To exercise your rights, contact us at{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. We will respond within 30 days.
      </p>

      <h2>7. Cookies, Statistics and Error Reports</h2>
      <p>
        We use only essential session cookies required for authentication.
        No tracking, analytics, or advertising cookies are used.
      </p>
      <p>
        Our visit statistics are cookieless: they count pages, referring sites, campaign
        tags, browser, device type and country, without identifying you. Error reports
        contain technical details of what failed — the page, the browser and the error —
        not your name or email.
      </p>
      <p>
        To decide what to improve, the website records once a day which kind of device you
        use Motio on (phone, tablet or computer), its operating system, whether Motio is
        installed as an app, and which planner view you work in (day, week, calendar or
        board). It is linked to your account, has no IP address or browser details,
        stays on our server, is never shared, and is deleted together with your account.
      </p>
      <p>
        All of these statistics and error reports come from the website, including when it is
        installed as an app. The Motio apps for iPhone and Android collect no usage
        statistics and send no error reports.
      </p>

      <h2>8. Security</h2>
      <p>
        We implement appropriate technical and organisational measures to protect your
        data, including HTTPS encryption, role-based access controls, and regular
        encrypted backups.
      </p>

      <h2>9. Changes to This Policy</h2>
      <p>
        We may update this Policy from time to time. The current version is always
        available at{' '}
        <a href={`https://${SITE}/privacy`} target="_blank" rel="noreferrer">
          {SITE}/privacy
        </a>
        . Continued use of the Service after an update constitutes acceptance.
      </p>

      <h2>10. Contact</h2>
      <p>
        For any privacy-related questions:{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </article>
  );
}

function PrivacyContentRu() {
  return (
    <article className="prose prose-sm max-w-none text-slate-700">
      <h1 className="text-xl font-semibold text-slate-900">Политика конфиденциальности</h1>
      <p className="text-xs text-slate-400">Последнее обновление: {UPDATED_RU}</p>

      <h2>1. Введение</h2>
      <p>
        Настоящая Политика конфиденциальности описывает, как Motio ({SITE}) собирает,
        использует и защищает персональные данные в соответствии с Общим регламентом
        о защите данных (GDPR). Она распространяется на сайт и на приложения Motio для
        iPhone и Android.
      </p>
      <p>
        Оператор данных: Motio ({SITE}). Контакт:{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <h2>2. Какие данные мы собираем</h2>
      <ul>
        <li>Адрес электронной почты</li>
        <li>Имя пользователя (отображаемое имя)</li>
        <li>Фотография профиля (аватар) — по желанию пользователя</li>
        <li>Данные активности в рабочем пространстве (задачи, комментарии, назначения)</li>
        <li>
          Фотографии, которые вы добавляете в задачи, подзадачи и комментарии. Приложения
          для телефона обращаются к камере, только когда вы сами решили сделать снимок
        </li>
        <li>Настройки интерфейса (язык, часовой пояс, предпочтения)</li>
        <li>Подписка на уведомления браузера — только если вы их включили</li>
        <li>
          Приложение для iPhone: адрес для уведомлений (токен Apple) и номер установки —
          только если вы включили уведомления
        </li>
        <li>
          Статистика использования сайта: раз в день — тип устройства (телефон, планшет или
          компьютер), его операционная система, установлен ли Motio как приложение и
          какой вид планировщика вы используете (см. раздел 7)
        </li>
        <li>
          Технические данные сайта: анонимная статистика посещений и отчёты об ошибках
          (см. разделы 5 и 7)
        </li>
      </ul>

      <h2>3. Цели обработки и правовое основание</h2>
      <p>
        Мы обрабатываем данные исключительно для обеспечения работы Сервиса:
        аутентификации пользователей, совместной работы в рабочем пространстве,
        управления задачами и внутренних уведомлений.
      </p>
      <p>
        Правовое основание: исполнение договора (предоставление Сервиса, в который
        вы были приглашены) и законный интерес в поддержании работоспособного
        инструмента для совместной работы.
      </p>
      <p>
        Важные письма о вашем аккаунте и Сервисе — например, уведомления
        безопасности, о плановых работах, влияющих на доступность, и о существенных
        изменениях этих условий — отправляются на адрес вашего аккаунта в рамках
        предоставления Сервиса, и от них нельзя отказаться, пока аккаунт активен.
        Новости и советы о продукте — отдельная категория: они приходят только если
        вы включили их в настройках аккаунта, и в каждом таком письме есть отписка
        в один клик.
      </p>

      <h2>4. Хранение данных</h2>
      <p>
        Все персональные данные хранятся на серверах в Москве, Россия
        (хостинг TimeWeb). Данные хранятся в течение всего срока использования Сервиса.
      </p>
      <p>
        Удалить аккаунт можно в приложении для телефона («Настройки аккаунта» → «Удалить
        аккаунт») или на сайте («Настройки аккаунта» → «Опасная зона»). В течение 30 дней
        его можно восстановить, войдя снова. После этого email, фотография профиля, данные
        для входа и загруженные вами файлы удаляются без возможности восстановления. Задачи
        и комментарии в общих пространствах остаются у команды, а рядом с ними — ваше имя,
        чтобы команда видела, кто что делал. Чтобы убрать и имя, напишите нам (см. раздел 6).
      </p>
      <p>
        Приложения хранят на телефоне копию плана, чтобы открываться без сети.
      </p>

      <h2>5. Поставщики услуг и третьи лица</h2>
      <p>
        Мы не продаём ваши данные. Данные рабочего пространства доступны только его
        участникам.
      </p>
      <p>
        Для работы Сервиса мы пользуемся услугами нескольких поставщиков, и каждый
        получает только то, что нужно для его задачи:
      </p>
      <ul>
        <li>Хостинг — TimeWeb, серверы в Москве, Россия.</li>
        <li>
          Отправка писем — почтовый (SMTP) провайдер получает ваш адрес и само письмо,
          когда мы отправляем подтверждение регистрации, приглашения и уведомления.
        </li>
        <li>
          Уведомления браузера — если вы их включили, их доставляет push-сервис вашего
          браузера (Google, Apple или Mozilla — в зависимости от браузера). Содержимое
          уведомлений зашифровано, и push-сервис не может его прочитать.
        </li>
        <li>
          Уведомления на iPhone — если вы их включили, их доставляет Apple. Apple получает
          токен устройства и текст уведомления.
        </li>
        <li>
          Уведомления на Android — приложение само запрашивает их у нашего сервера, другие
          компании в этом не участвуют.
        </li>
      </ul>
      <p>
        Face ID, Touch ID и блокировку экрана Android проверяет сам телефон. Motio не
        получает данные о лице и отпечатках.
      </p>
      <p>
        Статистика посещений и отчёты об ошибках собираются инструментами, которые
        работают на нашем собственном сервере; никому они не передаются.
      </p>

      <h2>6. Ваши права (GDPR)</h2>
      <p>Вы имеете право:</p>
      <ul>
        <li>Получить доступ к своим персональным данным</li>
        <li>Исправить неточные или неполные данные</li>
        <li>Запросить удаление данных («право на забвение»)</li>
        <li>Ограничить или возразить против обработки</li>
        <li>Получить данные в переносимом формате</li>
        <li>Отозвать согласие в любой момент</li>
      </ul>
      <p>
        Для реализации прав обратитесь по адресу{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. Мы ответим в течение 30 дней.
      </p>

      <h2>7. Файлы cookie, статистика и отчёты об ошибках</h2>
      <p>
        Мы используем только необходимые сессионные cookie для аутентификации.
        Трекинговые, аналитические и рекламные cookie не используются.
      </p>
      <p>
        Статистика посещений работает без cookie: она считает страницы, сайты-источники,
        метки кампаний, браузер, тип устройства и страну, не определяя, кто вы. Отчёты об
        ошибках содержат технические детали сбоя — страницу, браузер и текст ошибки, — но
        не ваше имя и не email.
      </p>
      <p>
        Чтобы понимать, что улучшать, сайт раз в день отмечает, с какого устройства
        вы работаете в Motio (телефон, планшет или компьютер), его операционную систему,
        установлен ли Motio как приложение и какой вид планировщика вы используете
        (день, неделя, календарь или доска). Эти данные привязаны к аккаунту, не содержат
        IP-адреса и сведений о браузере, хранятся на нашем сервере, никому не передаются
        и удаляются вместе с аккаунтом.
      </p>
      <p>
        Вся эта статистика и отчёты об ошибках относятся к сайту, в том числе когда он
        установлен как приложение. Приложения Motio для iPhone и Android не собирают
        статистику использования и не отправляют отчёты об ошибках.
      </p>

      <h2>8. Безопасность</h2>
      <p>
        Мы применяем технические и организационные меры защиты данных: шифрование
        соединения (HTTPS), разграничение прав доступа и регулярное зашифрованное
        резервное копирование.
      </p>

      <h2>9. Изменение политики</h2>
      <p>
        Мы можем обновлять настоящую Политику. Актуальная версия всегда доступна по
        адресу{' '}
        <a href={`https://${SITE}/privacy`} target="_blank" rel="noreferrer">
          {SITE}/privacy
        </a>
        . Продолжение использования Сервиса означает принятие обновлённой редакции.
      </p>

      <h2>10. Контакты</h2>
      <p>
        По любым вопросам конфиденциальности:{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </article>
  );
}

const PrivacyPage = () => {
  const locale = useLocaleStore((state) => state.locale);
  const isRu = locale === 'ru';

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="text-sm font-semibold text-slate-900 hover:text-primary">
            ← Motio
          </Link>
          <span className="text-xs text-slate-400">
            {isRu ? 'RU · GDPR' : 'EN · GDPR'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        {isRu ? <PrivacyContentRu /> : <PrivacyContentEn />}
      </main>

      <footer className="border-t border-slate-200">
        <div className="mx-auto max-w-3xl px-4 py-4 text-center text-xs text-slate-400 sm:px-6">
          © {new Date().getFullYear()} Motio · {SITE}
        </div>
      </footer>
    </div>
  );
};

export default PrivacyPage;
