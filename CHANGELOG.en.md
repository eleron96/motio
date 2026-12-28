# Changelog

All notable changes to this project should be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.10.104] - 2026-12-28
### Added
- Motio for iPhone is out in the App Store. The link is on the start page of the website.

## [0.10.103] - 2026-12-24
### Added
- The first version of Motio for Android is out. Sign in to download it: from the start page of the website or from the account settings on a computer.

## [0.10.102] - 2026-12-24
### Added
- Web addresses in task comments are now links that open in a new tab, in older comments too.

### Changed
- "Sign out" on the website now signs you out in this browser only: your phone and other computers stay signed in. If a device is lost, use "Sign out on all devices" in the account settings.
- A new workspace starts with the public holidays of your country, taken from your browser's time zone. You can change the country in the workspace settings. Existing workspaces stay as they are.

## [0.10.101] - 2026-12-23
### Changed
- Large photos can now be added to tasks, comments and notes: before sending, Motio makes the picture smaller and removes the place and the phone model from it.
- Signing out on the website ends your sign-in on all your devices. Notifications on your iPhone now stop too, until you sign in to the app again.
- On the timeline, the projects you track now come first in the Projects view.
- Before you delete a project or a customer, Motio says what will disappear and what will stay. Examples can be removed as long as at least one is left.
- For your own servers: there is a new address, /.well-known/motio.json, which tells the mobile apps about your server. If your own proxy with its own routes stands in front of Motio, add this address before the general /.well-known*: docs/self-hosting/reverse-proxy.md.

### Fixed
- Text in angle brackets, line breaks and spaces between mentions no longer disappear from comments, descriptions and notes.
- A photo lands where you are typing, and text typed while it uploads is no longer lost. A picture no longer disappears while it is still used somewhere else.
- Search on the timeline finds tasks that used to get lost behind a long repeating series. If the search fails, Motio says so and offers to retry.
- If you are removed from a workspace, Motio tells you and opens another one instead of showing an empty screen.
- Mention notifications no longer show codes such as “&amp;” instead of characters.

### Security
- Improved security.
- For your own servers: the gateway log no longer keeps the query string, which can hold keys and one-time codes. If a program of yours reads this log, check the new format: docs/troubleshooting.md.

## [0.10.100] - 2026-12-23
### Fixed
- The task card in Team and Projects now shows the priority in the interface language.

## [0.10.99] - 2026-12-23
### Changed
- Milestones in the dashboard list now sit on plates in their project's colour, like tasks on the timeline.

### Fixed
- The milestones widget now counts a single milestone correctly.
- Dates in Team and Projects follow the interface language, and a one-day task shows a single date.
- Dates on the dashboard and in timeline tooltips now follow the order of the interface language in Russian and German.

## [0.10.98] - 2026-12-23
### Changed
- The list of latest changes is shorter and clearer.

## [0.10.97] - 2026-12-23
### Changed
- Minor internal improvements.

## [0.10.96] - 2026-12-23
### Fixed
- Clearer directions on the support page.

## [0.10.95] - 2026-12-23
### Added
- There is now a support page at motio.nikog.net/support, and the privacy policy also covers the iPhone app.

### Fixed
- The privacy policy, the terms and the account deletion window now say exactly what is deleted and what stays with the team: the email, photo and uploaded files are deleted; tasks and comments stay, with the author's name.
- Usage statistics are now deleted together with the account.

## [0.10.94] - 2026-12-22
### Added
- On the dashboard, the Milestones widget can be filtered by team and by project, for example to keep a separate list of milestones for each team.

### Fixed
- When creating a task, people in the assignee list are now always in alphabetical order.
- The task card and the new-task form fit on a laptop screen again, including the buttons at the bottom.

## [0.10.93] - 2026-12-15
### Added
- You are also notified when a milestone in a project you track moves to another date.


### Fixed
- Subtasks are no longer lost when creating a task where some of them have a picture and others do not.

## [0.10.92] - 2026-12-15
### Added
- If you track a project, Motio tells you when a teammate adds a milestone or a note to it, or changes its contacts. New tasks in the project are not announced separately.


### Changed
- Notifications in the iPhone app now show who did it and which task it is about, instead of a generic phrase.

## [0.10.91] - 2026-12-14
### Added
- The iPhone app can now receive assignments, mentions, task updates and reminders even while it is closed.
- For your own servers: notifications in the iPhone app need Apple push delivery to be set up; the guide has the details.

## [0.10.90] - 2026-12-14
### Added
- On your phone, you can now pick a suggestion for a single field when adding a customer contact or an external team member to a project. Selecting a name still fills in the whole contact.

## [0.10.89] - 2026-12-14
### Added
- You can choose the hour and minute for a task reminder. Each assignee is notified at that time in their own time zone.

### Changed
- In project contacts, suggestions fill only the field you are editing. Select a name to fill in the entire contact.

### Fixed
- When you add or edit a subtask, pasted images appear below its text.

## [0.10.88] - 2026-12-01
### Fixed
- The task card no longer breaks with an error when a date is cleared or only partly typed on the keyboard: the previous date stays.

## [0.10.87] - 2026-11-24
### Added
- In a task's list of assignees, people added without an account carry a “no account” mark.

## [0.10.86] - 2026-11-24
### Security
- Improved security.

### Changed
- For your own servers: file storage is updated to Supabase Storage 1.98.6 with security fixes. The update changes the storage service's own tables one way; install.sh update takes a full backup set first, and install.sh rollback goes back to it.

## [0.10.85] - 2026-11-24
### Security
- Improved security.

### Changed
- For your own servers: oauth2-proxy is updated (7.15.6) with security fixes.

## [0.10.84] - 2026-11-24
### Added
- For your own servers: while you work on the server, people can be shown a “Motio is being updated” page instead of an error. How to turn it on and off is in the Updates page of the guide.

## [0.10.83] - 2026-11-24
### Added
- People can be added to the timeline without an invitation: a workspace admin types a name on the Team page, gives the person tasks and time off, and can invite them later — the row with all its tasks becomes theirs. The server administrator turns this on; it is off by default.
- For your own servers: people without an account are turned on in Admin → Settings → People without an account.

## [0.10.82] - 2026-11-18
### Added
- Groups now have a colour. An admin picks it on the Team page, and a dot in that colour marks the owner team in the project list — on a computer and on a phone.

### Changed
- On the timeline open tasks lie above closed ones: of two tasks of the same length the one still to do is higher, then the done one, and a cancelled one is the lowest. A task you close stays where it is and moves down the next time you open the timeline.

## [0.10.81] - 2026-11-18
### Changed
- Bars on the timeline pack tighter: long tasks lie on top and short ones fill the room under them, so far fewer empty places are left above a bar. Of two tasks of the same length the one with the higher priority is higher.

## [0.10.80] - 2026-11-18
### Added
- Task reminders: pick "On the start day", "1 day before", "2 days before" or "1 week before" in the task card — at 9:00 that morning the assignees get a notification in the bell and, if they switched it on, a push.

## [0.10.79] - 2026-11-13
### Added
- Connecting an AI assistant got simpler: the window with a new token and the API section show ready text for Claude Code, Codex, Gemini CLI and Kimi Code — with your address and token in it, just copy and paste.

## [0.10.78] - 2026-11-13
### Changed
- On motio.nikog.net the workspace settings now have an API section: an admin creates tokens to connect another program or an AI assistant to the workspace.

## [0.10.77] - 2026-11-13
### Added
- MCP server: an AI assistant can read a workspace — people, projects, tasks, milestones and absences — and answer questions like “who is free next week”. It connects with an address and a token that has the read scope, and cannot change anything.
- The workspace API can now read: people, projects, tasks, milestones and absences — for reports and exports to other systems. What a token may do is chosen when it is created: read only, import absences only, or both; tokens that already exist keep importing absences and nothing more.
- For your own servers: the admin console now tells you when a newer release is out — a dot next to System in its menu and a line on the overview. System lists what changed since your version and, first, what to read before updating.

## [0.10.76] - 2026-11-12
### Fixed
- On a wide screen the workload heatmap no longer stretches: it is as wide as the calendar and sits in the middle.

## [0.10.75] - 2026-11-12
### Changed
- The workload heatmap is calmer and easier to read: months are laid out by year like the timeline's calendar — last year, this year and next — and scroll smoothly up and down. Dates are bigger, weekends are grey, and overload stands out in red in three steps — over 100, 125 and 150%. A line under the title says until when the team is overloaded, and a day's details show what its load is made of.

## [0.10.74] - 2026-11-11
### Fixed
- The workload heatmap no longer recalculates past days when someone joins or leaves the team: only today and the days ahead change.
- Icon-only buttons and the dropdowns in the task card now have names for screen readers.


### Changed
- Secondary grey text is a little darker and easier to read; initials on light avatars are now black.


### Added
- Calendar week numbers in the timeline header: turn them on in Account settings, under Appearance.

## [0.10.73] - 2026-11-11
### Added
- The task card now has a change history: click the “Updated” line to see who moved the dates or changed the status, project or assignees, and when.


### Fixed
- The “Created / Updated” line of the task card now names a person even when they have not filled in their profile name.

## [0.10.72] - 2026-11-09
### Security
- Improved security.

### Changed
- The new version message now appears only for major updates; smaller ones arrive quietly the next time you open the page.

### Added
- For your own servers: the admin console has a Settings section — extras are turned on with a switch there or with install.sh settings. Everything is off by default, and Motio works as before.
- For your own servers: when turned on in Settings — days off for the whole workspace, a denser timeline, each person's share in the workload heatmap, copying, exporting and importing dashboards, calendar weeks and months in widgets, and roles that follow a Keycloak group.
- For your own servers: the admin console now lists a workspace's members and their roles; a role can be changed and a person taken out.
- For your own servers: the admin console has an activity log, all unanswered invitations with copy link and revoke, sign-in checks in the user card and in System, and a support report.

### Fixed
- For your own servers: when email was set up after the install, the installer and Admin → System now point out MAILER_DRY_RUN=1, which kept welcome emails and broadcasts from going out.

## [0.10.71] - 2026-11-09
### Changed
- The home page has a clearer footer with links and a block about the detailed guide.

## [0.10.70] - 2026-11-09
### Added
- New: Help — a detailed guide to Motio in English and Russian. You'll find it in account settings and in the phone menu, and the home page links to the documentation.

### Fixed
- Invitation links can now be copied in any browser.
- Comment times like “5 minutes ago” now show in your language.

## [0.10.69] - 2026-11-08
### Added
- For your own servers: Keycloak groups — for example from Authentik — can put people into workspaces. A super admin maps a group to a workspace and a role in the admin console (“Group access”), and the person joins the next time they open Motio. Turned on with KEYCLOAK_WORKSPACES_FROM_GROUPS, off by default; taking access away when someone leaves the group is a separate setting.
- For your own servers: a super admin can add someone to a workspace right away, without an invitation: “Admin → Workspaces → Add member”.


### Changed
- For your own servers: invitations work without a mail server too — the person signs in through your company sign-in or registers and accepts the invitation in the notifications; no accounts are created in advance.
- A workspace invitation no longer depends on the email: someone who already has an account finds it in Motio’s notifications even if the email did not go out. The invitation link can be copied from the list of sent invites.


### Fixed
- For your own servers: updates and the move to PostgreSQL 17 no longer stop with “Permission denied” when Motio is installed as a user other than root: the installer takes over the backups folder Docker created.
- For your own servers: a first install on a clean server no longer stops with “the database system is shutting down”: the installer waits until the database has really started.
- For your own servers: restore and rollback check a backup set before stopping anything and refuse one its Motio release could not start on, leaving the data untouched. If Motio does not start after a restore, the installer says how to go back.
- For your own servers: the move to PostgreSQL 17 no longer stops on a slow server with “the service schemas differ … 45 … 91”. You can update from any release straight to the newest, without the ones in between.
- For your own servers: an invitation no longer changes the invited person’s account — for example, it no longer switches a blocked account back on.

### Security
- Improved security.

## [0.10.68] - 2026-11-06
### Added
- The task card now shows who created the task and who last edited its fields.


### Changed
- Timeline search now finds tasks by subtask titles and shows the matching subtask in the preview. The search button is easier to spot and follows your chosen accent color.

## [0.10.67] - 2026-11-04
### Fixed
- “Sign out” works again when the sign-in has gone stale, and invitations and notifications renew an outdated sign-in on their own instead of failing.
- For your own servers: the admin console renews an outdated sign-in on its own too.
- For your own servers: “install.sh rollback” and “install.sh restore” to an earlier version no longer stop at the Keycloak settings; the install comes up completely.

## [0.10.66] - 2026-11-04
### Security
- Improved security. All data stays in place, no need to sign in again.

### Changed
- For your own servers: the database moves to PostgreSQL 17, which closes known vulnerabilities in it; those in the server functions are closed too. The first “install.sh update” moves the data by itself and checks it table by table; Motio is down about a minute longer than usual. Keep free space of about twice the database. The previous database stays untouched, and “install.sh rollback” goes back to it.

## [0.10.65] - 2026-11-04
### Security
- Improved security.
- For your own servers: the live updates service (Realtime) is updated to close known vulnerabilities.

## [0.10.64] - 2026-11-04
### Security
- Improved security. All files stay in place.

### Changed
- For your own servers: file storage is updated to close known vulnerabilities. This update cannot be undone by switching versions. The installer backs up the whole install before the update as usual, and “install.sh rollback” brings it back together with the files.

## [0.10.63] - 2026-11-04
### Security
- Improved security. You stay signed in.
- For your own servers: the sign-in and session service (GoTrue) is updated to close known vulnerabilities.

## [0.10.62] - 2026-11-04
### Changed
- On motio.nikog.net, Google sign-in is switched off: sign in with your email and password. If you have no password, set one with “Forgot password?” on the sign-in page.

## [0.10.61] - 2026-11-04
### Security
- Improved security. Signing up and signing in work as before.

### Changed
- For your own servers: Keycloak is updated to 26.8, which closes known vulnerabilities. The installer backs up the whole install before the update as usual, and the sign-up form still asks for the password right away.

## [0.10.60] - 2026-11-04
### Fixed
- In the demo, the Members and access tab in workspace settings no longer shows an error.

### Added
- In-app announcements can now be in German.

### Security
- For your own servers: Motio's containers are now checked for known vulnerabilities every week; the guide explains how they are updated.
- Improved security.
- For your own servers: the sign-in and web server components are updated to close known vulnerabilities.

### Changed
- For your own servers: the admin console is now fully translated into Russian and German.
- For your own servers: the start page can be switched off, so your address opens sign-in straight away. Motio admin rights can be granted through a Keycloak group, for example one from Authentik. Both stay as before unless you turn them on; the guide has the details.

## [0.10.59] - 2026-11-03
### Changed
- Timeline rows leave more free space under their tasks, so it is easier to double-click or double-tap there to add a task on that day.

### Fixed
- The dashboard settings menu no longer pops up again after you close the rename or delete window. The same goes for the menus that create a new dashboard or workspace.
- In the demo, the Team page shows each person only their own tasks, and the assignee filter in project tasks works.

## [0.10.58] - 2026-11-02
### Fixed
- When a task is moved to another day, the tasks under it rise into the freed place — no more gaps left in the stack.

## [0.10.57] - 2026-11-02
### Added
- A new workspace starts by asking what your team does — architecture and design, BIM, construction or software — and comes with matching statuses, task types and a few examples in your language. In workspace settings you can add catalogs from a template or save your own set.

### Changed
- The intro tour is shorter and clearer: six tips right on the timeline — how to read it, add and move tasks. On a phone you get a few cards about gestures instead.

### Fixed
- A task moved to another day now takes the top free row instead of hanging lower down.

## [0.10.56] - 2026-11-02
### Changed
- Minor internal improvements.

## [0.10.55] - 2026-11-02
### Fixed
- Timeline scrolling is fast again: row heights are back to how they were, since fitting them to the days on screen slowed the timeline down.

## [0.10.54] - 2026-11-02
### Changed
- Timeline rows now fit the days on screen: a busy day somewhere else no longer stretches a row for months. A row opens up smoothly as a busy week scrolls in and settles gently once you stop.

### Fixed
- Timeline search now opens with Ctrl+K (⌘K on a Mac) or / in any keyboard layout, including Russian on Windows. The shortcut badge is gone from the search button; hover it to see the shortcut.

## [0.10.53] - 2026-11-01
### Fixed
- In the Motio app opened from the iPhone Home Screen, the top menu sits a little lower and no longer hides under the blur by the status bar.

## [0.10.52] - 2026-11-01
### Fixed
- After you stop scrolling the timeline, task bars and milestone lines no longer fly across the screen; they stay on their days.

## [0.10.51] - 2026-11-01
### Changed
- Scrolling the timeline to far-off dates is faster: when the neighbouring months load, the day grid is no longer redrawn from scratch.

## [0.10.50] - 2026-11-01
### Fixed
- Scrolling the timeline far no longer makes task bars hop or rows jump while new dates load.

## [0.10.49] - 2026-11-01
### Fixed
- The dashboard no longer shakes at some window widths, and switching from it to the timeline is quick again.

## [0.10.48] - 2026-11-01
### Fixed
- Charts on the dashboard no longer twitch nonstop at some window sizes.

## [0.10.47] - 2026-10-31
### Changed
- For self-hosted servers: Keycloak can no longer take all of its container's memory, and the database keeps per-query statistics for finding slow spots. Both apply on their own with the update.

## [0.10.46] - 2026-10-31
### Changed
- Comment badges on tasks and holidays now appear together with the tasks instead of a moment later.
- A workspace opens faster after signing in.
- A new subtask or comment shows up the moment you add it, and the field is ready for the next one without waiting for the save.
- Undoing a move of a repeating task and removing a person from a whole series are much faster.
- Pictures in tasks are no longer downloaded again every time you open the task.

### Fixed
- Scrolling the timeline toward its edge no longer shows empty days without tasks, and no longer closes the task you have open.

## [0.10.45] - 2026-10-31
### Added
- If a tab was open when a new version came out, Motio shows “A new version of Motio is available” with an “Update” button instead of reloading on its own.

### Changed
- After updates Motio opens faster: the browser doesn't re-download what didn't change, and files arrive better compressed.

### Fixed
- An open tab no longer reloads by itself after an update when you open a task or a section.

## [0.10.44] - 2026-10-31
### Changed
- Moving or resizing a task is instant: the bar no longer jumps back while the change is saved.
- A repeating task moves as a whole series in one go — fast, and never left half-moved.
- The timeline and the notification bell load faster, a task card opens without “Loading editor...”, and search keeps up with typing.
- On a short connection drop the app retries by itself, and if the workspace didn't load, it loads again once the connection is back.

### Fixed
- Ticking several assignees or tags in a row in a task card now saves all of them, not just the last one.
- Closing a task card with an unsent comment now asks first, so the text isn't lost by accident.
- Tasks and milestones a teammate deletes now disappear from your timeline right away.

## [0.10.43] - 2026-10-31
### Added
- The timeline now has task search: press ⌘K (or /) and start typing a title. Other tasks fade, matches stay in view, and a strip above shows matches on any date — use the arrows or click to jump to each one.

## [0.10.42] - 2026-10-31
### Added
- Subtasks can be reordered: drag them by the “≡” handle next to the checkbox. Each subtask is now numbered automatically.

## [0.10.41] - 2026-10-30
### Fixed
- The sandbox no longer drops you into an empty app: the tour in the demo stays in the demo, and “Create account” opens registration straight away.


### Added
- In the new-task form you can add a picture to a subtask right away — with the button or by pasting a screenshot — before you press “Create task”.

## [0.10.40] - 2026-10-30
### Fixed
- Motio updates no longer cut the site off for a second: while one rolls out, a page simply takes a moment longer to open.

## [0.10.39] - 2026-10-30
### Fixed
- A subtask you tick no longer briefly unticks itself.

## [0.10.38] - 2026-10-30
### Fixed
- Working on one task together is more reliable: if a teammate changed the description while you were writing, your text no longer overwrites theirs — Motio asks which version to keep. A deleted comment disappears for teammates right away, long discussions show the latest comments again, and an open task catches up on changes after a lost connection.


### Changed
- A picture in a subtask can no longer be deleted by an accidental tap: on a computer use the “⋯” on the picture, on a phone touch and hold it.

## [0.10.37] - 2026-10-30
### Fixed
- On a computer, a picture in a task opens on top of the task card again instead of behind it.

## [0.10.36] - 2026-10-30
### Added
- In an open task you can see what teammates are writing: the subtask or comment someone is typing shows up semi-transparent, along with a note when someone edits the description. Desktop only for now.
- Pictures in a task description or comment now open full screen and can be zoomed with the wheel, the buttons or a pinch on the phone. Escape, a click outside or Back returns you to the task.
- Subtasks can now have pictures: add them from the subtask menu, the button next to the new subtask field, or by pasting a screenshot. They open full screen too.

## [0.10.35] - 2026-10-30
### Fixed
- If a teammate changes a task while you have it open, their edits are no longer lost: closing it no longer shows a needless unsaved-changes warning, and Discard rolls back only your own edits. Subtasks and comments in an open task now update right away, without reopening it.

## [0.10.34] - 2026-10-30
### Fixed
- A subtask is no longer lost if you don't press Add: the text you typed is saved on its own when you move to another field or close the task. To discard it, press Escape.

## [0.10.33] - 2026-10-29
### Fixed
- The completion percentage in your profile now counts only tasks that have already started, so future tasks no longer pull it down.

## [0.10.32] - 2026-10-28
### Added
- For self-hosted installs: Motio can join the Docker network of your reverse proxy (Nginx Proxy Manager, for example) instead of opening a port.
- For self-hosted installs: an update now first saves a copy of the whole install — data, sign-ins, uploaded files and settings — and if something goes wrong, one command takes you back to the previous release with that data. The same copy works as a manual backup or to move Motio to another server. It applies from the update after this one.

## [0.10.31] - 2026-10-28
### Fixed
- Regional holidays no longer count as days off for the whole country: Corpus Christi in Germany, for example, is observed only in some states. Pick your region in workspace settings to add its own holidays to the calendar and the workload heatmap.

## [0.10.30] - 2026-10-28
### Fixed
- The holiday calendar country list in workspace settings scrolls with the mouse wheel again.

## [0.10.29] - 2026-10-28
### Fixed
- In the demo, clicking a heatmap day, a milestone or Show on timeline no longer takes you out of the sandbox.

## [0.10.28] - 2026-10-28
### Added
- For self-hosted installs: a System section in the admin console shows the version and any newer release with the exact update command, whether each service answers, what is switched on, and sends a test email.

### Fixed
- For self-hosted installs: Motio's emails now also go out through mail servers on port 587.

## [0.10.27] - 2026-10-28
### Changed
- Clearer wording on the home page about the workload heatmap and installing Motio on your own server.

## [0.10.26] - 2026-10-28
### Added
- Motio now speaks German: the language follows your browser or can be picked in account settings. The sign-in page, welcome email, push notifications and the examples of a new workspace are in German too.
- Motio can now be installed on your own server with one command — with your own domain and certificate, or behind the proxy you already run. Step-by-step guide on GitHub.

### Fixed
- When no name is set, the morning brief now simply wishes you a good morning, without a stray word in the greeting.

## [0.10.25] - 2026-10-27
### Fixed
- If the server rejects a task change (move, edit or delete), you now see an error message instead of the change silently not saving.

## [0.10.24] - 2026-10-27
### Changed
- Backups of your data are now encrypted, and their history is kept for up to a year.

## [0.10.23] - 2026-10-27
### Changed
- Privacy policy update: once a day the app notes your device type, operating system and planner view, so we know what to improve. This is never shared and is deleted with your account.

## [0.10.22] - 2026-10-27
### Changed
- No documented changes.

## [0.10.21] - 2026-10-26
### Fixed
- The Owner badge in workspace settings is readable again on a dark interface colour, and Sign out in account settings stays at the bottom of the window on tall screens.


### Changed
- Your profile now shows how many tasks you closed each week over the last two months and which projects hold most of your tasks.

## [0.10.20] - 2026-10-26
### Changed
- The landing page and project description now mention the board as an optional view next to the timeline.
- The board is easier to read: every column, Cancelled included, starts open, the Mine filter is now your avatar labelled You, and the board opens without a delay.

## [0.10.19] - 2026-10-26
### Added
- Board (beta): tasks as cards in columns by your statuses. Turn it on in account settings → Appearance → Board view (beta), then switch to it next to Timeline and Calendar; it works on phones too.


### Changed
- On wide monitors the dashboard keeps the same layout as on a regular screen, without gaps or squashed charts.
- New view switcher: Timeline and Calendar with a smooth highlight, while Day/Week and People/Projects show only on the timeline. On phones it is a single View button.


### Fixed
- The calendar is centred on wide screens, the grey strip under the status bar is gone in the iPhone Home Screen app, and switching Day/Week no longer reloads data.

## [0.10.18] - 2026-10-20
### Changed
- No documented changes.

## [0.10.17] - 2026-10-15
### Fixed
- A task notification now also clears when you follow the browser pop-up notification or tap the task on the timeline on your phone. For repeating tasks, opening any occurrence is enough.

## [0.10.16] - 2026-10-13
### Security
- Outsiders can no longer get a list of users through the avatar storage. Avatars themselves show up as before.

## [0.10.15] - 2026-10-13
### Security
- Closed a vulnerability: the internal account-deletion and data-export functions could be called without signing in. There are no signs that anyone used it.


### Fixed
- A task notification now clears as soon as you open the task's card, not only when you click it in the bell.

## [0.10.14] - 2026-10-13
### Fixed
- Workspace invites and the admin user list work again: after one account was deleted they were failing with an error.


### Changed
- After you drag the timeline with the mouse, tasks now stay un-grabbable for a full second, so they don't get caught even when you scroll at a relaxed pace.

## [0.10.13] - 2026-10-13
### Fixed
- Quickly dragging the timeline with the mouse no longer grabs tasks that end up under the cursor.

## [0.10.12] - 2026-09-21
### Fixed
- When a teammate adjusts the same task several times in a row, you now get one notification instead of a stack of identical ones.

## [0.10.11] - 2026-09-19
### Fixed
- Workspaces can be deleted again, even when they contain tasks with several assignees or tags.

## [0.10.10] - 2026-09-19
### Changed
- No documented changes.

## [0.10.9] - 2026-09-19
### Changed
- No documented changes.

## [0.10.8] - 2026-09-18
### Changed
- The home page now shows Motio itself — a short clip of the timeline and the workload heatmap — and the Terms of Service open again without signing in. The Privacy Policy now names every service that handles your data.

## [0.10.7] - 2026-09-18
### Changed
- On a phone, buttons, switches and navigation now dip slightly under the finger when pressed, and a tapped button no longer stays highlighted afterwards.
- On a phone, the Team tab now shows each member's photo, or a coloured circle with their initials, to the left of their name, the same as on the timeline.

## [0.10.6] - 2026-09-17
### Added
- The workload heatmap now works on a phone: months are stacked full-width, day cells are finger-sized and a day opens as a sheet from the bottom. A swipe switches between the dashboards and the heatmap.

### Changed
- Dropped a leftover pre-connection to Google font servers on page load. No fonts were ever fetched from there, and the page now makes no contact with Google at all.

## [0.10.5] - 2026-09-12
### Changed
- No documented changes.

## [0.10.4] - 2026-09-09
### Fixed
- On a phone, the project card opens its forms again: comment, contact, team member, task, milestone, project status. They used to open behind the card — the keyboard came up but the form was nowhere to be seen.

## [0.10.3] - 2026-09-08
### Fixed
- The project status is now written in capitals everywhere — when a project is created, in the card and on the phone. Statuses entered earlier are brought in line.

## [0.10.2] - 2026-09-06
### Fixed
- A task on the timeline can now be dragged past the visible screen: the timeline scrolls by itself near the edge, and edge strips show where that happens.
- A task comment can now be sent with just a screenshot and no text.

## [0.10.1] - 2026-09-05
### Added
- The task window on the Team page now shows the task's subtasks with their done marks and a counter.
- On the Projects page, suggestions of previously entered people now appear in the Company, Role and Tag fields too, and find a person by any of them.

## [0.10.0] - 2026-09-04
### Changed
- No documented changes.

## [0.9.69] - 2026-09-04
### Fixed
- Moving a repeating task no longer floods the assignee with dozens of notifications — a single one arrives.

## [0.9.68] - 2026-08-15
### Fixed
- The task window on the Team and Projects pages no longer stretches past the edges of the screen: a long description scrolls inside the window, and the Go to task and Close buttons always stay in place. Images and long unbroken lines from pasted text fit the window too.

## [0.9.67] - 2026-08-13
### Changed
- Russian wording is consistent now, and a workspace is called a workspace everywhere. The landing page no longer calls the product a test build, and the self-hosting story is a short block instead of half the page.
- A quieter first visit: the morning brief no longer appears on the day you sign up, and the question about example data is no longer a pop-up. A bar above the screen says which data is an example and offers to remove it.


### Fixed
- The tour no longer starts before the timeline has any tasks on it, and no longer launches on a phone turned to landscape, where half its hints have nowhere to point. An empty timeline no longer claims there are no tasks while the workspace is still being created.

## [0.9.66] - 2026-08-12
### Added
- The interface language is now detected from the browser. A Russian-speaking person gets the sign-in page, the app and the first email in Russian without choosing anything. An explicit choice still wins and is remembered for the account.
- A new workspace no longer greets you with emptiness: it comes with a few examples — projects, colleagues, tasks and milestones — so you can see what a working timeline looks like. At the end of the tour the app asks whether to keep them or start clean; you can also remove them later in workspace settings.
- An empty timeline now says how the first task is created.

### Changed
- Starting statuses, task types and tags are created in the person's language, and the workspace is named "My workspace". Before, the list mixed two languages and came with four projects nobody had created.
- The tour got honest: the projects step points at the right place again, a stray click next to a tooltip no longer closes or skips it, and the tour waits for the morning brief to close — and stays away on phones, where half of its tooltips have nothing to point at. You can take it again from account settings.

### Fixed
- The dashboard no longer shows outdated labels: rename a status or a task type in workspace settings and the widgets pick up the new name and colour as soon as settings close. The legend used to keep the old one until the page was reloaded.

## [0.9.65] - 2026-08-11
### Changed
- An archived project no longer takes up space on the timeline in the Projects view: its row, its tasks and its milestones all go. The People view is unchanged — it still shows everything a person is busy with, archived projects included.
- Opening a task of an archived project from a link — a notification, a phone push, or a project card — now switches the timeline to the People view, where the task is visible. Previously the Projects view would land you on an empty screen.

### Added
- The timeline now supports undo: moving a task, changing its dates, switching status, priority or project, and deleting can all be reverted with the Undo button in the popup notification or with Cmd/Ctrl+Z. Undo never overwrites teammates' work: if a colleague changed the task after you, the app says so instead.

## [0.9.64] - 2026-08-09
### Changed
- No documented changes.

## [0.9.63] - 2026-08-09
### Changed
- No documented changes.

## [0.9.62] - 2026-08-09
### Changed
- No documented changes.

## [0.9.61] - 2026-08-09
### Changed
- No documented changes.

## [0.9.60] - 2026-08-08
### Changed
- No documented changes.

## [0.9.59] - 2026-08-08
### Changed
- The admin lists — users, workspaces, easter eggs and backups — no longer render in one endless run: they page in tens, fifties or hundreds, and each section remembers the size you picked.

## [0.9.58] - 2026-08-08
### Fixed
- Comments show faces again: both the list that opens on "@" and the avatar beside a comment fell back to initials instead of the person's uploaded photo.
- The admin console no longer answers "Access denied" when the access check could not reach the server — during a deploy, for instance. It now says the check failed, retries on its own and offers a "Try again" button.

### Added
- Editing an announcement now opens in its own dialog — the form above always means "new announcement", so the two can no longer be confused.
- The admin overview gained a Messaging summary: what people are seeing right now, how much is scheduled or still a draft, and where the last email broadcast got to.
- Every row in the announcement history now has a menu: edit, duplicate, publish again over new dates, unpublish and delete. The row also shows where the announcement stands — draft, scheduled, live or finished.
- Publishing again can bring the announcement back to people who already closed it, or leave it only for those who have not seen it.
- An announcement can be saved as a draft and published later.

## [0.9.57] - 2026-08-08
### Fixed
- The broadcast history in the admin console answered "permission denied" on the testing stand — the table was missing its grants. A migration now grants them, the same way on every stand.

### Added
- In-app announcements: the admin broadcast page now asks which channel to use — email or a banner inside the app. A banner sits above the workspace; something urgent interrupts with a "Got it" dialog. Each person sees it once — dismissed on the desktop means dismissed on the phone. The history shows how many people closed it, and an announcement can be pulled back.

## [0.9.56] - 2026-08-07
### Changed
- Invites, roles and workspace access moved from the Team page into workspace settings, under "Members and access". Active people, disabled people, history and everyone's colours are now tabs in one place.
- Inviting shows up on the active list only — it is gone from above the disabled list and the history log. Search now sits with the list it filters, and each tab carries its own heading.
- The Team page keeps people and groups.

### Changed
- Projects on a phone: the side drawer is gone. Projects, Milestones, Customers and Contacts swipe left and right, the list is right there, and tapping a row opens it full-screen with back by arrow or swipe.
- Milestones on a phone are one timeline: the list opens at the nearest milestone, scrolling up goes back in time and down goes forward, with months labelled. The current/past switch is gone. Tapping a milestone opens its screen with the date, status, project and note; "Open project" sits there, and "Edit" and "Delete" live under "..." in the header.
- Contacts on a phone: company, tag and role filters each get their own screen with a search box, so the right one is findable however many there are.
- The create buttons look the same everywhere on a phone: New project, New milestone, New customer, New contact, New group and Add widget are now one pill-shaped button in one place.
- Contacts on a phone put search and "Filters" above the list, the way projects do, and "New contact" became the floating button every other list has. Until now there was no contact search on a phone at all.
- A contact opens as a card on a phone: name, email and phone copy with a single tap, mail and call sit beside them, and Edit and Delete live under "..." in the header.
- Project filters (customer, owner team, archived, sorting, grouping) are gathered on one screen with a count of what is applied — instead of four popovers a finger could not scroll.
- The task filters inside a project became a screen too: statuses and assignees are a plain list.
- "Members and access" in settings is rebuilt for phones: instead of a strip of tabs there is a menu — Members / Invites / Access history / Colours — and each opens its own screen. A member's row is a name again; role, group, access and removal moved to that person's screen, where they used to take half a screen each behind two dropdowns a finger could not scroll.
- Inviting someone from a phone happens on its own screen rather than in a popover over the keyboard.
- The member list can now be sorted on a phone — by name, role, group or status. There was no sorting there at all before.
- Team on a phone: the People and Groups sections swipe left and right, and each one is the list itself. Tapping a person opens their tasks, tapping a group opens its members; back is the arrow or a swipe right. The side drawer and its browse button are gone.
- A member's task filters open as their own screen on a phone: statuses and projects are now a list a finger can actually reach, and the button shows how many filters are on.
- Renaming and deleting a group are reachable from a phone — until now they lived only in the right-click menu.
- Deleting a group asks for confirmation inside the app instead of a browser system dialog.
- A member's task opens full-screen on a phone: the fields read as a list, the description fits, and "Go to task" is a full-width button at the bottom.
- Adding someone to a group opens its own screen on a phone, with search and a "Show disabled people" row — instead of a floating list a finger could not scroll.

### Added
- A person's group is now visible and changeable straight from the people list: the group is named under their name, and the "..." next to it assigns a group or takes them out of one.
- Inside a group every member got a "..." menu: move them to another group or remove them. Removing now asks for confirmation.

## [0.9.55] - 2026-08-06
### Fixed
- Dialogs on a phone got rounded corners, and the close and overflow buttons in their corner got a proper tap target.
- On a phone the project name no longer breaks in the middle of a word — it takes a line of its own, the full width of the card.


### Added
- Tapping a day in the calendar on a phone opens what happens that day: milestones, who is away, the holiday, and how many tasks land there — all of them and yours. From there you can open the day or create a milestone; pull the sheet down to close it.


### Changed
- Filters open as a screen of their own on a phone: bigger rows and search fields, a count on every section, and sections with a selection already open.

## [0.9.54] - 2026-08-06
### Changed
- The floating buttons on a phone — add task, filters and legend — are now the same size and sit higher above the bottom edge, clear of the screen's rounded corner.
- Status, priority, type, tags, repeat and assignees are picked on a full-screen list you can scroll with a finger, instead of dropdowns you could not scroll past.
- On a phone the menu now opens from your own avatar in the top bar, which also carries the unread count. Instead of a side drawer, a panel slides up from the bottom with large rows: workspace, workspace settings, notifications, account settings.
- Settings open full screen on a phone: switch sections from the strip at the top or by swiping left and right, dots at the bottom show where you are, and swiping right on the first section takes you back to the menu.
- Toggles, steppers and the language picker are bigger on a phone — sized for a thumb.
- Notifications and workspace switching open as their own screens instead of cramped popups.
- The phone menu closes with a flick down anywhere on the panel, not just on the grabber, so the corner close button is gone. Swiping up expands the menu to full screen, with the app version and author now shown at its bottom — the version left account settings. Tapping the version opens the latest changes.
- "Sign out" in profile settings moved to the very bottom, became a compact button and now asks for confirmation — no more accidental taps.
- The section dots sit higher, clear of the iPhone home indicator.
- On a phone, swipe the top bar left or right to move between sections (Timeline, Dashboard, Projects, Team).
### Fixed
- The @-mention suggestions in comments no longer open underneath the keyboard — the list moves above the line you are typing on.
- Task fields no longer run off the right edge on a phone — the iPhone stopped zooming the page in when you start typing. The description and comments fit the screen, and the keyboard no longer covers them: the form scrolls to the field you are in.
- Picking a project when creating a task works again on a phone: the list opens as its own screen and scrolls normally, with a search box when there are many projects.
- The create-task form no longer slides off the top of the screen when the keyboard opens — it fills the screen, and the Back arrow and the action buttons stay put.
- Settings screens on a phone stopped drifting under the keyboard while typing.
- The project picker also closes with a swipe to the right, not just the back arrow.
- The Cancel and Create task buttons sit higher above the bottom edge, clear of the screen's rounded corners.
- The task card on a phone now opens like the create form: full screen, with a back arrow, scrolling body and pinned Cancel/Done; the created/updated line moved above them.


### Added
- The calendar on a phone got its legend: a button in the corner opens what each mark on a day means, with switches for holidays, milestones and team time off, and a picker for whose time off to show.

## [0.9.53] - 2026-07-30
### Added
- Dashboard widgets grouped by project or by status are now drawn in those entities' own colours, the ones set in settings. The "No project" column stays grey. Widget settings carry toggles to go back to the plain palette.

## [0.9.52] - 2026-07-30
### Added
- Workspace settings now offer 20 colours instead of 12, and they are noticeably easier to tell apart.
- A person's colour now also fills the circle with their initials, everywhere it appears: the timeline, tasks, comments, the member list. That circle used to be coloured at random and did not match their day-off circles or chart series.
- Dashboard widgets grouped by people gained a "People's colours" toggle: on by default, turn it off to go back to the widget's own palette.

## [0.9.51] - 2026-07-30
### Added
- Workspace settings now have a People section where everyone can be given a colour from a palette. An admin sets it for anyone, everybody else for themselves. The colour shows up on dashboard charts, on day-off circles in the calendar and behind the initials in an avatar.

## [0.9.50] - 2026-07-30
### Changed
- Subtasks in the create-task dialog now look the same as inside an open task: the same bordered, highlighted fields. Trailing blank lines are dropped as soon as you leave the field, so it no longer stays stretched.

## [0.9.49] - 2026-07-30
### Fixed
- A subtask can now be written across several lines while you create the task: the text wraps and stays fully visible, and the field grows as you type — just like editing a subtask inside an open task.
- Escape while editing a subtask no longer closes the whole task: the key clears the text in that field and leaves the task open.

## [0.9.48] - 2026-07-30
### Changed
- The assignee photo in the timeline profile card is now noticeably larger, scaling to the screen and to the photo's own quality.

## [0.9.47] - 2026-07-29
### Fixed
- Pasting text from another app now brings over only the text, lists and images — the source app's styling no longer breaks the task description.

## [0.9.46] - 2026-07-29
### Fixed
- Editing a recurring task no longer floods its assignee: the whole series produces a single notification instead of one per occurrence.

## [0.9.45] - 2026-07-29
### Changed
- Sign-up no longer asks for a first and last name — an email and a password are enough. The name can be filled in later in account settings.

## [0.9.44] - 2026-07-28
### Changed
- The workload heatmap now accounts for time off: a day's tasks are divided among the people actually there, so days with absences read hotter. The day popover shows how many are away, and a day with the whole team off is shown as non-working.

## [0.9.43] - 2026-07-28
### Changed
- Unread notifications now stand out at a glance: a coloured bar on the left, a tinted card and a bold title.

### Removed
- Deadline reminders are gone — no new ones arrive, and the old ones disappeared from the list.

## [0.9.42] - 2026-07-27
### Added
- Eight patterns for days off now: a beer and a star join the set.

### Changed
- The wave pattern is a real breaking wave, and the umbrella became a beach parasol.

## [0.9.41] - 2026-07-27
### Added
- Six patterns for days off now: mountains, waves, an umbrella and a tent join the palm and the sun. Pick yours in account settings.

## [0.9.40] - 2026-07-27
### Added
- Days off are now marked with a pattern instead of plain grey shading, so they can no longer be mistaken for an ordinary weekend. Pick yours in settings — palms or sun. Your teammates see it too.

### Changed
- Account settings open in the same centered modal as workspace settings.
- The calendar shows three whole years — last, current and next, each in full from January to December.
- The time-off bar leads with the note and moves the dates to the second line, so the reason someone is away reads first.
- Time off no longer pushes a person's other tasks down a lane: they only move on the days the time off actually covers.
- On the calendar the away-circle is smaller on public holidays, so the holiday still shows around it.

### Fixed
- Fields in account settings no longer lose part of their highlight when selected.

## [0.9.38] - 2026-07-26
### Added
- The calendar got a panel on the right: holidays, milestones and team time off can each be switched on or off. Days when somebody is away are marked with a circle in that person's colour; several people split the circle into slices, and hovering shows who is away and until when.


### Changed
- The calendar now shows two years around the current date instead of the whole task history, so it opens noticeably faster. The New Year break is marked in full, and for years whose production calendar is not published yet the holidays are derived from the Labour Code.

## [0.9.37] - 2026-07-26
### Changed
- The morning brief has a new look: overdue tasks and tasks due today are now separate blocks with a count for each at the top. Long lists stay collapsed and open with one tap.
- Upcoming milestones now show the date alongside how many days are left.


### Added
- Mark your days off right on the timeline: they shade your row and the marker behaves like a regular bar. Your teammates' days stay unchanged.

## [0.9.36] - 2026-07-25
### Changed
- The “Latest changes” dialog now shows the last 40 releases instead of only the current one, and app pages load faster.

## [0.9.35] - 2026-07-24
### Fixed
- The notifications service component is no longer held back by browser caching — push updates reach installed apps right away.

## [0.9.34] - 2026-07-24
### Added
- The installed app icon now shows an unread notification badge: it arrives with each push and clears once you have read everything.

## [0.9.33] - 2026-07-24
### Added
- Motio can now be installed on your phone as an app. On iPhone, add it to your Home Screen and push notifications arrive right on your phone — even when the app is closed.

## [0.9.32] - 2026-07-23
### Changed
- The Contacts tab now has a single search across people, companies, tags, roles and phones. Added tag, company and role filters.

## [0.9.31] - 2026-07-23
### Fixed
- Fixed bell notification texts: deadline reminders and task edits no longer show up as "Unknown user assigned you".

## [0.9.30] - 2026-07-23
### Fixed
- The Projects tab now shows every project milestone, including far-off ones — previously only the next couple of months were visible. The Milestones block no longer ends up shorter than its neighbors.

## [0.9.29] - 2026-07-22
### Added
- The registration form now shows the password requirements below the password field.

## [0.9.28] - 2026-07-21
### Security
- Hardened image uploads: only safe image formats are accepted.

## [0.9.27] - 2026-07-21
### Security
- Added password strength requirements for sign-up and password changes.

## [0.9.26] - 2026-07-21
### Security
- Strengthened data protection by closing several paths for unauthorized access to accounts and workspaces.

## [0.9.25] - 2026-07-20
### Fixed
- Fixed dashboards collapsing after switching to the heatmap and back — previously only a page reload would restore them.

## [0.9.24] - 2026-07-20
### Changed
- Project notes with an attached image now show a small image badge, so you can spot them before opening the note.

## [0.9.23] - 2026-07-20
### Changed
- Clicking a browser notification now opens the task itself on the timeline — a mention opens it with the comments in view.

## [0.9.22] - 2026-07-20
### Changed
- No documented changes.

## [0.9.21] - 2026-07-20
### Added
- Browser notifications for your tasks: when a task is assigned to you, you're mentioned in a comment, your task changes, or a deadline is near. Turn them on in account settings and pick which events you want.

## [0.9.20] - 2026-07-19
### Changed
- Minor internal improvements.

## [0.9.19] - 2026-07-19
### Changed
- No documented changes.

## [0.9.18] - 2026-07-19
### Changed
- Minor internal improvements.

## [0.9.17] - 2026-07-19
### Changed
- No documented changes.

## [0.9.16] - 2026-07-19
### Fixed
- Fixed some bugs.

## [0.9.15] - 2026-07-19
### Changed
- Minor internal improvements.

## [0.9.14] - 2026-07-19
### Changed
- The "Start for free" button now opens the registration form directly, and the sign-in screen has a clear "Create an account" button. Sign-in and registration screens are now fully and consistently translated.

## [0.9.13] - 2026-07-19
### Added
- New users now receive a welcome email with getting-started tips after their first sign-in.

## [0.9.12] - 2026-07-18
### Added
- Clicking a person's avatar on the timeline opens a card with a larger photo, their name, and email.

## [0.9.11] - 2026-07-17
### Changed
- The workload heatmap can now be scrolled by dragging it with the left mouse button.

## [0.9.10] - 2026-07-17
### Added
- A milestone can now be excluded from the workload heatmap with a checkbox in its settings — handy for marker milestones that don't occupy the team.

## [0.9.9] - 2026-07-13
### Fixed
- The dashboard widget grid no longer jitters when rearranging.
- Picking a person from the suggestions when adding them to a project now fills in their company/contractor tag.

## [0.9.8] - 2026-07-08
### Fixed
- Contacts list: removed the 'Open project' entries from the row actions menu, leaving just Edit and Delete.

## [0.9.7] - 2026-07-08
### Fixed
- Contacts list: restored scrolling for long lists and removed the extra per-person badges.

## [0.9.6] - 2026-07-08
### Added
- New Contacts tab: one directory of people from clients and teams, grouped by company with search. Customer contacts now have a Company field.

## [0.9.5] - 2026-07-06
### Changed
- No documented changes.

## [0.9.4] - 2026-07-06
### Changed
- No documented changes.

## [0.9.3] - 2026-07-04
### Fixed
- Removed the redundant "Only for …" option in the task delete dialog when a task has a single assignee.

## [0.9.2] - 2026-07-04
### Changed
- The timeline is smoother when dragging tasks and scrolling horizontally.

### Fixed
- Editing a recurring task series can no longer stop halfway — changes apply all-or-nothing.
- The Terms of Service and Privacy Policy pages render with proper formatting again.

### Security
- Tightened workspace access control and data protection.

## [0.9.1] - 2026-07-03
### Added
- Team workload heatmap (experimental): a month-by-month calendar showing task density and milestones per day, so you can see where there are free slots and where the team is overloaded. Turn it on in workspace settings.

## [0.9.0] - 2026-07-03
### Changed
- No documented changes.

## [0.8.70] - 2026-07-03
### Changed
- No documented changes.

## [0.8.69] - 2026-07-03
### Changed
- No documented changes.

## [0.8.68] - 2026-07-03
### Changed
- No documented changes.

## [0.8.67] - 2026-07-03
### Changed
- No documented changes.

## [0.8.66] - 2026-07-03
### Changed
- No documented changes.

## [0.8.65] - 2026-07-01
### Changed
- No documented changes.

## [0.8.64] - 2026-07-01
### Fixed
- A long project name no longer shifts the layout in the milestone dialog — it now truncates with an ellipsis.

## [0.8.63] - 2026-07-01
### Changed
- A count-limited repeat now shows the date of its last occurrence, so you don't have to count it in your head.
- Task repeat settings are more compact: repeat type and limit are two dropdowns, and the date or count field appears only when relevant.
- In the project Team block, a member's “Tag” field is now “Company / contractor”, matching client contacts.

## [0.8.62] - 2026-07-01
### Fixed
- A recurring task’s repeat limit can now be switched back to “Never”, even if a repeat count was set earlier.


### Changed
- In the project card, a contact’s “Tag” is now “Company / contractor”.

## [0.8.61] - 2026-06-29
### Added
- On the timeline you can now create a milestone by double-clicking a date.
- People now appear with an avatar — or a colored monogram when there's no photo — next to their name: in the members list, the member card, and when assigning people to tasks.


### Fixed
- A notification for a task that has already been deleted is now marked and warns you, instead of leading nowhere.

## [0.8.60] - 2026-06-29
### Changed
- No documented changes.

## [0.8.59] - 2026-06-29
### Changed
- No documented changes.

## [0.8.58] - 2026-06-29
### Added
- The workspace owner is now marked with a badge in the member list.
- You can now leave a workspace — your tasks are kept and reattach to you if you come back.


### Changed
- Only the workspace owner can now transfer ownership or delete the workspace.


### Security
- Invitations from members who lost access no longer work, and re-accepting an old invite no longer changes an existing member's role.

## [0.8.57] - 2026-06-27
### Changed
- No documented changes.

## [0.8.56] - 2026-06-27
### Fixed
- The task list no longer shows stale data when a bulk change to a repeat series or assignees is interrupted by an error.
- A task's text is no longer lost when someone else edits it while you are typing.

## [0.8.55] - 2026-06-27
### Changed
- In the milestone editor, delete moved to a top menu and the dialog is more compact.
- Notification cards are more compact — task title on top, the whole card is clickable, actions are icons on the right.

## [0.8.54] - 2026-06-26
### Fixed
- The Workspace settings window no longer changes height when switching sections.

## [0.8.53] - 2026-06-26
### Changed
- Refreshed the Workspace settings window: sections on the left and a cleaner layout.
- The "Unassigned" toggle moved from the timeline into Workspace settings, under the Display section.

## [0.8.52] - 2026-06-26
### Fixed
- Member avatars are clipped to a circle correctly again in Safari on iOS.
- On the projects page, clicking a project in the Clients section opens that project again, even when a team filter is active on the Projects tab.


### Changed
- On phones, the offline indicator is now a compact icon so it does not crowd the screen.
- On phones, adding tasks is easier: a round floating button, filters that open as a centered modal, and a new-task form that fits entirely on screen.
- On phones, you can now control timeline tasks with gestures: a tap shows a tooltip, a double tap opens the task, and a long press opens a touch-friendly actions menu.

## [0.8.51] - 2026-06-25
### Changed
- No documented changes.

## [0.8.50] - 2026-06-25
### Changed
- No documented changes.

## [0.8.49] - 2026-06-22
### Changed
- On desktop, member avatars in the timeline are now larger.

## [0.8.48] - 2026-06-19
### Fixed
- After a version update, pages with stale styles now refresh automatically instead of erroring.

## [0.8.47] - 2026-06-19
### Added
- You can now create a milestone by right-clicking a day in the calendar.
- Account settings now let you choose the interface color: several pastel shades and ink black.


### Changed
- When creating tasks, milestones, projects, customers, groups and widgets, the name field is now focused automatically so you can type right away.

## [0.8.46] - 2026-06-17
### Fixed
- After an update ships, the app no longer crashes with an error when you open a task, comments, or the editor — it now reloads the fresh version on its own instead.

## [0.8.45] - 2026-06-16
### Fixed
- Task duration can be shortened on the timeline again and past-dated tasks can be edited; the only limit is that the end date can't be before the start date.

## [0.8.44] - 2026-06-16
### Fixed
- A task's end date can no longer be set before its start or before today, which removes overlapping bars on the timeline.

## [0.8.43] - 2026-06-15
### Changed
- No documented changes.

## [0.8.42] - 2026-06-15
### Changed
- The dashboard save status now appears as a toast notification instead of a separate status line.

## [0.8.41] - 2026-06-15
### Added
- Search fields for customers, milestones, members, access and groups now have a clear button.


### Fixed
- The dashboard no longer shows an all-changes-saved note when you just open the page without making changes.

## [0.8.40] - 2026-06-15
### Added
- The search on the Projects page now has a clear button to reset the field in one click.

## [0.8.39] - 2026-06-15
### Changed
- No documented changes.

## [0.8.38] - 2026-06-15
### Fixed
- Fixed empty Preferences and Data tabs in account settings.

## [0.8.37] - 2026-06-13
### Changed
- No documented changes.

## [0.8.36] - 2026-06-13
### Changed
- Large numbers in the profile summary are now shortened — thousands show as K, millions as M.

## [0.8.35] - 2026-06-13
### Changed
- No documented changes.

## [0.8.34] - 2026-06-13
### Added
- The Profile tab in account settings now shows a short summary of your tasks: completion progress, what's in progress and overdue, weekly activity, and how long you've been in Motio.

## [0.8.33] - 2026-06-13
### Changed
- No documented changes.

## [0.8.32] - 2026-06-13
### Fixed
- Fixed task images that stopped displaying over time.

## [0.8.31] - 2026-06-13
### Changed
- No documented changes.

## [0.8.30] - 2026-06-13
### Changed
- No documented changes.

## [0.8.29] - 2026-06-13
### Fixed
- Opening the task window and other dialogs no longer outlines the first field.


### Changed
- The main accent is now terracotta: the add button is a warm clay color, and active menu items and tabs use a soft terracotta tint.

## [0.8.28] - 2026-06-12
### Changed
- No documented changes.

## [0.8.27] - 2026-06-12
### Changed
- The interface accent switched from teal to ink: primary buttons are now near-black in the light theme and white in the dark theme, with focus highlights to match.

## [0.8.26] - 2026-06-12
### Changed
- No documented changes.

## [0.8.25] - 2026-06-12
### Changed
- Polished the task window: accent gray panels and formatting strips (including comments), adaptive spacing around the card, and no stray blue outline when opening.

## [0.8.24] - 2026-06-12
### Changed
- The task window now has breathing room below the card, a subtle 'Created … · updated …' note sits bottom-left, and opening a task no longer auto-focuses the title.

## [0.8.23] - 2026-06-12
### Fixed
- The task title no longer overflows into the parameters panel.

## [0.8.22] - 2026-06-12
### Changed
- The task window no longer scrolls internally — the card grows with its content. Long project names wrap to a second line, date fields fit fully, and the divider above the buttons is gone.

## [0.8.21] - 2026-06-12
### Changed
- Polished the task window: the parameters panel tint now spans the full height, and repeat is configured via a compact toggle menu. Fixed tag picking on the first click and date field sizing.

## [0.8.20] - 2026-06-12
### Changed
- Redesigned task window: title, description and subtasks on the left, a parameters panel on the right. Tags are picked via a suggestions field, and repeat settings live in a compact popover.

## [0.8.19] - 2026-06-11
### Added
- The "Week" timeline view is now optional — turn it on with a toggle in Account settings → Preferences. Off by default.

## [0.8.18] - 2026-06-11
### Changed
- In Calendar view, opening a day is now a double-click.
- In Calendar view, the day's milestone menu now appears on hover after a short delay (instead of on click), and you can pick a milestone right from it.

## [0.8.17] - 2026-06-10
### Added
- In Calendar view you can right-click a day to add a milestone — the create dialog opens with that date prefilled.

### Changed
- Milestones now use the same dialog everywhere: the date field is editable on the timeline and calendar too, matching the Projects tab.
- Editing a repeating task with "Only this task" now detaches it from the series — later edits no longer ask which tasks to apply to.
- Removed the "Week" timeline view — only "Day" and "Calendar" remain.

### Fixed
- On the Projects tab, grouping the team by tags no longer resets when you switch to another tab and back.

## [0.8.16] - 2026-06-10
### Changed
- The timeline is back to its previous rendering mode: all rows and tasks are drawn upfront again, with no load-as-you-scroll.

## [0.8.15] - 2026-06-10
### Fixed
- Fixed blank gaps and a visible jump when scrolling the timeline quickly: tasks now load ahead of the user reaching them.

## [0.8.14] - 2026-06-10
### Changed
- The timeline is much faster for large teams: only visible rows and tasks are rendered now, so scrolling and opening the planner sped up significantly.
- Hardened protection against malicious scripts: the browser is now explicitly told where the app may load code from and where it may send data.
- Updated internal libraries; fixed a link-redirect vulnerability in in-app navigation.

## [0.8.13] - 2026-06-01
### Changed
- No documented changes.

## [0.8.12] - 2026-05-31
### Changed
- Removed the redundant month row from the timeline — the month is shown in the toolbar and by the day numbers.
- Redesigned the app header: the workspace switcher and its settings are grouped together, and switching sections animates with a sliding highlight.

## [0.8.11] - 2026-05-30
### Changed
- No documented changes.

## [0.8.10] - 2026-05-29
### Changed
- You can now add tasks from the Projects tab; notes keep their line breaks; project status is always uppercase; subtasks support multiple lines and can be edited right after you create them.

## [0.8.9] - 2026-05-28
### Changed
- A subtask's title can now be changed after it's created.

## [0.8.8] - 2026-05-28
### Changed
- The project three-dot menu is shorter: the Track item is gone (the star button next to the menu already does that) and Edit is now the first item.
- Milestones are now sorted strictly by date — the nearest one on top. The star next to a milestone of a tracked project is now purely informational and no longer pulls the row up.

## [0.8.7] - 2026-05-26
### Added
- Milestones can now be filtered by team — pick a team in the toolbar and see only its milestones.

### Fixed
- Search in Projects and Milestones now finds matches even when filters are set. Filters stay put — clear the search box and they re-apply.

### Changed
- In Milestones, the "Open project" button is now labelled "Перейти к проекту" in Russian (English wording unchanged).
- Milestones and Customers now show a three-dot menu next to their names and in the detail panel — same actions as the right-click menu (Edit, Open project, Delete).
- In Milestones the search box is now full-width and the filter / sort buttons moved underneath — search no longer gets squeezed on narrow sidebars.

## [0.8.6] - 2026-05-19
### Changed
- Images in older tasks no longer render as broken. Their URLs carry an access token baked into the task description HTML, and once the TTL lapsed the task-media Edge Function returned 401 "Token expired" with no client-side refresh path. Migration 0089 bumps `access_token_expires_at` to `now() + 10 years` for every non-revoked `task_media` row (44 rows updated), and the default `TASK_MEDIA_TOKEN_TTL_SECONDS` of the `task-media` Edge Function is raised from 7 days to 10 years so newly uploaded media doesn't hit the same wall. Revoked tokens (`access_token_revoked_at IS NOT NULL`) are left untouched; the table schema and client code are unchanged.

## [0.8.5] - 2026-05-15
### Changed
- DailyBriefController (the daily brief controller mounted at the app root, which renders null until a 9 AM trigger fires) is now wrapped in React.lazy + a null Suspense fallback. With it, DailyBriefModal, the urgent-tasks and milestones renderers, and the brief's react-query data fetch are no longer part of the eager main bundle. Vite's inline <link rel="modulepreload"> polyfill is also disabled — every targeted browser (Chrome 89+, Safari 15+, Firefox 115+) supports modulepreload natively, so the polyfill no longer gets inlined into every HTML page. Main index.js: 711 → 671 KB raw (−40 KB) / 226 → 213 KB gzip (−13 KB transfer).
- The driver.js tour engine (~26 KB raw / 7.6 KB gzip) and its stylesheet now load dynamically — only at the moment we confirm the current user actually needs to be shown the onboarding tour (i.e. their profile.preferences doesn't yet carry the onboarding_completed flag). Most users already have that flag and will no longer download driver.js on app entry. The useOnboardingTour hook's behaviour and signature are unchanged; the admin-segment test was updated to flush the new dynamic-import microtask chain.
- Drop the vendor-radix manual chunk from the build config. Vite no longer bundles all 21 @radix-ui/* packages into a single 305 KB chunk that was being preloaded on every page. The Radix primitives used eagerly at startup (Toaster, TooltipProvider, page header) fold into the main index.js bundle (+88 KB), and page-specific primitives (dialogs, tabs, selects) move into their own lazy chunks that only download when their UI mounts. Net savings on the /app critical path: −217 KB raw / −70 KB transfer.

## [0.8.4] - 2026-05-15
### Changed
- Narrowed planner's initial task fetch window from ±6 to ±3 months around the current date. Initial /rest/v1/tasks JSON payload roughly halved (~1 MB → ~500 KB), request time dropped from ~500 ms to ~250 ms. The loadedRange cache continues to suppress in-window refetches; a full reload now fires only when the user scrolls past a quarter from the anchor date (rare). Calendar view (whole-year span) left untouched.
- Faster first /app paint: the Recharts library (~624 KB raw / ~177 KB transfer) is no longer part of the shared preload chunk and is fetched only when the user opens Dashboard. The 1.8s main-thread parsing block disappears from the timeline boot — expected Lighthouse Performance Score boost of +20-25 points and LCP −500-800 ms. No functional change — Dashboard and widgets work as before, just with a ~200 ms micro-pause on first open.


### Fixed
- Removed the mobile header flicker and content jump on first /app load — the sole source of Lighthouse CLS=0.153. useIsMobile() returned false (desktop) on the first render and flipped to true only after useEffect, causing WorkspacePageHeader to mount as desktop and then re-render as mobile (WorkspacePillNav). The header height changed and everything below it shifted down. The correct value is now derived synchronously on the very first render via window.innerWidth; the matchMedia listener for runtime resizes is unchanged. The effect benefits every component using useIsMobile (PlannerPage, MembersPage, etc.).

## [0.8.3] - 2026-05-14
### Fixed
- Drop Glitchtip noise: stale-chunk preload failures after deploy no longer reported (auto-reload kept); Google/Yandex translate DOM races suppressed via notranslate + beforeSend filter

## [0.8.2] - 2026-05-13
### Changed
- Pinned notes now display **fully without an internal scroll**. The pinned section grows naturally with the number of pinned rows, and the whole Notes block grows taller to fit them — previously the pinned section had its own ~220px desktop cap and 5+ pinned notes meant scrolling within the pinned block. Now every pinned note stays visible at once; only the unpinned area below scrolls (still capped at ~420px on desktop). The parent `<section>`'s `max-h: 640px` was removed so the pinned section can grow freely.

## [0.8.1] - 2026-05-13
### Fixed
- Hotfix for 0.8.0: the static pinned section was eating all available space inside the Notes block's flex parent (max-h: 640px), squeezing the unpinned `flex-1 min-h-0` scroll-container down to zero — users couldn't scroll the rest of the feed. Now:
  - Pinned section gets its own desktop cap (`max-h: 220px`) + `overflow-y-auto` so a long list of pinned notes scrolls inside its own window.
  - `flex-shrink-0` keeps pinned at its natural / capped height instead of being squeezed.
  - The unpinned scroll-container gets a guaranteed `min-h: 160px` on desktop so at least ~2 unpinned rows are always visible.

## [0.8.0] - 2026-05-13
### Changed
- Pinned notes are no longer **sticky** — they're now rendered in a separate static section above the scrollable feed. Multiple pinned rows simply stack one under another and never overlap (previously `position: sticky; top: 0` caused multiple pinned rows to pile on top of each other during scroll, since they all targeted the same top edge). The block's overall height now grows by the pinned section's height; the scrollable region (for unpinned) keeps its capped max height (~420px on desktop). The drop-shadow moved from the last pinned row to the pinned section as a whole. If every visible note is pinned (e.g. a search matched only pinned ones), an explanatory line "No more notes — everything currently visible is pinned." renders below the pinned section.

## [0.7.9] - 2026-05-13
### Fixed
- Blockquotes are now visible in the **feed-row preview** too. Previously the block `<blockquote>` collapsed to plain text with a line break (same fate as other block tags — required to keep `-webkit-line-clamp: 5` working). Now `buildFeedSnippetHtml` wraps the quote contents in an inline `<span class="feedRowBlockquote">` with italic + muted color + left border — clamp keeps working (because `display: inline-block`), and users see at a glance that the chunk is a quote rather than regular text. In the **read modal** quotes already worked since 0.7.8 (full `<blockquote>` with border-left via the `.feedRichText` CSS).

## [0.7.8] - 2026-05-13
### Fixed
- Project notes once again render rich-text formatting outside edit mode — previously bold/italic/underline/strikethrough/lists/blockquotes were only visible in the editor and rendered flat everywhere else (read modal + feed-row snippet). Earlier iterations stripped block tags (`<p>`, `<ul>`, `<li>`, `<blockquote>` …) before display to dodge browser-specific line-break quirks and `-webkit-line-clamp` weirdness. Now:
  - **Read modal** — renders the full sanitized HTML. Lists get bullets/numbers, blockquotes get a left border, inline formatting gets its natural styling. The pre-existing `.feedRichText` CSS class on the wrapper styles every allowed tag.
  - **Feed-row snippet** — preserves inline formatting (`<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<s>`, `<strike>`) and collapses block tags to `<br>` (lists become bulletless lines — bullets break `-webkit-line-clamp`). Images are still stripped from snippets. New `.feedRowRichText` CSS class explicitly styles bold/italic/underline/strike for at-a-glance scanning.

## [0.7.7] - 2026-05-09
### Changed
- The milestone count on each sidebar project row now shows **only milestones still ahead** (status `current` + `upcoming`), skipping already-completed ones. Previously the row counted every milestone the project ever had, which buried "what's still left" in noise. The count uses the same `deriveMilestonesWithStatus` helper as the in-card Milestones block — explicit `statusOverride` values are honoured. Projects with only past milestones now hide the counter entirely (same as before when `count === 0`). The counter span gained `title="Milestones still ahead"` for hover context.

## [0.7.6] - 2026-05-09
### Added
- The project-card task preview modal (opened by clicking a task in the Tasks block) now surfaces recurrence info: a `↻` icon beside the title in the header plus a dedicated "Repeat" cell in the main grid with an outline badge (cadence: "Daily recurring", "Weekly recurring", …) and a series counter ("N in series · N more / Last in series"). Previously the modal had zero visible signal that the task was part of a repeat series — now it matches the info shown on the row in TasksBlock.

## [0.7.5] - 2026-05-09
### Fixed
- The project card Tasks block once again shows a recurring-task indicator: a `↻` icon next to the title and an outline badge with the cadence label ("Daily recurring", "Weekly recurring", "Monthly recurring", "Every 4 weeks", "Yearly recurring") in the meta row. The badge tooltip shows series remainder ("N more" / "Last in series"). Previously, recurring tasks in the new TasksBlock looked identical to regular ones even though `repeatMeta` was already present on each row.

## [0.7.4] - 2026-05-08
### Added
- The star (track) icon and `⋯` action menu are now always visible on each sidebar project row — no hover required. The star is an outline when the project is not tracked; click flips it to filled amber and the project moves to the top of the list.
- The project card header (next to the custom status chip) gains the same star + `⋯` kebab pair. The kebab carries Edit / Archive / Delete (gated on edit permission).

### Changed
- The notes feed and read modal now honour line breaks from the rich-text editor. The row preview switched to plain text + `white-space: pre-line`, so every Enter the user typed becomes a visual break regardless of which tag the browser chose (`<p>`, `<div>` or `<br>`).
- The sidebar project row is more compact: owner team, milestone count and status now share a single bottom line (each was on its own row before).

## [0.7.3] - 2026-05-08
### Added
- Project tracking ("star") is back in the new sidebar — anyone can pin a project to their personal favourites; tracked projects float to the top of the list with an amber star. Toggle lives in the `⋯` dropdown on each row (works without edit permissions — it's a per-user setting).
- The Projects page now remembers in the browser: which tab is open (Projects / Milestones / Customers), the active project and customer, customer + owner-team filters, and the Active/Archived toggle. Reopening restores them exactly.

### Changed
- Notes feed: shows up to 5 lines of body text per row (was 4) and now honors line breaks from the original entry — paragraphs from the rich-text editor are flattened into inline `<br>`-separated text only in the row preview; the full modal keeps proper block layout.
- Pinned notes no longer carry a dashed bottom border — the drop-shadow alone is enough to separate them from the unpinned content scrolling below.

## [0.7.2] - 2026-05-08
### Changed
- The project notes feed now shows up to 4 lines of body text per row (was 2). Longer entries still clip with an ellipsis as before.

## [0.7.1] - 2026-05-08
### Changed
- Pinned notes in the feed gain a soft drop-shadow underneath, so the row visually lifts above the unpinned content scrolling behind. The shadow renders only under the last pinned in a stack, so several stacked pinned rows don't darken each other's seams.

## [0.7.0] - 2026-05-08
### Added
- Team block now lets you edit external members in full — name, company, role, on top of the existing email / phone / tag fields. Workspace (Motio) members keep their existing project-local edit surface here; their identity still lives on the Members page.
- Customer block gains a real edit flow for contacts (previously only add and delete shipped). Pencil on each row opens an inline form on desktop or a bottom sheet on mobile — all five fields editable: name, role, tag, email, phone.
- Pinned notes now stay anchored to the top of the notes feed while you scroll older entries (Excel frozen-row pattern) — they remain visible until you unpin them.

### Changed
- Opening a project parks the notes feed at the bottom (newest entries) automatically. Scroll up to read older notes; while you're up there, new entries no longer yank your position. If you're already at the bottom, the feed glides to the new entry.
- On desktop the notes feed is capped to ~5 visible rows. Fewer notes — smaller block; more — internal scroll within the same height instead of pushing the page.

## [0.6.0] - 2026-05-08
### Added
- Pin/unpin notes inside a project: any editor can pin a note — it floats to the top of the feed and gains an amber accent. An inline icon on each row (next to the author) toggles the pin in one click without opening the modal; the same action lives behind the `⋯` menu inside the note modal. Migration `0088` adds `project_activity.pinned` with a partial index to keep the pinned-first sort cheap.
- Note search now shows a snippet centered on the matched word with the match highlighted (`<mark>` in amber). Long entries get `…` ellipses on trimmed edges.
- The note composer auto-focuses the rich-text editor on desktop, and edit mode auto-focuses on both desktop and mobile — start typing or pasting immediately when the editor opens.

### Changed
- The notes feed now sorts oldest-first within each group. Pinned notes stay on top (still oldest-first inside the pinned group); unpinned notes follow chronologically.
- The desktop note modal moves Delete out of the footer into the top-right `⋯` kebab (next to Pin / Unpin). The bottom row keeps only Close + Edit, so destructive actions take a deliberate two-step path.
- Entering edit mode on a note no longer steals focus to the Pin icon; the editor receives focus directly.

## [0.5.1] - 2026-05-08
### Changed
- No documented changes.

## [0.5.0] - 2026-05-08
### Added
- Full new project-card UI on desktop and mobile — behind `VITE_FEATURE_PROJECT_CARD` (desktop) and `VITE_FEATURE_PROJECT_CARD_MOBILE` (mobile, implies the first flag). The card stacks into one view: Customer with tagged contacts; Team (Motio + external members, avatars, tags, grouping); Milestones with timeline of past/upcoming and quick add; Notes (formerly "Activity") with rich-text editor, images, search and jump-to-date; project Tasks.
- Projects sidebar gets: Projects | Milestones | Customers switcher (single source of truth on mobile too), owner-team filter, customer filter with grouping, active / archived toggle.
- Card header carries an editable custom project status — inline form on desktop, bottom sheet on mobile.
- Auto-add of group members when an owner team is assigned to a project (idempotent; individual members can still be pruned afterward).
- All mobile edit flows live in bottom sheets that lift above the on-screen keyboard via the Visual Viewport API.
- Migrations 0085–0087: GRANTs for the new tables, tag / external columns on project_members, customer_contacts.tag, projects.status.

### Changed
- Mutation handlers (contacts, members, notes, status) return `Promise<boolean>` so forms stay open with the user's draft on failure instead of "silent success".
- The top-of-page MobilePillSubnav is gone on mobile; the mode switcher now lives only in the sidebar.
- Desktop contact popup now clamps to the viewport and flips above the anchor when needed; gains `aria-modal` and a focus trap.

### Fixed
- The status chip no longer drops an in-progress draft when a live-sync update lands mid-edit.
- `loadWorkspaceData` skips the project-card-only tables when the feature flag is off — zero cost in prod until the flag flips on.
- Mobile add-team picker excludes members already on the project.

## [0.4.35] - 2026-05-07
### Added
- Test deploy of the redesigned project tab (behind VITE_FEATURE_PROJECT_CARD). Project card with Customer, Team, Milestones, Activity and Tasks blocks instead of the flat task list. Sidebar with project accent bar, code, customer and owner team. Per-project activity journal with composer, search and jump-to-date. Migrations 0080–0084 add project owner team, customer industry and contacts, assignee contact info and explicit project_members, milestone note and status override, project activity feed.

## [0.4.34] - 2026-05-03
### Changed
- No documented changes.

## [0.4.33] - 2026-05-03
### Changed
- No documented changes.

## [0.4.32] - 2026-05-03
### Added
- No-signup demo sandbox at `/demo`: a sample workspace with 13 projects, 52 tasks and 42 milestones pre-distributed ±2 months around today. Visitors can play with the timeline, filters, dashboards and the team page; edits live only in the current tab. The session resets when the tab closes or after 24 hours of inactivity. The landing page gains two "Try demo" entry points (header link and hero outline button). The whole demo runs in the browser — no extra backend.

## [0.4.31] - 2026-04-30
### Changed
- No documented changes.

## [0.4.30] - 2026-04-29
### Changed
- Desktop header: a small Motio logo appears in the top-left corner; clicking it returns to the Timeline.

## [0.4.29] - 2026-04-29
### Changed
- Desktop header: a small Motio logo appears in the top-left corner; clicking it returns to the Timeline (/app).

## [0.4.28] - 2026-04-29
### Changed
- Major Q2 release. Mobile UI fully redesigned: round section buttons in the header with an expanding pill, floating primary-action button, collapsible search/filters in Member and Project panels, pill-nav carousels for Projects and Team subsections, and a clean Calendar view without floating buttons. Added 30-day account deletion with full data export delivered as a ZIP with notifications, a morning Daily Brief showing today's tasks and milestones, an extended onboarding tour across all workspace pages, a Terms page, and consent flows for data processing. Timeline: milestones now render as project-colored diamond chips with stacking and a click-through menu; added every-4-weeks repeat interval and explicit scope selection when moving repeating tasks; task comments now sync in real time. Task media moved to object storage with non-ASCII file name support. Security hardened: tightened HTML sanitization, baseline security headers, and workspace invites readable by admins only.

## [0.4.27] - 2026-04-29
### Changed
- Mobile: task-list filters inside Member and Project panels (search, statuses, assignees/projects, date range) are now collapsed by default and expand via a chevron — frees up half the screen.

## [0.4.26] - 2026-04-29
### Changed
- Mobile view of Projects and Team: search and filters are collapsed under a chevron button and only expand on demand. Opening the side browse sheet no longer auto-focuses the search input and pops the keyboard.

## [0.4.25] - 2026-04-29
### Changed
- Mobile header: added a small gap between the menu logo and the section pill buttons for visual separation.

## [0.4.24] - 2026-04-29
### Changed
- Mobile: subsections of Projects (Projects/Milestones/Customers) and Team (People/Access/Groups) moved to a top pill-nav carousel instead of the side panel. On Timeline calendar view, the filter and add-task buttons are now hidden.

## [0.4.23] - 2026-04-29
### Changed
- Mobile header now shows the Motio brand favicon as the menu logo instead of the abstract mark.

## [0.4.22] - 2026-04-29
### Changed
- Mobile header redesigned with round section buttons (Timeline, Dashboard, Projects, Team): the active one expands into a labelled pill, and the page primary action now lives in a floating button at the bottom.

## [0.4.21] - 2026-04-27
### Changed
- Landing: removed em-dashes, copy reads more naturally.

## [0.4.20] - 2026-04-25
### Changed
- No documented changes.

## [0.4.19] - 2026-04-25
### Changed
- No documented changes.

## [0.4.18] - 2026-04-25
### Changed
- No documented changes.

## [0.4.17] - 2026-04-25
### Changed
- No documented changes.

## [0.4.16] - 2026-04-25
### Changed
- No documented changes.

## [0.4.15] - 2026-04-25
### Changed
- No documented changes.

## [0.4.14] - 2026-04-24
### Changed
- No documented changes.

## [0.4.13] - 2026-04-24
### Changed
- No documented changes.

## [0.4.12] - 2026-04-24
### Changed
- Final landing CTA: 'Try Motio now' headline, updated testing-mode copy, 'Start now' button.

## [0.4.11] - 2026-04-24
### Changed
- Rewrote the founder block in a personal voice — a real story about BIM and the 'who's working on what this week' problem. Removed the 'Read the manifesto' link.

## [0.4.10] - 2026-04-24
### Changed
- Landing page refresh: new positioning, self-hosted & SSO section, honest early-access CTA, founder intro block.

## [0.4.9] - 2026-04-22
### Fixed
- Fixed milestone list sorting: the 'Upcoming' tab now shows the soonest dates on top (April → May → July), and the 'Past' tab shows the most recent past dates first.

## [0.4.8] - 2026-04-22
### Fixed
- Fixed milestone list sorting: the 'Upcoming' tab now shows the soonest dates on top (April → May → July), and the 'Past' tab shows the most recent past dates first.

## [0.4.7] - 2026-04-22
### Changed
- Timeline task bars now have a small top padding inside their row — no longer flush against the row's top border.

## [0.4.6] - 2026-04-22
### Changed
- Timeline task bars now have a small top padding inside their row — no longer flush against the row's top border.

## [0.4.5] - 2026-04-22
### Changed
- Timeline perf: scoped TaskBar store subscriptions, rAF-throttled hover tooltip, removed custom smooth-wheel scroll.

## [0.4.4] - 2026-04-22
### Changed
- Timeline perf: scoped TaskBar store subscriptions, rAF-throttled hover tooltip, removed custom smooth-wheel scroll.

## [0.4.3] - 2026-04-22
### Added
- Task-media garbage collection: images are now removed from Storage and `public.task_media` when they are deleted from a task description or when the parent task is deleted (previously they leaked).
- `DELETE /functions/v1/task-media/:id` endpoint for the media owner or workspace admin.

### Fixed
- Auto `location.reload()` when the browser hits `Failed to fetch dynamically imported module` — tabs opened before a deploy no longer break when they lazy-load a now-rotated chunk (guarded against reload loops via a 10-second cooldown).


### Changed
- Timeline milestones now render as project-colored chips with the title (max 2 per cell + +N overflow), and the milestone lane now has a localized Milestones label.

## [0.4.2] - 2026-04-22
### Changed
- No documented changes.

## [0.4.1] - 2026-04-22
### Changed
- No documented changes.

## [0.4.0] - 2026-04-22
### Added
- Account deletion with a 30-day grace period, data export, and the new tabbed Account Settings layout (Profile / Preferences / Data).

## [0.3.85] - 2026-04-21
### Changed
- No documented changes.

## [0.3.84] - 2026-04-19
### Changed
- No documented changes.

## [0.3.83] - 2026-04-14
### Changed
- No documented changes.

## [0.3.82] - 2026-04-12
### Changed
- No documented changes.

## [0.3.81] - 2026-04-06
### Changed
- No documented changes.

## [0.3.80] - 2026-04-04
### Changed
- No documented changes.

## [0.3.79] - 2026-04-04
### Changed
- No documented changes.

## [0.3.78] - 2026-04-04
### Changed
- No documented changes.

## [0.3.77] - 2026-04-03
### Changed
- No documented changes.

## [0.3.76] - 2026-04-03
### Changed
- No documented changes.

## [0.3.75] - 2026-04-03
### Changed
- No documented changes.

## [0.3.74] - 2026-04-03
### Changed
- No documented changes.

## [0.3.73] - 2026-04-03
### Changed
- No documented changes.

## [0.3.72] - 2026-04-03
### Changed
- No documented changes.

## [0.3.71] - 2026-04-03
### Changed
- No documented changes.

## [0.3.70] - 2026-04-03
### Changed
- No documented changes.

## [0.3.69] - 2026-04-03
### Changed
- Enable transaction tracing in GlitchTip (tracesSampleRate 20%)

## [0.3.68] - 2026-04-03
### Changed
- No documented changes.

## [0.3.67] - 2026-04-01
### Changed
- No documented changes.

## [0.3.66] - 2026-04-01
### Changed
- No documented changes.

## [0.3.65] - 2026-03-31
### Changed
- No documented changes.

## [0.3.64] - 2026-03-31
### Changed
- No documented changes.

## [0.3.63] - 2026-03-31
### Changed
- No documented changes.

## [0.3.62] - 2026-03-31
### Changed
- No documented changes.

## [0.3.61] - 2026-03-31
### Changed
- No documented changes.

## [0.3.60] - 2026-03-31
### Changed
- No documented changes.

## [0.3.59] - 2026-03-31
### Changed
- No documented changes.

## [0.3.58] - 2026-03-30
### Changed
- No documented changes.

## [0.3.57] - 2026-03-30
### Changed
- No documented changes.

## [0.3.56] - 2026-03-30
### Fixed
- Fixed task image uploads for files whose names contain Cyrillic or other non-Latin characters.

## [0.3.55] - 2026-03-30
### Changed
- [internal] Moved task comment image storage from Postgres to Supabase Storage with backward compatibility for legacy attachments.

## [0.3.54] - 2026-03-27
### Changed
- No documented changes.

## [0.3.53] - 2026-03-23
### Changed
- No documented changes.

## [0.3.52] - 2026-03-23
### Changed
- No documented changes.

## [0.3.51] - 2026-03-23
### Added
- Added ability to manage group members from Groups tab

## [0.3.50] - 2026-03-23
### Fixed
- Fixed group deletion error in Team section

## [0.3.49] - 2026-03-23
### Fixed
- Fixed group deletion error in Team section

## [0.3.48] - 2026-03-20
### Changed
- Fixed task loading for large timeline ranges: the gateway no longer fails long `tasks` requests with 502 responses.

## [0.3.47] - 2026-03-20
### Changed
- Timeline holiday data now loads more reliably through a backend proxy, and drag scrolling is smoother on long ranges.

## [0.3.46] - 2026-03-20
### Changed
- Improved planner timeline period controls with a smoother month label and a date picker.

## [0.3.45] - 2026-03-19
### Changed
- No documented changes.

## [0.3.44] - 2026-03-18
### Changed
- Morning Daily brief and its disable toggle; profile photo upload and member avatars on the timeline; split current and past project tasks; fixes for timeline, comments, and repeat tasks, including change-scope selection and correct relative series shifting.

## [0.3.43] - 2026-03-17
### Changed
- No documented changes.

## [0.3.42] - 2026-03-16
### Changed
- No documented changes.

## [0.3.41] - 2026-03-16
### Fixed
- Opening a task in the timeline from the members page now clears stale selection and scrolls the target card into view.

## [0.3.40] - 2026-03-16
### Changed
- Milestone dialog now uses the same project search and picker as task forms.

## [0.3.39] - 2026-03-16
### Changed
- Redeploy to testing server

## [0.3.38] - 2026-03-16
### Changed
- Fixed square overlay mask on avatar in mobile timeline view

## [0.3.37] - 2026-03-16
### Changed
- Fixed square overlay mask on avatar in mobile timeline view

## [0.3.36] - 2026-03-16
### Changed
- Profile photo upload; member avatars on timeline; daily brief toggle in account settings

## [0.3.35] - 2026-03-16
### Changed
- Member avatars on timeline now load on page open without requiring a task to be opened first

## [0.3.34] - 2026-03-16
### Changed
- Fixed initials overlay on photos; avatar updates on timeline without page reload

## [0.3.33] - 2026-03-16
### Changed
- Fixed profile photo display; improved initials overlay strip on avatars

## [0.3.32] - 2026-03-16
### Changed
- Profile photo upload; member monograms and avatars on timeline

## [0.3.31] - 2026-03-16
### Changed
- No documented changes.

## [0.3.30] - 2026-03-16
### Changed
- No documented changes.

## [0.3.29] - 2026-03-16
### Changed
- Fixed daily brief toggle labels missing Russian translations

## [0.3.28] - 2026-03-16
### Changed
- Fixed migration 0058 registration in Liquibase changelog

## [0.3.27] - 2026-03-16
### Added
- Added option to disable daily task brief in account settings

## [0.3.26] - 2026-03-15
### Changed
- Added a morning Daily brief and fixed timeline sidebar resizing plus comment loading with live counters.

## [0.3.25] - 2026-03-15
### Changed
- No documented changes.

## [0.3.24] - 2026-03-15
### Changed
- Added a morning Daily brief with urgent tasks and upcoming milestones that appears after 9 AM and does not reopen again the same day.
- Fixed timeline left sidebar resizing so the people column can be dragged again and the chosen width is preserved.
- Fixed comment loading and live counters so task threads open without author lookup errors and comment updates stay in sync across clients.

## [0.3.23] - 2026-03-15
### Changed
- No documented changes.

## [0.3.22] - 2026-03-14
### Changed
- No documented changes.

## [0.3.21] - 2026-03-14
### Changed
- No documented changes.

## [0.3.20] - 2026-03-13
### Changed
- No documented changes.

## [0.3.19] - 2026-03-13
### Changed
- No documented changes.

## [0.3.18] - 2026-03-12
### Changed
- No documented changes.

## [0.3.17] - 2026-03-12
### Changed
- No documented changes.

## [0.3.16] - 2026-03-12
### Changed
- No documented changes.

## [0.3.15] - 2026-03-12
### Changed
- No documented changes.

## [0.3.14] - 2026-03-12
### Changed
- No documented changes.

## [0.3.13] - 2026-03-12
### Changed
- No documented changes.

## [0.3.12] - 2026-03-11
### Changed
- Fixed comment count loading in team task previews: large task_comments queries are now batched, live sync no longer hits 502, and the card no longer shows a false 0 before the real count arrives.

## [0.3.11] - 2026-03-11
### Changed
- Fixed notification delete button localization, preserved timeline sidebar width across locale changes, and added comment counts to team task previews.

## [0.3.10] - 2026-03-11
### Changed
- Added a bulk 'Delete all' action to notifications so task notifications can be removed directly from the dropdown in one step.

## [0.3.9] - 2026-03-11
### Changed
- Fixed the comment mention popup inside the task detail modal so the member list can be scrolled and selected again without the modal layer blocking interactions.

## [0.3.8] - 2026-03-11
### Changed
- New tasks now default to no project. A project is preselected only when task creation is opened from an explicit project context such as a project row.

## [0.3.7] - 2026-03-11
### Changed
- Improved the comment mention picker so it scrolls, candidate clicks insert mentions reliably, and hovered members are highlighted.

## [0.3.6] - 2026-03-11
### Changed
- Fixed: the comment mention popup now renders through a portal and no longer drifts inside dialogs, and @mention notifications are no longer mislabeled as task assignments.

## [0.3.5] - 2026-03-11
### Changed
- Fixed: the comment mention popup now opens next to the @ button or caret and allows scrolling through the full member list.

## [0.3.4] - 2026-03-11
### Changed
- Fixed: the comment @mention picker opens next to the caret again and stays visible inside the viewport.

## [0.3.3] - 2026-03-11
### Changed
- Fixed comment @mention: the user picker now opens when typing @ inside contenteditable wrapper nodes, with workspace member names and monograms.

## [0.3.2] - 2026-03-11
### Changed
- Fixed comment @mention popup: clicking the toolbar button now shows a visible workspace member list with names and monograms.

## [0.3.1] - 2026-03-11
### Changed
- Comment @mention now shows all workspace members, not only task assignees.

## [0.3.0] - 2026-03-11
### Changed
- Planner comments: live-synced timeline counters and a more compact comment editor.
- Release pipeline: deploy-remote and release now support an explicit NEXT_VERSION so minor releases can be shipped without bypassing the scripts.
- Comments: the editor no longer shows a separate label above the input and now opens as a single line, expanding automatically while typing.
- Planner: timeline comment counters now update immediately after comment create or delete and catch up via live sync without a page reload.

## [0.2.98] - 2026-03-11
### Added
- Task comments: editor with @mentions, notifications, and a timeline counter.

## [0.2.97] - 2026-03-09
### Changed
- The login screen now serves the correct favicon immediately for light and dark browser themes.

## [0.2.96] - 2026-03-09
### Fixed
- Favicons now follow the browser color scheme: the light icon is used in light mode, the dark icon in dark mode, including the login screen.

## [0.2.95] - 2026-03-09
### Fixed
- Favicon assets are now synchronized across the public site and login screen: fallback icons, edge proxy routes, and the Keycloak theme favicon were updated.

## [0.2.94] - 2026-03-09
### Changed
- Public branding assets refreshed: the site now uses the updated favicon and public images.

## [0.2.93] - 2026-03-09
### Changed
- No documented changes.

## [0.2.92] - 2026-03-08
### Security
- PostgreSQL port (54322) rebound from `0.0.0.0` to `127.0.0.1` — external internet access closed.

## [0.2.91] - 2026-03-08
### Changed
- Backup service: dump integrity validation via `pg_restore --list` and non-zero file size check after `pg_dump`.
- Edge functions (admin, invite): DB/infrastructure error codes corrected from 400 to 500.
- Admin edge function: added error handling in `Promise.all` for profiles, members, tasks, owners queries.
- Caddy: added `Strict-Transport-Security` header (HSTS, max-age=1 year) for motio.nikog.net.

## [0.2.90] - 2026-03-08
### Changed
- No documented changes.

## [0.2.89] - 2026-03-07
### Changed
- Workspace settings: the General and Workflow top tabs now use the shared project tab style.

## [0.2.88] - 2026-03-07
### Changed
- No documented changes.

## [0.2.87] - 2026-03-07
### Changed
- Planner: removed the experimental timeline task title shifting so labels render again in their original static layout.

## [0.2.86] - 2026-03-07
### Changed
- Planner: long timeline task titles now stay within the visible segment and do not drift deeper into the bar after shifting.

## [0.2.85] - 2026-03-07
### Changed
- Planner: minimal shifted task titles now reach the visible boundary correctly and remain readable.

## [0.2.84] - 2026-03-07
### Changed
- Planner: long timeline task titles stop shifting inside the bar once they reach the visible boundary.

## [0.2.83] - 2026-03-07
### Changed
- Planner: long timeline tasks now show the remaining title in a compact two-line mode instead of truncating too early.

## [0.2.82] - 2026-03-07
### Changed
- Planner: timeline task labels now stay in place when the title is already visible, and the project name remains in the default layout.

## [0.2.81] - 2026-03-07
### Changed
- Planner: timeline label shifting now applies only to genuinely long tasks, while short partially clipped tasks keep their default label position.

## [0.2.80] - 2026-03-07
### Changed
- Planner: long timeline tasks now shift their label into the visible segment and hide secondary info when space is tight.

## [0.2.79] - 2026-03-07
### Changed
- Team: aligned width and internal layout of Active/Disabled/History controls in the access sidebar.

## [0.2.78] - 2026-03-07
### Changed
- Team: moved Active/Disabled/History access views and search into the left sidebar.

## [0.2.77] - 2026-03-07
### Changed
- No documented changes.

## [0.2.76] - 2026-03-07
### Changed
- No documented changes.

## [0.2.75] - 2026-03-07
### Changed
- No documented changes.

## [0.2.74] - 2026-03-07
### Changed
- No documented changes.

## [0.2.73] - 2026-03-07
### Changed
- No documented changes.

## [0.2.72] - 2026-03-06
### Changed
- No documented changes.

## [0.2.71] - 2026-03-06
### Changed
- No documented changes.

## [0.2.70] - 2026-03-06
### Added
- Landing: refreshed homepage design with animated demo blocks, updated sections, and expanded Russian localization copy.

### Fixed
- Keycloak: increased spacing between cards on 'Account already exists', made the back-to-other-sign-in action explicit, and aligned the warning block with Motio styling.

## [0.2.69] - 2026-03-06
### Fixed
- Fixed Keycloak 'Account already exists' screen: action buttons no longer merge and text is compact; 'Return to Home' is now placed above the footer signature.

## [0.2.68] - 2026-03-06
### Changed
- Styled Keycloak 'Account already exists' linking screens to match Motio and added a return-to-home action on login pages.

## [0.2.67] - 2026-03-06
### Fixed
- Fixed assignee picker ordering while popover is open: no jump or auto-scroll until it closes.
- Removed duplicate assignment notifications when creating recurring task series.

## [0.2.66] - 2026-03-06
### Changed
- No documented changes.

## [0.2.65] - 2026-03-06
### Changed
- No documented changes.

## [0.2.64] - 2026-03-05
### Changed
- No documented changes.

## [0.2.63] - 2026-03-05
### Changed
- No documented changes.

## [0.2.62] - 2026-03-05
### Changed
- No documented changes.

## [0.2.61] - 2026-03-05
### Changed
- No documented changes.

## [0.2.60] - 2026-03-05
### Fixed
- Fixed dashboard crash on /app/dashboard caused by a missing Settings import ('Settings is not defined').

## [0.2.59] - 2026-03-05
### Changed
- No documented changes.

## [0.2.58] - 2026-03-03
### Changed
- No documented changes.

## [0.2.57] - 2026-03-03
### Changed
- No documented changes.

## [0.2.56] - 2026-03-03
### Changed
- No documented changes.

## [0.2.55] - 2026-03-03
### Changed
- No documented changes.

## [0.2.54] - 2026-03-02
### Changed
- No documented changes.

## [0.2.53] - 2026-03-02
### Changed
- No documented changes.

## [0.2.52] - 2026-03-02
### Changed
- No documented changes.

## [0.2.51] - 2026-03-02
### Changed
- No documented changes.

## [0.2.50] - 2026-03-02
### Changed
- No documented changes.

## [0.2.49] - 2026-03-01
### Changed
- No documented changes.

## [0.2.48] - 2026-03-01
### Changed
- No documented changes.

## [0.2.47] - 2026-03-01
### Changed
- No documented changes.

## [0.2.46] - 2026-03-01
### Changed
- No documented changes.

## [0.2.45] - 2026-03-01
### Changed
- No documented changes.

## [0.2.44] - 2026-03-01
### Changed
- No documented changes.

## [0.2.43] - 2026-03-01
### Changed
- No documented changes.

## [0.2.42] - 2026-03-01
### Changed
- No documented changes.

## [0.2.41] - 2026-03-01
### Changed
- No documented changes.

## [0.2.40] - 2026-03-01
### Changed
- No documented changes.

## [0.2.39] - 2026-03-01
### Changed
- No documented changes.

## [0.2.38] - 2026-03-01
### Changed
- No documented changes.

## [0.2.37] - 2026-03-01
### Changed
- No documented changes.

## [0.2.36] - 2026-03-01
### Changed
- No documented changes.

## [0.2.35] - 2026-03-01
### Changed
- No documented changes.

## [0.2.34] - 2026-03-01
### Changed
- No documented changes.

## [0.2.33] - 2026-03-01
### Changed
- No documented changes.

## [0.2.32] - 2026-03-01
### Changed
- No documented changes.

## [0.2.31] - 2026-03-01
### Changed
- No documented changes.

## [0.2.30] - 2026-03-01
### Changed
- No documented changes.

## [0.2.29] - 2026-03-01
### Changed
- No documented changes.

## [0.2.28] - 2026-03-01
### Changed
- No documented changes.

## [0.2.27] - 2026-03-01
### Changed
- No documented changes.

## [0.2.26] - 2026-03-01
### Changed
- No documented changes.

## [0.2.25] - 2026-03-01
### Changed
- No documented changes.

## [0.2.24] - 2026-03-01
### Changed
- No documented changes.

## [0.2.23] - 2026-02-26
### Changed
- No documented changes.

## [0.2.22] - 2026-02-26
### Changed
- No documented changes.

## [0.2.21] - 2026-02-26
### Changed
- No documented changes.

## [0.2.20] - 2026-02-25
### Changed
- No documented changes.

## [0.2.19] - 2026-02-25
### Changed
- No documented changes.

## [0.2.18] - 2026-02-25
### Changed
- Rebranding: project and user-facing surfaces were renamed to Motio (updated page titles, auth/account branding, and Keycloak/email display name).

## [0.2.17] - 2026-02-25
### Changed
- User-facing release logs were refreshed with detailed change notes for versions `0.2.15` and `0.2.16`.

## [0.2.16] - 2026-02-25
### Changed
- Planner: deduplicated repeat/project query rules between task create/edit flows so filtering and validation behavior stays consistent and covered by tests.

## [0.2.15] - 2026-02-25
### Changed
- Planner: moved Supabase requests from member/task UI components into store actions so UI flows use one scenario layer with predictable sync/error handling.

## [0.2.14] - 2026-02-24
### Fixed
- Timeline: milestone lane (between header dates and user rows) now supports milestone creation via double-click on a date cell.

## [0.2.13] - 2026-02-24
### Fixed
- Timeline: user row cells now show task-only context actions; milestone creation was removed from row cells, and row clicks no longer trigger milestone selection/edit.

## [0.2.12] - 2026-02-24
### Changed
- Timeline: double-click on a user row cell now always creates a task (date milestones no longer hijack the action). Deploy: edge functions are force-recreated on release to clear stale deno cache and import errors.

## [0.2.11] - 2026-02-24
### Changed
- Planner refactor: heavy timeline/projects/members logic moved to selectors; task create and edit now share a single rule set for project filtering and repeat validation.

## [0.2.10] - 2026-02-24
### Changed
- UI: removed status color indicators across the app (filters, tables, task detail cards, task tooltip/context menu). Statuses are now shown as text/emoji only.

## [0.2.9] - 2026-02-24
### Fixed
- Timeline day/week: on dates with multiple milestones, right-click no longer routes to task creation; it now opens a context menu with Create milestone action.

## [0.2.8] - 2026-02-24
### Changed
- Timeline day/week: milestone creation moved from double-click to right-click on date (Create milestone context action), including dates that already have milestones.

## [0.2.7] - 2026-02-24
### Fixed
- Timeline day/week: date hover and click now show milestone info and a milestone chooser; when multiple milestones exist on a date, clicking the day/dot opens a picker instead of a random milestone.


### Changed
- Deploy: infra/releases.log now stores a short release summary so logs clearly show what changed in each release.

## [0.2.6] - 2026-02-24
### Changed
- No documented changes.

## [0.2.5] - 2026-02-24
### Changed
- No documented changes.

## [0.2.4] - 2026-02-24
### Changed
- No documented changes.

## [0.2.3] - 2026-02-24
### Changed
- No documented changes.

## [0.2.2] - 2026-02-24
### Changed
- No documented changes.

## [0.2.1] - 2026-02-24
### Changed
- No documented changes.

## [0.1.83] - 2026-02-20
### Changed
- Dashboard: increased default legend display limits (more columns/rows and denser layout). More categories are now shown before collapsing into hidden items.

## [0.1.82] - 2026-02-20
### Fixed
- Dashboard: charts are no longer simplified on page reload by legend adaptation. Only legend items are compacted now (with a hidden-items indicator), while chart data is always rendered in full.

## [0.1.81] - 2026-02-20
### Fixed
- Dashboard: fixed a regression where chart legends could disappear entirely for certain widget sizes; legend now always renders when data exists, and "Other" aggregation is applied only when there is enough room.

## [0.1.80] - 2026-02-20
### Changed
- Dashboard: added widget grouping by task type (Task types); updated RPC aggregations so charts and KPI metrics are correctly computed by type without regressions for existing groupings.


### Fixed
- Timeline: added project info to task hover tooltip. Dashboard: fixed legend overlapping charts when widget height is small (adaptive legend compaction/limits and chart min-height tuning).
- Dashboard: legend is now dynamically bounded by available widget space; overflow categories are automatically grouped into "Other" so the legend never covers the chart even in very narrow/short widgets.

## [0.1.79] - 2026-02-20
### Changed
- No documented changes.

## [0.1.78] - 2026-02-20
### Changed
- No documented changes.

## [0.1.77] - 2026-02-20
### Changed
- No documented changes.

## [0.1.76] - 2026-02-20
### Changed
- No documented changes.

## [0.1.75] - 2026-02-20
### Changed
- No documented changes.

## [0.1.74] - 2026-02-20
### Changed
- No documented changes.

## [0.1.73] - 2026-02-20
### Changed
- No documented changes.

## [0.1.72] - 2026-02-20
### Changed
- Infra: added moderate PostgreSQL tuning in compose (max_connections/shared_buffers/effective_cache_size/work_mem/maintenance_work_mem/max_wal_size) configurable via environment variables.

## [0.1.71] - 2026-02-20
### Fixed
- Task deletion latency reduced: client-side optimistic delete with rollback on failure was added, and realtime delete events now apply immediately even during timeline scrolling.

## [0.1.70] - 2026-02-20
### Changed
- Planner: added live task/milestone sync via Supabase Realtime with buffered batched updates, interaction-aware apply deferral during timeline scroll, and focus reconcile for reload-free updates without jitter.

## [0.1.69] - 2026-02-20
### Fixed
- Timeline: fixed current-day indicator refresh after long idle tab sessions. The 'today' highlight now updates automatically on tab return and after midnight without page reload.

## [0.1.68] - 2026-02-19
### Fixed
- Fixed subtask visibility in task details modal: existing subtasks now load and display automatically on open.

## [0.1.67] - 2026-02-19
### Fixed
- Subtasks fixed: added RU translations for new labels, added subtask deletion in task details and in create-task dialog, and persisted subtasks on task creation.

## [0.1.66] - 2026-02-19
### Added
- Added task subtasks in task details: collapsed-by-default block, ‘Add subtask’ action, and checkbox completion with strikethrough that does not affect parent task status.

## [0.1.65] - 2026-02-19
### Changed
- No documented changes.

## [0.1.64] - 2026-02-19
### Changed
- No documented changes.

## [0.1.63] - 2026-02-19
### Changed
- No documented changes.

## [0.1.62] - 2026-02-19
### Changed
- No documented changes.

## [0.1.61] - 2026-02-19
### Changed
- Invites now create/link an account for emails that have never signed in: once setup is completed from email, the user can immediately accept the invite and access the workspace.
- Auth flow now includes a durable `redirect` mechanism for invite links so users return to `/invite/:token` after Keycloak sign-in instead of losing context.
- Removed remaining `RESEND` dependencies from dev `.env` generation; SMTP defaults are now neutral and branded as `Motio - Timeline Planner`.
- Updated product branding (`Motio - Timeline Planner`) in app metadata, realm configs, and SMTP sender naming.
- Added an ownership notice with a `nikog.net` link at the bottom of Account settings.
- Added automatic Keycloak realm branding/email-theme enforcement and customized `execute-actions` invite email copy.

## [0.1.60] - 2026-02-19
### Changed
- Invite delivery was switched from Resend to Keycloak email (`execute-actions-email`) with redirect to the invite link.
- Removed invite-function dependency on `RESEND_API_KEY`/`RESEND_FROM` and `INVITE_REQUIRE_EMAIL_DELIVERY` environment variables.

## [0.1.59] - 2026-02-19
### Fixed
- In Members -> Access, duplicate invite status cards were removed and the fallback invite-link block is no longer shown; the UI now displays a single final result message.
- Invite function now enforces email delivery checks (enabled by default in production): if email delivery fails, the operation returns an error instead of reporting a false success.

## [0.1.58] - 2026-02-19
### Fixed
- In calendar mode, clicking a date now reliably triggers the same top timeline date highlight animation when switching to week view.
- “Go to task” now performs an extra horizontal timeline scroll to the exact task so it consistently lands in view.

## [0.1.57] - 2026-02-19
### Changed
- The timeline Today button is now more readable (contrast/shadow/position) and appears immediately once the current day leaves the visible range.
- In calendar mode, clicking a milestone now opens the weekly timeline and animates the selected date highlight.
- Milestone modal on the timeline now allows date editing when updating an existing milestone.

## [0.1.56] - 2026-02-19
### Changed
- When approaching timeline edges, the date window now expands again, allowing continuous scrolling to past/future beyond the two-month viewport.
- deploy-remote no longer runs firewall hardening by default; run it explicitly with RUN_FIREWALL_HARDEN=1.

## [0.1.55] - 2026-02-19
### Fixed
- Removed timeline jitter on scroll stop: date re-anchoring now runs only near range edges and with a minimum shift threshold.

## [0.1.54] - 2026-02-19
### Changed
- Reduced task jitter when timeline scrolling stops: anchor date sync is now threshold-based instead of recalculating on every tiny pan shift.

### Fixed
- Fixed production realtime WebSocket setup: Realtime now uses the supabase_admin DB role, and the standard production deploy now starts/updates realtime together with the gateway.
- Removed websocket `431` failures for signed-in users: the gateway no longer forwards browser cookies to Realtime on `/realtime/v1`.

## [0.1.53] - 2026-02-19
### Fixed
- Fixed realtime backend routing: added Supabase Realtime service and /realtime/v1 proxying through the gateway so notification WebSocket connections work reliably.

## [0.1.52] - 2026-02-19
### Fixed
- Fixed realtime WebSocket console errors: added proper /realtime/v1 reverse-proxy routing in Caddy so notifications work without repeated reconnect failures.
- Removed task jitter when horizontal timeline scrolling stops: stabilized date-range shift compensation when updating the focused date.

## [0.1.51] - 2026-02-19
### Changed
- Task assignment notifications now arrive without page reload: added realtime subscription with a safe polling fallback during network issues.
- Improved timeline performance: reduced unnecessary rerenders during scrolling and double-click task creation, noticeably lowering UI latency while working with tasks.

## [0.1.50] - 2026-02-19
### Changed
- No documented changes.

## [0.1.49] - 2026-02-19
### Changed
- No documented changes.

## [0.1.48] - 2026-02-19
### Changed
- No documented changes.

## [0.1.47] - 2026-02-19
### Changed
- No documented changes.

## [0.1.46] - 2026-02-18
### Changed
- No documented changes.

## [0.1.45] - 2026-02-18
### Changed
- Dashboard mobile: disabled text/chart selection and long-press/right-click context menus; widget creation is now available only via the Widget button; added visual long-press feedback for drag enablement and a widget delete button in the edit dialog.

## [0.1.44] - 2026-02-18
### Changed
- Dashboard mobile: increased minimum chart widget height on xs/sm and constrained legend with top-N + ‘more’ to keep charts visible; task repeats UI labels were updated (‘Until date’, ‘Count’), helper hints were added, and repeat generation in task edit is now triggered on save (OK/Save) with full RU/EN localization.

## [0.1.43] - 2026-02-18
### Fixed
- Dashboard: widget drag on touch now requires long-press; fixed legend overlapping charts on iPhone/iPad; restored assignee list scrolling in timeline task edit.

## [0.1.42] - 2026-02-18
### Fixed
- Fixed chart legend rendering on mobile devices: legend is now forced below the chart, constrained in height with scrolling, and no longer overlaps the chart area.

## [0.1.41] - 2026-02-18
### Changed
- Implemented Motion dashboard adaptation for different screen formats: added deterministic responsive breakpoints/grid, stable layout normalization across breakpoints, and profile-aware widget/legend rendering for phone/tablet/laptop/desktop/wall.

## [0.1.40] - 2026-02-17
### Changed
- Reworked color ordering in the “Pastel sky” and “Pastel dawn” palettes so colors differ more clearly within each palette for faster series recognition on charts.

## [0.1.39] - 2026-02-17
### Changed
- Reworked pastel dashboard palettes to use multi-hue pastel colors (instead of many close shades of one hue) for clearer series distinction.
- Expanded dashboard chart palettes with more distinct neighboring colors and updated palette preview in widget settings.
- Enabled milestone date editing in the create/edit dialog inside Projects → Milestones.
- Added Current/Past milestone split in Projects → Milestones with persisted tab selection and proper filtering.

## [0.1.38] - 2026-02-17
### Changed
- Added Milestones subtab in Projects with search, grouping, and milestone management

## [0.1.37] - 2026-02-16
### Changed
- Added per-user timeline sidebar width resizing with persisted preference

## [0.1.36] - 2026-02-16
### Changed
- Made timeline sidebar width adaptive and improved rendering for long user names

## [0.1.35] - 2026-02-16
### Changed
- Stabilized adaptive chart legend layout, added a show/hide legend toggle in widget settings, and improved project list scrolling in task project pickers.

## [0.1.34] - 2026-02-16
### Fixed
- Fixed project search behavior in task creation: the typed filter is now visible and the localized no-results message is displayed correctly.

## [0.1.33] - 2026-02-16
### Changed
- Added keyboard quick search for projects in the project picker when creating a task.

## [0.1.32] - 2026-02-16
### Changed
- No documented changes.

## [0.1.31] - 2026-02-16
### Changed
- On the timeline, the current day is now shifted left: 2 previous days are shown and more space is reserved for upcoming dates.


### Fixed
- In task creation, assignees already selected are now shown at the top of the assignee list.

## [0.1.30] - 2026-02-16
### Fixed
- Improved assignee selection when creating timeline tasks: you can now unassign any assignee, keep a task unassigned, and select multiple co-assignees.

## [0.1.29] - 2026-02-14
### Fixed
- Improved timeline load speed: primary data appears faster, while task counters and tracked projects load in the background.

## [0.1.28] - 2026-02-14
### Fixed
- Fixed edge compression: app assets are now served compressed for faster loading.

## [0.1.27] - 2026-02-14
### Fixed
- Improved first-load performance: enabled compression and lazy-loaded sections as you open them.

## [0.1.26] - 2026-02-14
### Fixed
- Improved timeline loading and task counts performance for large workspaces.

## [0.1.25] - 2026-02-14
### Security
- Hardened Keycloak security: external access now requires HTTPS.

## [0.1.24] - 2026-02-14
### Fixed
- Reduced brief 502 errors during releases: the API gateway and edge proxy now reload gracefully without hard restarts.

## [0.1.23] - 2026-02-14
### Fixed
- Stabilized sign-in: reduced oauth2-proxy cookie session size to avoid overflow and login issues in some browsers.

## [0.1.22] - 2026-02-14
### Fixed
- Improved login page load speed: Keycloak static assets now keep correct cache headers so browsers can cache them properly.

## [0.1.21] - 2026-02-14
### Security
- Tightened API CORS rules: only trusted origins are allowed and `Access-Control-Allow-Credentials` was removed to prevent cross-site reads from untrusted domains.

## [0.1.20] - 2026-02-14
### Security
- Deploy now automatically checks and, if needed, syncs the Keycloak OIDC client secret with production settings, preventing login breakage after Keycloak re-creation.

## [0.1.19] - 2026-02-14
### Security
- Hardened authentication security: rotated default OIDC secrets and added a deployment guard to block dev/default secrets.

## [0.1.18] - 2026-02-14
### Changed
- No documented changes.

## [0.1.17] - 2026-02-14
### Fixed
- Fixed pie-chart legend labels so technical/internal keys are no longer shown; the aggregated item is always rendered as `Other`.
- Added background horizontal grid lines to `Line chart` and `Area chart` widgets to match the bar chart visual grid.

## [0.1.16] - 2026-02-13
### Changed
- Dashboard chart widgets now adapt chart/legend layout to the actual widget size and screen resolution, including ultrawide displays.

## [0.1.15] - 2026-02-13
### Fixed
- Standardized Russian weekday abbreviations across calendar views to the exact format: `Пн`, `Вт`, `Ср`, `Чт`, `Пт`, `Сб`, `Вс`.

## [0.1.14] - 2026-02-13
### Added
- Added project edit opening by double-click in `Projects -> Projects`.

### Changed
- Timeline month names and weekday labels now follow the active interface language (Russian/English).
- In the `Milestones` widget (`List` style), items are now filled adaptively based on actual card size and viewer screen resolution, showing the maximum that fits.

### Fixed
- Improved dialog accessibility by adding required descriptions, removing runtime warnings and improving screen-reader behavior.
- Refined Keycloak routing so `/realms/master`, `/realms/timeline`, and `/admin/master/console` automatically open the correct login/console pages.

## [0.1.13] - 2026-02-13
### Fixed
- Stabilized loading of unique task counters in `Timeline` and `Members`, so values are shown correctly and without post-update errors.

## [0.1.12] - 2026-02-13
### Changed
- In Timeline, the left-side member counters now show unique task counts without duplicate recurring series.
- In `Members -> Tasks`, member counters now come pre-aggregated in the correct format, without a brief “all tasks” intermediate value.

## [0.1.11] - 2026-02-13
### Added
- Added a new task repeat option: `Biweekly (every 2 weeks)`, available in both Russian and English UI.

### Changed
- In timeline task creation, long project names in the `Project` field now stay on a single line and are neatly truncated.
- Removed the intermediate welcome screen from the login flow: regular sign-in now redirects directly to Keycloak.

### Fixed
- The repeating-task (`Repeat`) icon now has a consistent fixed size across timeline task cards.
- Workspace invite reaction toasts (accepted/declined) no longer appear long after the fact; only fresh new reactions are shown.

## [0.1.10] - 2026-02-13
### Fixed
- Mouse-wheel scrolling works again in the `Customer` dropdown while creating/editing a project.
- Action buttons in recurring-task delete dialogs are now responsive and no longer clip in small modal layouts.
- When editing a recurring task, the `Repeat` section now auto-fills the current series settings (frequency and occurrence count) instead of showing an empty state.
- Updated edge cache headers for Keycloak resources to reduce stale/broken cached styles on the admin login page.

## [0.1.9] - 2026-02-13
### Changed
- No documented changes.

## [0.1.8] - 2026-02-13
### Changed
- Improved authentication and login page speed: Keycloak production now uses theme/static caching.
- Reduced post-login delay: removed duplicate startup requests for profile/roles/workspaces during session initialization.
- Removed external Google Fonts loading from the app so login and first render no longer depend on a third-party CDN.

## [0.1.7] - 2026-02-13
### Fixed
- Finalized edge settings for the auth page: compression and caching of Keycloak resources now apply correctly on production.

## [0.1.6] - 2026-02-13
### Changed
- Improved authentication page load speed: Keycloak static resources are now compressed at the edge and cached by the browser.

### Fixed
- Fixed the “Latest changes” modal: it now shows only the current release block without pulling older versions.

## [0.1.5] - 2026-02-13
### Fixed
- In English UI, widget creation now fully translates `Type` and `Period`, including all option values inside those selectors.
- In widget advanced filters, all rule parts are translated (fields, operators, and rule-group match modes).
- The “latest changes” modal now hides technical sections and shows only user-facing product updates.

## [0.1.4] - 2026-02-13
### Changed
- Updated dashboard widget creation UI: fields inside the modal no longer clip at the edges, and focus/content render fully.
- Improved dashboard grid behavior: widgets can no longer overlap during drag/resize.
- `Members -> Tasks` now remembers user list preferences: `A-Z / Z-A` sorting and `grouped / ungrouped` mode.
- In timeline calendar mode, date selection animation now highlights only the selected date instead of the full column.

### Added
- Added milestone creation on timeline by double-clicking a date (in day header and milestone row).
- If multiple milestones share the same date, timeline shows all dots and tooltip displays the full list for that day.
- Added app version in account settings: a small clickable version label at the bottom opens a modal with latest changes.

### Fixed
- Extended interface localization (including widget creation and timeline task form/details) so key fields and actions are no longer left in English.
- Fixed dashboard grid collision: a small widget can no longer be placed on top of a large one (strict no-overlap during drag/resize).
- Fixed version display: the version shown in UI now always matches the deployed release.

## [0.1.0] - 2026-02-13
### Added
- Introduced baseline release versioning with `VERSION`.
- Added project-level changelog file (`CHANGELOG.md`).
- Added deployment release log file (`infra/releases.log`).
- Added automatic deployment log append in `infra/scripts/prod-compose.sh`.
