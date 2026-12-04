import {config} from './data.js';
import {alertKind, alertTitle, soundEnabled} from './feedback.js';
import nursePortrait from './assets/nurse-portrait.jpg';
import {sampleCourses} from './catalog-examples.js';
import {coursePhoto} from './listing-photos.js';
import {faq, guides, prcPrograms} from './content.js';
import {faqChat} from './faq-chat.js';
import {premiumPromotion} from './membership.js';
import {dateLabel, manilaDate, safeUrl, ticketCategories} from './model.js';
import {swipeDeck} from './swipe.js';
import {action, badge, checkbox, credentials, emailField, empty, external, field, heading, html, nav, select, stateLabel, submit} from './ui.js';

export function home(member) {
  const employerLink = member?.role === 'employer' ? 'employer' : 'signup?role=employer';
  return `<section class="public-landing">
    <div class="landing-intro"><div class="landing-copy">
      <h1 tabindex="-1">Sync your skills.<br>Build your future.</h1>
      <p>Build a nursing CV, share it with a tap, and discover job and training opportunities in one place.</p>
      <div class="actions">${nav('jobs', 'Find a job')}${nav(employerLink, 'Hire a nurse', 'outline')}</div>
    </div><img class="landing-photo" src="${nursePortrait}" alt="Nurse in blue scrubs holding a stethoscope" fetchpriority="high" decoding="async"></div>
    <section class="landing-search" aria-labelledby="landing-search-title"><h2 id="landing-search-title">Find nursing jobs</h2>
      <form class="landing-search-form" data-form="find-jobs">
        ${field('search', 'Role, employer, or city', '', {type: 'search', placeholder: 'e.g. Staff nurse or Cebu', max: 120})}
        ${select('market', 'Work location', [['', 'All locations'], 'Philippines', 'International'])}
        ${submit('Search jobs')}
      </form>
    </section>
    ${!member ? premiumPromotion() : ''}
    <nav class="landing-tools" aria-label="Career tools">
    ${[
      ['cv', 'CV Creator', 'Create a professional nursing CV and download it as a PDF.'],
      ['nfc', 'My NFC Card', 'Give employers one link to your latest CV by QR code or NFC card.'],
      ['cpd', 'CPD Finder', 'Find training opportunities and review their accreditation details.'],
    ].map(([route, title, description]) => `<a class="card feature" href="#${route}"><h2>${title}</h2><p>${description}</p></a>`).join('')}
    </nav>
  </section>${member ? '' : `<section class="card callout landing-callout"><div><h2>Your nursing career workspace</h2><p>Sign in to keep your profile, saved CV, and applications with you across devices.</p></div>
  <div class="actions">${nav('signup', 'Sign up')}${nav('login', 'Log in', 'secondary')}</div></section>`}`;
}

export function accessPage(page, parameters, ready, recovery) {
  const signup = page === 'signup';
  const forgot = page === 'forgot';
  const verify = page === 'verify';
  const reset = page === 'reset';
  const next = parameters.get('next') ?? '';
  const suffix = next ? '?next=' + encodeURIComponent(next) : '';
  const role = parameters.get('role') === 'employer' ? 'employer' : 'nurse';
  const title = {signup: 'Create an account', login: 'Log in', forgot: 'Forgot password', verify: 'Resend verification', reset: 'Set a new password'}[page];
  if (reset && !recovery) {
    return heading(title) + `<section class="card narrow"><p>Open the password reset email to set a new password.</p>${nav('forgot', 'Request reset link')}</section>`;
  }
  return heading(title) + `<section class="card narrow">
    ${ready ? '' : '<p class="notice">Connect the Supabase project to enable account access.</p>'}
    <form data-form="${page}" data-next="${html(next)}">
      ${signup ? `${select('role', 'Account type', [['nurse', 'Nurse'], ['employer', 'Employer']], role)}
      ${field('name', 'Full name', '', {required: true, max: 150, autocomplete: 'name'})}` : ''}
      ${reset ? '' : emailField()}
      ${forgot || verify ? '' : signup || reset ? `${credentials('new-password', 'Password (at least 12 characters)')}`
        : credentials()}
      ${signup ? `<p class="muted">By signing up you agree to the <a href="#terms">Terms of Service</a> and acknowledge the <a href="#privacy">Privacy Policy</a>.</p>` : ''}
      ${submit(forgot ? 'Send reset link' : verify ? 'Resend verification email' : title, !ready)}
    </form>
    <div class="link-list">
      ${page === 'login' ? `<a href="#forgot">Forgot password?</a><a href="#verify">Resend verification</a><a href="#signup${suffix}">Create an account</a>`
        : `<a href="#login${suffix}">Back to log in</a>`}
    </div>
  </section>`;
}

export function faqPage() {
  return heading('Frequently asked questions', '', nav('contact', 'Contact us', 'secondary'))
    + faqChat()
    + `<section class="card faq">${faq.map(([question, answer], index) => `<details>
      <summary>${html(question)}</summary><p>${html(answer)}</p>
      ${index === faq.length - 1 ? `<p><a href="#contact">Contact Us</a>${config.supportEmail ? ` · <a href="mailto:${html(config.supportEmail)}">${html(config.supportEmail)}</a>` : ''}</p>` : ''}
    </details>`).join('')}</section>`;
}

export function careerPage() {
  return heading('Career Hub', 'Practical guidance for applications, interviews, referrals, and your next nursing role.')
    + `<div class="work-grid">${guides.map(([title, content], index) => `<article class="card"><h2>${html(title)}</h2>
      <p>${html(content)}</p>${index === 3 ? nav('contact?topic=Referral%20request', 'Request referral assistance') : ''}
    </article>`).join('')}</div>`;
}

export function contactPage(member, tickets, parameters, ready) {
  const topic = parameters.get('topic');
  return heading('Contact Us', 'Get help with your account, website, NFC card, or employer and recruitment questions.')
    + `<div class="work-grid"><section class="card">
      <h2>${topic === 'Report a problem' ? 'Report a problem' : 'Send an inquiry'}</h2>
      ${!ready ? '<p class="notice">The contact form is available when the cloud project is connected.</p>' : ''}
      <form data-form="ticket">
        ${member && !member.suspended ? '' : emailField('', 'Contact email', 'contact_email')}
        ${select('topic', 'What can we help with?', ticketCategories, ticketCategories.includes(topic) ? topic : 'Account help')}
        ${field('title', 'Subject', '', {max: 160, required: true})}
        ${field('details', 'Message', '', {type: 'textarea', max: 4000, required: true})}
        ${submit('Send to support', !ready)}
      </form>
    </section><section class="card"><h2>Support</h2>
      ${config.supportEmail ? `<p><a href="mailto:${html(config.supportEmail)}">${html(config.supportEmail)}</a></p>` : ''}
      <div class="link-list"><a href="#faq">Read the FAQ</a><a href="#contact?topic=Report%20a%20problem">Report a problem</a>
      ${config.social ? external(config.social, 'NURSYNC on social media') : ''}</div>
      ${member && !member.suspended ? `<h2 class="spaced">Your requests</h2>${tickets.length ? tickets.map((ticket) => `<article class="row">
        <h3>${html(ticket.subject)}</h3><p>${badge(stateLabel(ticket.status))} · ${dateLabel(ticket.created_at)}</p>
        ${ticket.reply ? `<p class="prose">${html(ticket.reply)}</p>` : ''}
      </article>`).join('') : empty('You have no open or past requests.')}` : ''}
    </section></div>`;
}

export function legalPage(page) {
  const privacy = page === 'privacy';
  const url = privacy ? config.privacy : config.terms;
  const title = privacy ? 'Privacy Policy' : 'Terms of Service';
  if (url) return heading(title) + `<section class="card"><p>${external(url, 'Read the ' + title)}</p></section>`;
  return heading(title) + `<article class="card legal">
    <p class="notice">Draft for the NURSYNC team’s review.</p>
    ${privacy ? `<h2>Information you provide</h2><p>NURSYNC uses account and career information to operate the profile, CV, applications, and support services.
      Account holders can edit their information and manage CV visibility from Settings.</p>
      <h2>Sharing</h2><p>Anyone with an enabled CV link can see the information shown in the shared preview. Employers can view applications to their own vacancies.
      Applying shares your verified email and any CV copy you choose to attach. A saved application retains that copy.</p>
      <h2>Your choices</h2><p>You can disable public CV access, revoke a card link, withdraw an active application, or delete your account.
      Contact NURSYNC for assistance with access, correction, or erasure requests.</p>`
      : `<h2>Using NURSYNC</h2><p>Use accurate information and share only content you have permission to distribute. Employers are responsible for accurate postings and for handling applicant information appropriately.</p>
      <h2>Jobs and CPD</h2><p>Employers decide on hiring. Confirm a program’s CPD accreditation in PRC CPDAS and its registration requirements with the provider.</p>`}
    <a href="#contact">Contact NURSYNC</a>
  </article>`;
}

export function cpdList(list, {search = '', mode = '', savedOnly = false, nurse = false} = {}) {
  const samples = !savedOnly && !list.length;
  const query = search.toLowerCase();
  const courses = (samples ? sampleCourses : list).filter((course) => [course.title, course.provider, course.venue, course.description]
    .join(' ').toLowerCase().includes(query)
    && (!mode || course.mode === mode));
  const intro = samples ? '<p class="notice cpd-sample-note">Sample programs offer no registration or CPD credit.</p>' : '';
  return intro + (courses.length ? `<div class="catalog-grid">${courses.map((course) => cpdCard(course, samples, savedOnly, nurse)).join('')}</div>`
    : empty(savedOnly ? (list.length ? 'No saved programs match your search.' : 'You have no saved CPD programs.')
      : samples ? 'No sample programs match your search.' : 'No CPD listings match your search.'));
}

function cpdCard(course, sample, canRemove = false, canSchedule = false) {
  const registration = safeUrl(course.registration_url);
  const past = !sample && (course.end_date || course.start_date) < manilaDate();
  const dates = [course.start_date, course.end_date].filter(Boolean).map((date) => dateLabel(date)).join(' – ');
  return `<article class="card listing catalog-card">
    ${coursePhoto(course.title)}<div class="catalog-card-body"><h2>${html(course.title)}</h2><p>${html(course.provider)}</p>
      <div class="chips">${sample ? badge('Sample program') : ''}${badge(course.kind)}${badge(course.mode)}
        ${!sample && course.units != null ? badge(course.units + ' CPD units') : ''}${past ? badge('Past program') : ''}</div>
      ${sample ? `<p>${html(course.duration)}</p><p>${html(course.description)}</p>`
        : `<p>${dates} · ${html(course.fee)}</p>
          ${course.venue ? `<p>${html(course.venue)}</p>` : ''}
          ${course.schedule ? `<p>${html(course.schedule)}</p>` : ''}
          ${course.description ? `<p>${html(course.description)}</p>` : ''}
          <p>${course.source_listing ? '' : 'Accreditation reference '}${html(course.accreditation)}</p>`}
      ${!sample && (registration || canRemove || canSchedule) ? `<div class="actions catalog-card-action">
        ${registration ? external(registration, course.source_listing || past ? 'View program source' : 'Register with provider') : ''}
        ${canRemove ? action('remove-saved-cpd', 'Remove from saved', course.id, 'outline') : ''}
        ${canSchedule ? nav('calendar?course=' + encodeURIComponent(course.id), 'Add to calendar', 'outline') : ''}
      </div>` : ''}
    </div>
  </article>`;
}

export function cpdSwipePage(list, saved, reviewed) {
  return swipeDeck({
    title: 'Swipe CPD', noun: 'program', entries: list, samples: sampleCourses, saved, reviewed,
    browseLink: nav('cpd', 'Browse programs', 'outline'),
    savedLink: nav('cpd?list=saved', 'View saved programs', 'secondary'),
    renderCard: (course, sample) => cpdCard(course, sample),
  });
}

export function cpdPage(list, ready, {nurse, savedOnly}) {
  const links = savedOnly ? nav('cpd', 'Browse programs', 'outline')
    : nav('cpd-swipe', 'Swipe programs') + (nurse ? nav('cpd?list=saved', 'Saved programs', 'outline') : '');
  const title = savedOnly ? 'Saved CPD Programs' : 'CPD Finder';
  return `<div class="cpd-catalog">
    <div class="catalog-banner cpd-banner">${heading(title, 'Find nursing seminars, webinars, and training.',
      `<div class="actions cpd-view-links">${links}</div>`)}</div>
    <section class="card cpd-tools"><p>Verify accreditation and units in ${external(prcPrograms, 'PRC CPDAS')} before registering.</p>
      ${ready ? '' : '<p class="notice">Published CPD listings require a connected cloud project.</p>'}
      <form class="filters" data-filter="cpd">${field('search', 'Search programs', '', {type: 'search', placeholder: 'Title, provider, or venue'})}
        ${select('mode', 'Delivery format', [['', 'Any format'], 'Online', 'In person', 'Hybrid', 'See provider'])}</form>
    </section><div id="cpd-results">${cpdList(list, {savedOnly, nurse})}</div>
  </div>`;
}

export function alertsPage(notifications, params) {
  const categories = [['', 'All categories'], ['application', 'Applications'], ['interview', 'Interviews'], ['calendar', 'Calendar reminders']];
  const category = params.get('category') ?? '';
  const unread = params.get('status') === 'unread';
  const search = (params.get('search') ?? '').slice(0, 120);
  const categoryOf = (entry) => ['declined','hired'].includes(alertKind(entry)) ? 'application' : alertKind(entry);
  const rows = notifications.filter((entry) => (!unread || !entry.read) && (!category || categoryOf(entry) === category)
    && [entry.message, entry.detail].join(' ').toLowerCase().includes(search.toLowerCase()));
  const opened = params.get('open');
  if (opened) rows.sort((a,b) => Number(b.id === opened) - Number(a.id === opened));
  const page = Math.min(Math.max(1, Number.parseInt(params.get('page'), 10) || 1), Math.max(1, Math.ceil(rows.length / 20)));
  const link = (number) => 'alerts?' + new URLSearchParams({page: String(number), search, category, status: unread ? 'unread' : ''});
  return heading('Notifications', '', `<div class="actions">${nav('settings', 'Preferences', 'outline')}
    ${notifications.some((entry) => !entry.read) ? action('read-all-alerts', 'Mark all as read') : ''}</div>`)
    + `<form class="card career-toolbar" data-form="view-filters">
      ${field('search', 'Search notifications', search, {type: 'search', max: 120})}
      ${select('category', 'Notification category', categories, category)}${select('status', 'Read status', [['', 'All'], ['unread', 'Unread']], unread ? 'unread' : '')}
      ${submit('Apply filters')}</form>`
    + (rows.length ? rows.slice((page - 1) * 20, page * 20).map((entry) => {
      const kind = categoryOf(entry);
      const decision = alertKind(entry);
      return `<section class="card notification-row">
        <div><h2><button type="button" class="notification-title" data-action="open-alert" data-id="${html(decision + '/' + entry.id)}">
          ${decision === 'declined' ? '<span class="notification-declined" aria-hidden="true">×</span> ' : ''}${alertTitle(entry)}</button></h2>
          <p>${html(entry.message)} ${entry.read ? '' : badge('New')}</p>
          ${entry.detail ? `<p class="prose">${html(entry.detail)}</p>` : ''}<p class="muted">${dateLabel(entry.created_at, true)}</p></div>
        <div class="actions notification-actions">${kind === 'calendar' ? nav('calendar?view=agenda', 'View calendar', 'outline')
          : nav(kind === 'interview' ? 'applications?status=interview' : 'applications', 'View applications', 'outline')}
          ${entry.read ? '<span class="notification-read">Read</span>' : action('read-alert', 'Mark as read', entry.id)}
          ${action('dismiss-alert', 'Delete notification', entry.id, 'outline')}</div></section>`;
    }).join('') : empty(notifications.length ? 'No notifications match these filters.' : 'You’re all caught up.'))
    + `<div class="actions">${page > 1 ? nav(link(page - 1), 'Previous page', 'outline') : ''}
      ${rows.length > page * 20 ? nav(link(page + 1), 'Next page', 'outline') : ''}</div>`;
}

export function settingsPage(member, user, cv) {
  return heading('Account Settings', 'Manage your personal details, password, notifications, and CV privacy.')
    + `<div class="work-grid">
    ${member.suspended ? '<p class="notice public-preview">This account is suspended. Contact support for account assistance.</p>' : `
    <section class="card"><h2>Personal information</h2><p>Signed in as ${html(user.email)}</p>
      ${nav('profile', 'Edit profile details', 'secondary')}
      ${member.role === 'nurse' ? `<h2 class="spaced">Notifications</h2><form data-form="preferences">
        ${checkbox('notify', 'Show in-app updates for application status changes', member.notify_applications)}
        <p class="muted">Interview invitations always appear in your notifications.</p>${submit('Save preferences')}
        ${action('toggle-sounds',soundEnabled() ? 'Turn sounds off' : 'Turn sounds on','','outline')}
      </form>` : ''}</section>
    <section class="card"><h2>Change password</h2><form data-form="password">
      ${field('current', 'Current password', '', {type: 'password', max: 128, required: true, autocomplete: 'current-password'})}
      ${credentials('new-password', 'New password (at least 12 characters)')}${submit('Change password')}
    </form></section>
    ${cv ? `<section class="card"><h2>CV and NFC privacy</h2><p>CV visibility ${badge(cv.visible ? 'Anyone with the link' : 'Private')}</p>
      <p>NFC card ${badge(cv.card_id ? 'Linked' : 'No active link')}</p>${nav('nfc', 'Manage sharing and card', 'secondary')}</section>` : ''}`}
    <section class="card"><h2>Privacy and terms</h2><div class="link-list"><a href="#privacy">Privacy Policy</a><a href="#terms">Terms of Service</a>
      <a href="#contact?topic=Privacy">Contact support about privacy</a></div></section>
    ${member.role !== 'admin' ? `<section class="card"><h2>Delete account</h2><p>Deleting your account permanently removes your profile, CV and its links, and your account’s applications or job listings.</p>
    <form data-form="delete-account">${credentials()}${checkbox('confirm', 'I understand and want to delete my account', false)}
      <button class="button danger" type="submit">Delete account</button></form></section>` : ''}
    </div>`;
}
