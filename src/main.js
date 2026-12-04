import './style.css';
import brandMark from './assets/nursync-mark.png';
import wordmark from './assets/nursync-wordmark.png';
import {adminPage} from './admin.js';
import {askFAQ} from './faq-chat.js';
import {alertKind, alertTitle, celebrateHire, playSound, setSound, soundEnabled, unlockSound} from './feedback.js';
import {jobEditorPage, jobEditorPreview, jobListingsPage, listingEditorData, listingPayload} from './job-listing.js';
import {cardOrder, hasPlus, membershipPage, premiumLink, purchaseAdmin, reviewCardOrder, showCardReceipt} from './membership.js';
import {deliveryPin, mountDeliveryMap} from './delivery-map.js';
import {activityPage, calendarPage, dashboardPage, exportCalendarEvent, insightsPage, scheduledEvents} from './career-workspace.js';
import {clearOtpCallback, cloud, config, otpCallback, requireCloud, result, rpc, table} from './data.js';
import {liveView, pageBindings} from './live.js';
import {browserUrl, cvFromProfile, isToken, manilaDate, matchExternalJobs, matchJobs, profileFieldsFromCV, safeUrl} from './model.js';
import {accessPage, alertsPage, careerPage, contactPage, cpdList, cpdPage, cpdSwipePage, faqPage, home, legalPage, settingsPage} from './public-pages.js';
import {applicationDecisionMessages, applicationsPage, employerPage, externalJobRecord, jobCards, jobLeadCards, jobPage, jobsPage, joobleCards, matchesPage, profilePage, swipePage} from './recruitment.js';
import {cvDocument, cvPage, downloadCV, nfcPage, nfcPreview, readCV, renderQR} from './resume.js';
import {empty, gate, heading, html, nav, submit, values} from './ui.js';

const root = document.getElementById('app');
const status = document.getElementById('status');
const appPath = location.pathname;
const cloudReady = Boolean(cloud);
const currentUrl = new URL(location.href);
const hasShare = currentUrl.searchParams.has('cv') || currentUrl.searchParams.has('card');
const authPages = new Set(['login', 'signup', 'forgot', 'verify', 'reset', 'confirm-email']);
const routes = new Set([
  'home', 'jobs', 'job', 'cv', 'nfc', 'cpd', 'career', 'faq', 'contact', 'login', 'signup', 'forgot', 'verify', 'reset',
  'privacy', 'terms', 'profile', 'settings', 'matching', 'swipe', 'cpd-swipe', 'applications', 'alerts', 'employer', 'admin', 'confirm-email',
  'calendar', 'activity', 'insights', 'job-editor', 'job-listings', 'recruitment-calendar', 'subscription', 'purchases',
]);
const swipeRoutes = new Set(['swipe', 'cpd-swipe']);
const decisionDrafts = new WeakMap();
const jobEditors = new WeakMap();
const cvPhotoUploads = new WeakMap();
const primary = [
  ['home', 'Home'], ['jobs', 'Find Jobs'], ['cv', 'CV Creator'], ['nfc', 'My NFC Card'],
  ['cpd', 'CPD Finder'], ['career', 'Career Hub'], ['faq', 'FAQ'], ['contact', 'Contact Us'],
];

const state = {
  session: null,
  sidebarMode: '',
  member: null,
  draft: null,
  profileTransfer: null,
  recovery: false,
  renderId: 0,
  jobs: [],
  viewedJobs: new Set(),
  jobLeads: [],
  jooble: null,
  tracked: null,
  careerEvents: [],
  unreadAlerts: 0,
  recentAlerts: [],
  cpd: [],
  saved: [],
  swipeReviewed: new Set(),
  cpdReviewed: new Set(),
  cv: null,
  profile: null,
  cardOperation: null,
  authBusy: false,
  edited: false,
  pending: 0,
  rendering: false,
  refreshQueued: false,
  view: null,
};
let toastTimer;
let headerAlertTimer;
let knownAlerts = null;
let headerAlert = null;
const workspaceLive = cloud && !hasShare ? liveView(cloud, requestRefresh, 30000) : null;

function notify(message, failure = false) {
  clearTimeout(toastTimer);
  status.textContent = message;
  status.classList.toggle('failure', failure);
  if (!failure && ['CV saved.','Application submitted.','NFC card link activated.'].includes(message)) playSound(true);
  toastTimer = setTimeout(() => { status.textContent = ''; }, failure ? 9000 : 5500);
}

function route() {
  const [name, query] = location.hash.slice(1).split('?');
  return [routes.has(name) ? name : 'home', new URLSearchParams(query)];
}

function go(page) {
  const candidate = page.split('?')[0];
  const target = routes.has(candidate) ? page : 'home';
  if (location.hash === '#' + target) void render();
  else location.hash = target;
}

function escapePage(page, resultId) {
  if (resultId !== state.renderId || route()[0] !== page) return false;
  return true;
}

function workspaceLinks(member) {
  const role = member?.role;
  if (!role) return [];
  return [
    ...(member.suspended ? [] : [
      ...(role === 'nurse' ? [['swipe', 'Swipe Jobs'], ['matching', 'Job Matching'], ['applications', 'Applications'],
        ['calendar', 'Calendar'], ['insights', 'Career Insights'], ['activity', 'Recent Activity'], ['alerts', 'Notifications'], ['subscription','Subscription']] : []),
      ...(role === 'employer' ? [['employer', 'Employer Dashboard'], ['job-listings', 'My Job Listings'], ['recruitment-calendar', 'Recruitment Calendar']] : []),
      ...(role === 'admin' ? [['admin', 'Admin Dashboard'], ['purchases','Subscription and card requests']] : []),
      ['profile', 'My Profile'],
    ]),
    ['settings', 'Settings'],
  ];
}

const logo = `<img class="brand-mark" src="${brandMark}" alt=""><img class="brand-wordmark" src="${wordmark}" alt="">`;
const brand = `<a class="brand" href="#home" aria-label="NURSYNC home">${logo}</a>`;

function playIntro() {
  if ((location.hash && location.hash !== '#home') || otpCallback() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    if (sessionStorage.getItem('nursync-intro-seen')) return;
    sessionStorage.setItem('nursync-intro-seen', 'true');
  } catch {
    // The intro can still play when browser storage is blocked.
  }
  const intro = document.createElement('div');
  intro.className = 'brand-intro';
  intro.setAttribute('aria-hidden', 'true');
  intro.innerHTML = `<div class="brand-intro-logo">${logo}</div>`;
  document.body.append(intro);
  intro.addEventListener('animationend', (event) => {
    if (event.target === intro) intro.remove();
  });
  const loadTimeout = setTimeout(() => intro.remove(), 4000);
  Promise.all(Array.from(intro.querySelectorAll('img'), (image) => image.decode())).then(() => {
    clearTimeout(loadTimeout);
    if (!intro.isConnected) return;
    intro.classList.add('intro-ready');
    setTimeout(() => intro.remove(), 3500);
  }, () => {
    clearTimeout(loadTimeout);
    intro.remove();
  });
}

function navigation(links, page) {
  return links.map(([id, label]) => `<a href="#${id}"${page === id ? ' aria-current="page"' : ''}>${label}</a>`).join('');
}

function notificationBell() {
  const label = `Open notifications, ${state.unreadAlerts} unread`;
  const icon = `<span aria-hidden="true">🔔</span>${state.unreadAlerts ? `<span class="unread-count">${state.unreadAlerts > 99 ? '99+' : state.unreadAlerts}</span>` : ''}`;
  return `<details class="notification-preview"><summary class="button outline notification-link" aria-label="${label}">${icon}</summary>
    <div class="card notification-preview-panel"><h2>Unread notifications</h2>
      ${state.recentAlerts.length ? `<ul class="career-list">${state.recentAlerts.map((entry) =>
        `<li><button class="notification-title" type="button" data-action="open-alert" data-id="${html(alertKind(entry) + '/' + entry.id)}">${html(entry.message)}</button></li>`).join('')}</ul>`
        : '<p class="muted">You’re all caught up.</p>'}${nav('alerts', 'View all notifications', 'outline')}</div>
    </details><a class="button outline notification-link notification-mobile" href="#alerts" aria-label="${label}">${icon}</a>`;
}

function headerAlertMarkup() {
  return headerAlert ? `<div class="card header-alert" role="status">
    <button class="button secondary" type="button" data-action="open-alert" data-id="${html(alertKind(headerAlert) + '/' + headerAlert.id)}">${alertTitle(headerAlert)}</button></div>` : '';
}

function receiveAlerts(entries) {
  const previous = knownAlerts;
  knownAlerts = previous ?? new Set();
  const latest = entries.find((entry) => entry.id && !knownAlerts.has(entry.id));
  entries.forEach((entry) => { if (entry.id) knownAlerts.add(entry.id); });
  if (!previous || !latest) return;
  headerAlert = latest;
  root.querySelector('.header-alert')?.remove();
  root.querySelector('.topbar')?.insertAdjacentHTML('beforeend', headerAlertMarkup());
  playSound();
  clearTimeout(headerAlertTimer);
  headerAlertTimer = setTimeout(() => {
    headerAlert = null;
    root.querySelector('.header-alert')?.remove();
  }, 6500);
}

function shell(page, content) {
  const personal = workspaceLinks(state.member);
  const layout = !state.session ? 'public-shell' : state.member?.role === 'nurse' ? 'nurse-shell' : '';
  const sidebarOpen = !!state.session && Boolean(state.sidebarMode);
  const nurse = state.member?.role === 'nurse' && !state.member.suspended;
  const dashboard = nurse && page === 'home';
  const desktopAuth = state.session ? '<button type="button" class="button outline" data-action="logout">Log out</button>'
    : `${nav('login', 'Log in', 'outline desktop-login')}${nav('signup', 'Sign up')}`;
  const mobileItems = state.session ? [...primary, ...personal] : [...primary, ['login', 'Log in']];
  root.innerHTML = `<div class="app-shell ${layout}">
    <aside id="desktop-sidebar" class="sidebar"${sidebarOpen ? '' : ' hidden'}>
      <nav aria-label="Main navigation">${navigation(primary, page)}</nav>
      ${personal.length ? `<nav class="workspace-nav" aria-label="Account navigation">${navigation(personal, page)}</nav>` : ''}
      <div class="sidebar-footer">Sync Your Skills.<br>Build Your Future.</div>
    </aside>
    <div class="workspace">
      <header class="topbar"><div class="topbar-leading">
        ${state.session ? `<button class="button outline sidebar-toggle" type="button" data-action="sidebar" aria-label="${sidebarOpen ? 'Close sidebar' : 'Open sidebar'}" aria-expanded="${sidebarOpen}" aria-controls="desktop-sidebar"><span aria-hidden="true"></span></button>` : ''}
        <div class="mobile-brand">${brand}</div></div>
        ${nurse ? `<form class="career-top-search" data-form="find-jobs" role="search">
          <input name="search" type="search" maxlength="120" aria-label="Search nursing jobs" placeholder="Search nursing jobs">
          ${submit('Search')}</form>`
          : `<span class="workspace-label">${state.member ? html({nurse: 'Nurse workspace', employer: 'Employer workspace', admin: 'Administration'}[state.member.role]) : 'Nursing career platform'}</span>`}
        <div class="actions top-actions">
          ${nurse ? premiumLink(state.member, 'premium-header-desktop') : ''}
          ${nurse ? notificationBell() : ''}
          ${desktopAuth}<button class="button outline menu-button" type="button" data-action="menu" aria-expanded="false" aria-controls="mobile-menu">Menu</button>
        </div>
        ${nurse && !swipeRoutes.has(page) ? `<div class="premium-header-mobile">${premiumLink(state.member)}</div>` : ''}
        ${layout === 'public-shell' ? `<nav class="public-nav" aria-label="Main navigation">${navigation(primary, page)}</nav>` : ''}
        <nav id="mobile-menu" aria-label="Mobile navigation" hidden>${navigation(mobileItems, page)}${nurse ? desktopAuth : ''}</nav>
        ${nurse ? headerAlertMarkup() : ''}
      </header>
      <main id="main" class="content${swipeRoutes.has(page) ? ' swipe-content' : page === 'cpd' ? ' cpd-content' : page === 'cv' ? ' cv-content' : page === 'jobs' ? ' jobs-content' : page === 'admin' ? ' admin-content' : dashboard || ['calendar', 'insights', 'job-editor', 'job-listings'].includes(page) ? ' career-content' : ''}" tabindex="-1">
        <div id="live-update" class="notice live-update" hidden>
          <span role="status">Updated records are available.</span>
          <button type="button" class="button outline" data-action="refresh-live">Refresh data</button>
        </div>
        ${content}
      </main>
      <footer><a href="#privacy">Privacy Policy</a><a href="#terms">Terms of Service</a><a href="#contact">Contact Us</a></footer>
      ${nurse ? `<nav class="career-bottom-nav" aria-label="Quick navigation">${navigation([
        ['home', 'Home'], ['jobs', 'Jobs'], ['cpd', 'Learn'], ['calendar', 'Calendar'], ['profile', 'Profile'],
      ], page)}</nav>` : ''}
    </div>
  </div>`;
}

function shareLinks(cv) {
  return {
    direct: browserUrl(config.publicOrigin, appPath, 'cv', cv.share_id),
    card: cv.card_id ? browserUrl(config.publicOrigin, appPath, 'card', cv.card_id) : '',
  };
}

function supportsCardTools(url) {
  return isSecureContext && typeof window.NDEFReader === 'function' && Boolean(safeUrl(url));
}

async function initializeShared() {
  const fromCard = currentUrl.searchParams.has('card');
  const token = currentUrl.searchParams.get(fromCard ? 'card' : 'cv');
  const robots = document.createElement('meta');
  robots.name = 'robots';
  robots.content = 'noindex, nofollow, noarchive';
  document.head.append(robots);
  root.innerHTML = '<main id="main" class="shared-page" aria-busy="true">Loading CV…</main>';
  let refreshing = false;
  let shown;
  async function refreshShared() {
    if (refreshing) return;
    refreshing = true;
    let cv;
    let issue = '';
    try {
      if (!cloudReady) issue = 'This deployment needs a connected cloud project to open CV links.';
      else if (isToken(token)) cv = await rpc('read_shared_cv', {token, from_card: fromCard});
    } catch {
      issue = 'The CV service is temporarily unavailable. The page will check again.';
    } finally {
      refreshing = false;
    }
    const content = cv ? cvDocument(cv) : heading('CV unavailable', html(issue || 'This CV is private, or this link has been revoked.'));
    if (content === shown) return;
    shown = content;
    document.title = cv ? `${cv.data.name} · NURSYNC CV` : 'CV unavailable · NURSYNC';
    root.innerHTML = `<main id="main" class="shared-page">
      <a class="brand" href="${html(appPath)}" aria-label="NURSYNC home">${logo}</a>
      ${content}
    </main>`;
  }
  await refreshShared();
  if (cloudReady && isToken(token)) liveView(cloud, () => void refreshShared(), 10000).watch([], true);
}

function my(tableName, key = 'id', columns = '*') {
  return result(table(tableName).select(columns).eq(key, state.session.user.id).maybeSingle());
}

async function jobsQuery() {
  const jobs = await result(table('jobs').select('*').eq('status', 'published').order('created_at', {ascending: false}));
  const today = manilaDate();
  return jobs.filter((job) => (!job.publish_at || Date.parse(job.publish_at) <= Date.now())
    && (!job.application_deadline || job.application_deadline >= today));
}
const employerJobsQuery = (id) => result(table('jobs').select('*').eq('employer_id', id).order('created_at', {ascending: false}));
async function employerAlertsQuery() {
  const response = await table('employer_application_alerts').select('*').eq('read', false).order('created_at', {ascending: false}).limit(12);
  return response.error?.code === 'PGRST205' ? [] : result(response);
}
async function jobLeadsQuery() {
  const response = await table('job_leads').select('*').order('id');
  return response.error?.code === 'PGRST205' ? [] : result(response);
}
const savedQuery = () => result(table('saved_jobs').select('job_id'));
function applicationsQuery(jobId) {
  const query = table('applications').select('*,jobs(title,company)').order('created_at', {ascending: false});
  return result(jobId ? query.eq('job_id', jobId) : query);
}
async function adminAccountsQuery() {
  const members = await result(table('members').select('*,profiles(name,data)').neq('role', 'admin').order('created_at', {ascending: false}));
  const nurseIds = members.filter(({role}) => role === 'nurse').map(({id}) => id);
  if (!nurseIds.length) return members;
  const response = await requireCloud().rpc('admin_nurse_names', {nurse_ids: nurseIds});
  if (response.error?.code === 'PGRST202') return members;
  const names = new Map((await result(response)).map(({id, name}) => [id, name]));
  return members.map((member) => ({...member, nurseName: names.get(member.id)}));
}

async function externalApplicationsQuery(keysOnly = false) {
  const query = table('external_job_applications').select(keysOnly ? 'listing_key' : '*');
  const response = await (keysOnly ? query : query.order('created_at', {ascending: false}));
  return response.error?.code === 'PGRST205' ? null : result(response);
}
const ownCV = () => my('cvs');
const purchaseRequests = () => careerRows('purchase_requests', 'created_at', 100);
const selectedCVPhoto = () => (Object.hasOwn(state.draft ?? {}, 'photoOverride') ? state.draft.photoOverride : state.cv?.photo_override) || state.profile?.photo;

async function careerRows(name, order, limit) {
  const response = await table(name).select('*').order(order, {ascending: name === 'career_events'}).limit(limit);
  return response.error?.code === 'PGRST205' ? [] : result(response);
}

async function syncCareerReminders() {
  const {error} = await requireCloud().rpc('sync_career_reminders');
  if (error && error.code !== 'PGRST202') throw new Error(error.message);
}

async function unreadNotifications() {
  const {data, count} = await table('notifications').select('id,message,category', {count: 'exact'})
    .eq('read', false).eq('dismissed', false).order('created_at', {ascending: false}).limit(3);
  return {total: count ?? data?.length ?? 0, recent: data ?? []};
}

async function careerOverview() {
  const [profile, cv, jobs, saved, applications, external, events, activity] = await Promise.all([
    my('profiles'), ownCV(), jobsQuery(), savedQuery(), applicationsQuery(), externalApplicationsQuery(true),
    careerRows('career_events', 'starts_at', 1000), careerRows('career_activity', 'created_at', 5),
  ]);
  return {profile, cv, saved, matches: matchJobs(jobs, profile), applications, external: external ?? [], events, activity};
}

async function fetchJooble() {
  try {
    const response = await fetch('/api/jooble', {signal: AbortSignal.timeout(6500)});
    if (!response.headers.get('content-type')?.includes('application/json')) return null;
    const feed = await response.json();
    return feed?.enabled && Array.isArray(feed.jobs) ? feed : null;
  } catch {
    return null;
  }
}

async function getPage(page, params, renderId) {
  const member = state.member;
  const allowed = (role) => member && !member.suspended && (!role || member.role === role);
  const accountGate = (title, role) => member
    ? heading(title) + empty(member.suspended ? 'Contact support for help accessing your account.' : `This page requires a ${role} account.`)
    : gate(title, `Log in${role ? ' as ' + (role === 'admin' ? 'an administrator' : 'a ' + role) : ''} to use this feature.`, page);

  const nurseHome = page === 'home' && allowed('nurse');
  if (page === 'home' && !nurseHome) return home(member);
  if (nurseHome || page === 'insights') {
    if (!allowed('nurse')) return accountGate('Career Insights', 'nurse');
    const [overview] = await Promise.all([careerOverview(), nurseHome ? syncCareerReminders() : null]);
    return nurseHome ? dashboardPage(overview, member) : insightsPage(overview);
  }
  if (page === 'activity') return allowed('nurse')
    ? activityPage(await careerRows('career_activity', 'created_at', 1000), params) : accountGate('Recent Activity', 'nurse');
  if (page === 'calendar') {
    if (!allowed('nurse')) return accountGate('Calendar', 'nurse');
    const courseId = params.get('course');
    const [personalEvents, applications, course] = await Promise.all([
      careerRows('career_events', 'starts_at', 1000), applicationsQuery(),
      isToken(courseId) ? result(table('cpd_listings').select('title,provider,venue,schedule,start_date,end_date,registration_url').eq('id', courseId).eq('published', true).maybeSingle()) : null,
      syncCareerReminders(),
    ]);
    const events = scheduledEvents(personalEvents, applications);
    if (escapePage(page, renderId)) state.careerEvents = events;
    return calendarPage(events, params, course);
  }
  if (page === 'faq') return faqPage();
  if (page === 'career') return careerPage();
  if (page === 'privacy' || page === 'terms') return legalPage(page);
  if (page === 'confirm-email') {
    const callback = otpCallback();
    const recovery = callback?.type === 'recovery';
    const title = recovery ? 'Continue to password reset' : 'Confirm your email';
    return heading(title) + `<section class="card narrow">${callback && cloudReady
      ? `<form data-form="confirm-email">${submit(title)}</form>`
      : `<p>Open the link in the email from NURSYNC.</p>${nav('verify', 'Resend verification email', 'secondary')}`}</section>`;
  }
  if (authPages.has(page)) {
    if (state.session && page !== 'reset') return heading('You’re signed in') + `<section class="card">${nav('settings', 'Account settings')}</section>`;
    return accessPage(page, params, cloudReady, state.recovery);
  }
  if (page === 'contact') {
    const tickets = allowed() ? await result(table('tickets').select('*').eq('member_id', state.session.user.id).order('created_at', {ascending: false})) : [];
    return contactPage(member, tickets, params, cloudReady);
  }
  if (page === 'cpd' || page === 'cpd-swipe') {
    const savedOnly = params.get('list') === 'saved' && page === 'cpd';
    const swiping = page === 'cpd-swipe';
    const nurse = allowed('nurse');
    if ((swiping || savedOnly) && !nurse) return accountGate(swiping ? 'Swipe CPD' : 'Saved CPD Programs', 'nurse');
    const [entries, bookmarks] = await Promise.all([
      cloudReady ? result(table('cpd_listings').select('*').eq('published', true).order('start_date')) : [],
      swiping || savedOnly ? result(table('saved_cpd').select('cpd_id')) : [],
    ]);
    const saved = bookmarks.map(({cpd_id}) => cpd_id);
    if (swiping) return cpdSwipePage(entries, saved, state.cpdReviewed);
    const visible = savedOnly ? entries.filter(({id}) => saved.includes(id)) : entries;
    if (escapePage(page, renderId)) state.cpd = visible;
    return cpdPage(visible, cloudReady, {nurse, savedOnly});
  }
  if (page === 'jobs') {
    const [jobs, saved, jooble, leads, trackedRows] = cloudReady
      ? await Promise.all([jobsQuery(), allowed('nurse') ? savedQuery() : [], fetchJooble(),
        jobLeadsQuery(), allowed('nurse') ? externalApplicationsQuery(true) : null]) : [[], [], null, [], null];
    const identifiers = saved.map((entry) => entry.job_id);
    const tracked = trackedRows && new Set(trackedRows.map(({listing_key}) => listing_key));
    if (escapePage(page, renderId)) Object.assign(state, {jobs, saved: identifiers, jooble, jobLeads: leads, tracked});
    return jobsPage(jobs, identifiers, allowed('nurse'), cloudReady, jooble, {
      leads, tracked,
      list: allowed('nurse') && params.get('list') === 'saved' ? 'saved' : 'all',
    });
  }
  if (page === 'swipe') {
    if (!allowed('nurse')) return accountGate('Swipe Jobs', 'nurse');
    const [jobs, saved] = await Promise.all([jobsQuery(), savedQuery()]);
    return swipePage(jobs, saved.map(({job_id}) => job_id), state.swipeReviewed);
  }
  if (page === 'job') {
    const id = params.get('id');
    if (!cloudReady || !isToken(id)) return jobPage(null);
    const [job, application, cv, saved] = await Promise.all([
      result(table('jobs').select('*').eq('id', id).maybeSingle()),
      allowed('nurse') ? result(table('applications').select('*').eq('job_id', id).maybeSingle()) : null,
      allowed('nurse') ? ownCV() : null,
      allowed('nurse') ? savedQuery() : [],
    ]);
    const identifiers = saved.map((entry) => entry.job_id);
    if (escapePage(page, renderId)) state.saved = identifiers;
    if (allowed('nurse') && job?.status === 'published' && !state.viewedJobs.has(id) && escapePage(page, renderId)) {
      state.viewedJobs.add(id);
      void rpc('record_job_view', {job:id}).catch(() => state.viewedJobs.delete(id));
    }
    const canReview = job && allowed('employer') && job.employer_id === member.id
      && member.employer_status === 'verified' && member.verified_organization === job.company;
    return jobPage(job, member, application, cv, identifiers.includes(id), canReview ? await applicationsQuery(id) : null);
  }
  if (page === 'cv') {
    if (member && !allowed('nurse')) return accountGate('CV Creator', 'nurse');
    const [cv, profile] = allowed('nurse') ? await Promise.all([ownCV(), my('profiles')]) : [null, null];
    const fallback = cvFromProfile(profile, state.session?.user.email);
    const display = state.draft?.document || (cv?.data.name ? cv : fallback);
    if (escapePage(page, renderId)) Object.assign(state, {cv, profile});
    return cvPage({...display, photo: selectedCVPhoto()}, allowed('nurse'), cloudReady, state.draft?.revision ?? cv?.revision, hasPlus(member));
  }
  if (page === 'nfc') {
    if (!allowed('nurse')) return accountGate('My NFC Card', 'nurse');
    const [saved, profile] = await Promise.all([ownCV(), my('profiles', 'id', 'photo')]);
    const cv = {...saved, profilePhoto: saved?.photo_override || profile?.photo};
    if (escapePage(page, renderId)) state.cv = cv;
    const urls = shareLinks(cv);
    return nfcPage(cv, urls, supportsCardTools(urls.card), hasPlus(member)) + cardOrder() + nav('subscription','View purchase requests','outline');
  }
  if (page === 'subscription') return allowed('nurse')
    ? membershipPage(member, await purchaseRequests()) : accountGate('Subscription','nurse');
  if (page === 'purchases') return allowed('admin')
    ? purchaseAdmin(await purchaseRequests()) : accountGate('Subscription and card requests','admin');
  if (page === 'settings') return member
    ? settingsPage(member, state.session.user, allowed('nurse') ? await ownCV() : null) : accountGate('Account Settings');
  if (page === 'profile') return allowed()
    ? profilePage(await my('profiles'), member, state.session.user.email) : accountGate('My Profile');
  if (page === 'matching') {
    if (!allowed('nurse')) return accountGate('Job Recommendations', 'nurse');
    const [jobs, profile, leads, jooble] = await Promise.all([jobsQuery(), my('profiles'), jobLeadsQuery(), fetchJooble()]);
    return matchesPage(matchJobs(jobs, profile), matchExternalJobs([
      ...leads.filter((lead) => !lead.deadline || lead.deadline >= manilaDate()), ...(jooble?.jobs ?? []),
    ], profile));
  }
  if (page === 'applications') return allowed('nurse')
    ? applicationsPage(...await Promise.all([applicationsQuery(), externalApplicationsQuery()]), params.get('status')) : accountGate('Applications', 'nurse');
  if (page === 'alerts') {
    if (!allowed('nurse')) return accountGate('Notifications', 'nurse');
    await syncCareerReminders();
    const notices = await result(table('notifications').select('*').order('created_at', {ascending: false}));
    return alertsPage(notices.filter(({dismissed}) => !dismissed), params);
  }
  if (page === 'employer') {
    if (!allowed('employer')) return accountGate('Employer Dashboard', 'employer');
    const [jobs, applications, alerts] = await Promise.all([
      employerJobsQuery(member.id), applicationsQuery(),
      employerAlertsQuery(),
    ]);
    return employerPage(member, jobs, applications, alerts);
  }
  if (page === 'recruitment-calendar') {
    if (!allowed('employer')) return accountGate('Recruitment Calendar', 'employer');
    const [jobs, applications] = await Promise.all([employerJobsQuery(member.id), applicationsQuery()]);
    const deadlines = jobs.filter((job) => job.application_deadline && !['archived','closed','declined'].includes(job.status))
      .map((job) => ({id:'deadline-' + job.id, job_id:job.id, title:job.title, category:'deadline',
        starts_at:job.application_deadline + 'T23:59:00+08:00', status:'scheduled'}));
    const interviews = scheduledEvents([], applications).map((event) => ({...event,
      job_id: applications.find((item) => 'interview-' + item.id === event.id)?.job_id}));
    const events = [...deadlines, ...interviews].sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    if (escapePage(page, renderId)) state.careerEvents = events;
    return calendarPage(events, params, null, true);
  }
  if (page === 'job-listings') {
    if (!allowed('employer')) return accountGate('My Job Listings', 'employer');
    const [jobs, drafts, applications] = await Promise.all([employerJobsQuery(member.id),
      result(table('job_listing_drafts').select('*').order('updated_at', {ascending: false})), applicationsQuery()]);
    return jobListingsPage(member, jobs, drafts, applications, params);
  }
  if (page === 'job-editor') {
    if (!allowed('employer')) return accountGate('Create a Job Listing', 'employer');
    if (member.employer_status !== 'verified') return heading('Create a Job Listing')
      + empty('Complete employer verification before creating a listing.') + nav('employer', 'Employer Dashboard');
    const id = isToken(params.get('id')) ? params.get('id') : crypto.randomUUID();
    const draft = await result(table('job_listing_drafts').select('*').eq('id', id).maybeSingle());
    const duplicate = draft ? null : params.get('duplicate');
    const target = draft ? draft.target_job : params.get('edit');
    const source = duplicate || target;
    const listing = isToken(source) ? await result(table('jobs').select('*').eq('id', source).eq('employer_id', member.id).maybeSingle()) : null;
    if (source && (!listing || listing.company !== member.verified_organization || (target && listing.status === 'archived'))) {
      return heading('Listing unavailable') + nav('job-listings', 'My Job Listings');
    }
    const data = draft?.data ?? (listing ? listingEditorData(listing) : {});
    if (!draft && listing?.listing_details?.pay_visibility === 'confidential') {
      const compensation = await result(table('job_listing_compensation').select('minimum_salary,maximum_salary').eq('job_id', listing.id).maybeSingle());
      if (compensation) Object.assign(data, compensation);
    }
    if (duplicate) Object.assign(data, {application_opens: '', application_deadline: '', publish_at: ''});
    if (escapePage(page, renderId)) {
      params.set('id', id);
      history.replaceState(null, '', '#job-editor?' + params);
      state.jobEditorData = data;
    }
    return jobEditorPage(member, {id, data}, target);
  }
  if (page === 'admin') {
    if (!allowed('admin')) return accountGate('Admin Dashboard', 'admin');
    return adminPage(...await Promise.all([
      adminAccountsQuery(),
      result(table('jobs').select('*').in('status', ['pending', 'published']).order('created_at', {ascending: false})),
      result(table('cpd_listings').select('*').order('start_date')),
      result(table('tickets').select('*').order('created_at', {ascending: false})),
    ]));
  }
}

function hasEdits() {
  return state.edited || (state.draft && route()[0] === 'cv');
}

function deferRefresh() {
  return state.pending || hasEdits() || document.querySelector('#main details[open]')
    || document.getElementById('desktop-sidebar')?.contains(document.activeElement)
    || document.getElementById('mobile-menu')?.getClientRects().length;
}

function showUpdate() {
  const banner = document.getElementById('live-update');
  if (banner) banner.hidden = false;
}

function requestRefresh(announced) {
  if (state.rendering || state.pending) {
    state.refreshQueued ||= announced;
    return;
  }
  if (deferRefresh()) {
    if (announced) {
      showUpdate();
      if (state.member?.role === 'nurse') {
        const memberId = state.member.id;
        void unreadNotifications().then(({recent}) => {
          if (state.member?.id === memberId) receiveAlerts(recent);
        }).catch(() => {});
      }
    }
    return;
  }
  void render({live: true, keepPosition: true});
}

function flushRefresh() {
  if (!state.refreshQueued || state.rendering || state.pending) return;
  state.refreshQueued = false;
  queueMicrotask(() => requestRefresh(true));
}

function animatePageEntry(main) {
  if (!main?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const groups = [
    '.card', '.career-snapshot', '.catalog-banner', '.swipe-header',
    '.landing-photo', '.landing-search', '.landing-copy > *', '.page-head h1', '.page-head p',
    '.page-head > .button', '.page-head > .actions', '#jooble-listings', '.notice', '.empty',
  ].join(', ');
  const visible = [...main.querySelectorAll(groups)].filter((item) => {
    if (item.parentElement.closest(groups)) return false;
    const {top, bottom, height} = item.getBoundingClientRect();
    return height > 0 && bottom > 0 && top < innerHeight + 120;
  });
  visible.forEach((item, index) => {
    item.animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'translateY(0)'}], {
      id: 'page-entry', duration: 260, delay: Math.min(index * 36, 144),
      easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards',
    });
  });
}

async function render({focus = false, keepPosition = false, live = false} = {}) {
  const id = ++state.renderId;
  const [page, params] = route();
  const y = keepPosition ? scrollY : 0;
  state.rendering = true;
  const main = document.getElementById('main');
  if (main && !live) main.setAttribute('aria-busy', 'true');
  else if (!main) shell(page, empty('Loading…'));
  try {
    const member = state.session ? await my('members') : null;
    if (id !== state.renderId) return;
    const previousMember = state.member;
    state.member = member;
    const content = await getPage(page, params, id);
    const notices = member?.role === 'nurse' && !member.suspended ? await unreadNotifications() : {total: 0, recent: []};
    if (id !== state.renderId) return;
    if (member?.role === 'nurse') receiveAlerts(notices.recent);
    workspaceLive?.watch(pageBindings(page, member));
    const view = [location.hash, member?.id, member?.role, member?.suspended, JSON.stringify(notices), content];
    if (live && state.view && view.every((entry, index) => entry === state.view[index])) return;
    const accessChanged = previousMember?.id !== member?.id || previousMember?.role !== member?.role
      || previousMember?.suspended !== member?.suspended;
    if (live && !accessChanged && deferRefresh()) {
      showUpdate();
      return;
    }
    const filters = live ? root.querySelector('form[data-filter]') : null;
    const filterValues = filters ? values(filters) : null;
    const faqChat = page === 'faq' && !accessChanged ? root.querySelector('.faq-chat') : null;
    const chatFocus = faqChat?.contains(document.activeElement) ? document.activeElement : null;
    state.view = view;
    state.unreadAlerts = notices.total;
    state.recentAlerts = notices.recent;
    state.edited = false;
    shell(page, content);
    if (faqChat) {
      root.querySelector('.faq-chat').replaceWith(faqChat);
      chatFocus?.focus({preventScroll: true});
    }
    const jobForm = root.querySelector('form[data-form="job-editor"]');
    if (jobForm) {
      jobEditors.set(jobForm, {step: 0, photo: state.jobEditorData.listing_photo || null, oldSalary: state.jobEditorData.old_salary || '',
        chain: Promise.resolve(), company: member.verified_organization, memberId: member.id});
      updateJobEditor(jobForm);
    }
    const transfer = state.profileTransfer;
    state.profileTransfer = null;
    if (page === 'profile' && member?.role === 'nurse' && transfer?.memberId === member.id) {
      const form = root.querySelector('form[data-form="profile"]');
      if (form) copyCareerDetails(form, transfer.fields, false);
    }
    const nextFilters = root.querySelector('form[data-filter]');
    if (nextFilters) {
      const defaults = page === 'jobs' ? {search: (params.get('search') ?? '').slice(0, 120), market: params.get('market') ?? ''} : {};
      for (const [name, value] of Object.entries(filterValues ?? defaults)) {
        if (nextFilters.elements[name]) nextFilters.elements[name].value = value;
      }
      applyFilter(nextFilters);
    }
    root.querySelectorAll('form[data-form="application-status"]').forEach(updateInterview);
    if (page === 'profile' && params.has('field') && !live) {
      const requested = root.querySelector('form[data-form="profile"]')?.elements.namedItem(params.get('field'));
      if (requested instanceof HTMLElement) requestAnimationFrame(() => requested.focus());
    }
    document.title = (root.querySelector('h1')?.textContent.trim() || 'NURSYNC') + ' · NURSYNC';
    const qr = document.getElementById('cv-qr');
    if (qr) void renderQR(shareLinks(state.cv).direct, qr).catch(() => { qr.textContent = 'The QR code could not be generated.'; });
  } catch (error) {
    if (id !== state.renderId || live) return;
    state.view = null;
    shell(page, heading('Unable to load this page') + `<section class="card"><p>${html(error.message)}</p>
      <button class="button" type="button" data-action="retry">Try again</button></section>`);
  } finally {
    if (id === state.renderId) {
      state.rendering = false;
      flushRefresh();
    }
  }
  if (focus) root.querySelector('h1')?.focus({preventScroll: true});
  window.scrollTo(0, y);
  if (focus) animatePageEntry(document.getElementById('main'));
}

function passwordLength(password) {
  if (password.length < 12) throw new Error('Choose a password with at least 12 characters.');
}

function authRedirect() {
  return new URL(appPath, location.origin).href;
}

async function updateAuth(action, form, data) {
  const {auth} = requireCloud();
  const next = form.dataset.next;
  if (action === 'confirm-email') {
    const callback = otpCallback();
    if (!callback) throw new Error('This confirmation link is unavailable.');
    const {session} = await result(auth.verifyOtp(callback));
    clearOtpCallback();
    state.session = session;
    state.recovery = callback.type === 'recovery';
    if (state.recovery) return go('reset');
    const member = session ? await my('members') : null;
    go(member?.role === 'employer' ? 'profile' : session ? 'home' : 'login');
    notify('Your email address was verified.');
  } else if (action === 'signup') {
    passwordLength(data.password);
    const registration = await result(auth.signUp({
      email: data.email, password: data.password,
      options: {data: {name: data.name, role: data.role}, emailRedirectTo: authRedirect()},
    }));
    if (registration.session) {
      state.session = registration.session;
      return go(next || (data.role === 'employer' ? 'profile' : 'home'));
    }
    notify('Check your inbox for the verification email and then log in.');
    go('login' + (next ? '?next=' + encodeURIComponent(next) : ''));
  } else if (action === 'login') {
    const {session} = await result(auth.signInWithPassword({email: data.email, password: data.password}));
    state.session = session;
    const member = await my('members');
    go(next || (member?.role === 'employer' ? 'employer' : member?.role === 'admin' ? 'admin' : 'home'));
  } else if (action === 'forgot') {
    await result(auth.resetPasswordForEmail(data.email, {redirectTo: authRedirect()}));
    form.reset();
    notify('If an account exists for this address, you’ll receive a reset email.');
  } else if (action === 'verify') {
    await result(auth.resend({type: 'signup', email: data.email, options: {emailRedirectTo: authRedirect()}}));
    form.reset();
    notify('If verification is pending, check your inbox for the new link.');
  } else if (action === 'reset' && state.recovery) {
    passwordLength(data.password);
    await result(auth.updateUser({password: data.password}));
    state.recovery = false;
    go('settings');
    notify('Password updated.');
  } else if (action === 'password') {
    passwordLength(data.password);
    await result(auth.signInWithPassword({email: state.session.user.email, password: data.current}));
    await result(auth.updateUser({password: data.password}));
    form.reset();
    notify('Password changed.');
  } else if (action === 'delete-account') {
    if (!data.confirm) throw new Error('Confirm that you want to delete your account.');
    await result(auth.signInWithPassword({email: state.session.user.email, password: data.password}));
    await rpc('delete_my_account');
    await auth.signOut({scope: 'local'});
    clearAccount();
    go('home');
    notify('Your account was deleted.');
  }
}

function clearAccount() {
  knownAlerts = null;
  headerAlert = null;
  clearTimeout(headerAlertTimer);
  state.viewedJobs.clear();
  state.jobEditorData = null;
  state.sidebarMode = '';
  state.swipeReviewed.clear();
  state.cpdReviewed.clear();
  Object.assign(state, {session: null, member: null, cv: null, profile: null, draft: null, profileTransfer: null, saved: [], tracked: null, careerEvents: [], unreadAlerts: 0, recentAlerts: [], recovery: false});
}

async function processPhoto(file, maxDimension = 480) {
  if (file.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP image up to 10 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)),
    });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let photo = canvas.toDataURL('image/jpeg', 0.78);
    if (photo.length > 240000 && maxDimension > 480) photo = canvas.toDataURL('image/jpeg', 0.58);
    if (photo.length > 240000) throw new Error('Choose a smaller image.');
    return photo;
  } finally {
    bitmap.close();
  }
}

async function mutate(form, data) {
  const {form: target, id} = form.dataset;
  if (target === 'extend-job-deadline') {
    await rpc('extend_job_deadline', {job_id:id, new_deadline:data.deadline});
    return 'Application deadline updated.';
  }
  if (target === 'career-event') {
    const startsAt = data.start + '+08:00';
    const endsAt = data.end + '+08:00';
    if (!(Date.parse(endsAt) > Date.parse(startsAt))) throw new Error('The end time must be after the start time.');
    const meeting = safeUrl(data.meeting_url);
    if (data.meeting_url && !meeting) throw new Error('Enter a valid HTTPS meeting link.');
    if (data.cpd_units && (data.category !== 'cpd' || data.status !== 'completed')) {
      throw new Error('CPD units can only be entered for a completed CPD activity.');
    }
    const record = {title: data.title, category: data.category, starts_at: startsAt, ends_at: endsAt, location: data.location,
      meeting_url: meeting || null, description: data.description, status: data.status,
      reminder_minutes: Number(data.reminder_minutes) || null, cpd_units: data.cpd_units === '' ? null : Number(data.cpd_units)};
    await result(id ? table('career_events').update(record).eq('id', id) : table('career_events').insert(record));
    return 'Calendar event saved.';
  }
  if (target === 'cv') {
    if (!state.cv) throw new Error('Sign in as a nurse to save your CV.');
    await cvPhotoUploads.get(form);
    const document = readCV(form);
    if (!hasPlus(state.member) && !['clinical','classic'].includes(document.template)) throw new Error('Choose a Free template or activate Plus.');
    if (Object.hasOwn(state.draft ?? {}, 'photoOverride')) document.photo_override = state.draft.photoOverride;
    if (!document.data.name) throw new Error('Enter your full name before saving your CV.');
    const revision = Number(form.dataset.revision);
    const saved = await result(table('cvs').update(document).eq('id', state.cv.id).eq('revision', revision).select('revision').maybeSingle());
    if (!saved) throw new Error('Your CV changed in another session. Reload the saved CV before saving new changes.');
    state.draft = null;
    return 'CV saved.';
  }
  if (target === 'sharing') {
    const sharing = {make_visible: !!data.visible, include_contacts: !!data.contacts};
    if (form.elements.card_photo) sharing.include_card_photo = !!data.card_photo;
    await rpc('set_cv_sharing', sharing);
    return data.visible ? 'CV sharing is enabled.' : 'Your CV is private.';
  }
  if (target === 'purchase-card') {
    const pin = data.method === 'delivery' ? deliveryPin(data.pin) : null;
    await rpc('request_nfc_card',{method:data.method, contact_phone:data.phone, delivery_address:pin ? data.address : '',
      selected_design:data.design, pin_lat:pin?.lat ?? null, pin_lng:pin?.lng ?? null, printed_name:data.printed_name || ''});
    return 'Order received. Check Subscription for updates.';
  }
  if (target === 'purchase-plus') {
    await rpc('request_purchase',{product:'plus', method:'membership', contact_phone:'', delivery_address:''});
    return 'Request submitted. Check Subscription for updates.';
  }
  if (target === 'resolve-purchase') {
    await rpc('resolve_purchase',{request_id:id,decision:data.decision,team_note:data.note});
    return 'Purchase request updated.';
  }
  if (target === 'profile') {
    const {name, photo, remove_photo, ...profile} = data;
    if (!name) throw new Error('Enter the profile name.');
    if (profile.website && !safeUrl(profile.website)) throw new Error('Enter a valid HTTPS website address.');
    const updates = {name, data: profile};
    if (photo?.size) updates.photo = await processPhoto(photo);
    else if (remove_photo) updates.photo = null;
    await result(table('profiles').update(updates).eq('id', state.member.id));
    return 'Profile saved.';
  }
  if (target === 'apply') {
    const answers = {};
    for (const [name, value] of Object.entries(data)) {
      if (!name.startsWith('screening_')) continue;
      const index = name.slice('screening_'.length);
      if (typeof value === 'string') { if (value) answers[index] = value; continue; }
      if (!value.size) continue;
      if (value.size > 192 * 1024 || await value.slice(0, 5).text() !== '%PDF-') throw new Error('Choose a PDF up to 192 KB for each document answer.');
      answers[index] = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve('data:application/pdf;base64,' + reader.result.split(',')[1]);
        reader.onerror = () => reject(new Error('The screening document could not be read.'));
        reader.readAsDataURL(value);
      });
    }
    await rpc('submit_application', {job: id, cover_note: data.cover_note, attach_cv: !!data.attach_cv,
      ...(Object.keys(answers).length ? {screening: answers} : {})});
    return 'Application submitted.';
  }
  if (target === 'interview-response') {
    await rpc('respond_to_interview', {application: id, response: data.response, reply: data.reply || null});
    return 'Interview response sent.';
  }
  if (target === 'post-job') {
    const {listing_photo, ...vacancy} = data;
    const skills = [...new Set(vacancy.skills.split(',').map((skill) => skill.trim()).filter(Boolean))];
    if (skills.length > 25) throw new Error('Enter up to 25 skills.');
    if (vacancy.contact_url && !safeUrl(vacancy.contact_url)) throw new Error('Enter a valid HTTPS recruitment website.');
    if (vacancy.contact_phone && (!/^[+0-9(). -]{3,60}$/.test(vacancy.contact_phone) || !/\d/.test(vacancy.contact_phone))) {
      throw new Error('Enter a recruiting phone number using digits, spaces, or standard phone punctuation.');
    }
    const photo = listing_photo?.size ? await processPhoto(listing_photo, 900) : null;
    await result(table('jobs').insert({...vacancy, skills, min_years: Number(data.min_years),
      company: state.member.verified_organization, listing_photo: photo}));
    return 'Vacancy submitted for review.';
  }
  if (target === 'application-status') {
    const meeting = data.next_status === 'interview';
    if (!data.decision_message) throw new Error('Enter a message for the applicant.');
    await rpc('change_application', {
      application: id, next_status: data.next_status,
      meeting_at: meeting && data.meeting_at ? data.meeting_at + '+08:00' : null,
      meeting_message: meeting ? data.meeting_message : null,
      decision_message: data.decision_message,
    });
    return meeting ? 'Interview invitation sent in NURSYNC.' : 'Application status and message saved.';
  }
  if (target === 'ticket') {
    await rpc('open_ticket', {contact_email: data.contact_email || null, topic: data.topic, title: data.title, details: data.details});
    return 'Your request was sent to the support queue.';
  }
  if (target === 'preferences') {
    await result(table('members').update({notify_applications: !!data.notify}).eq('id', state.member.id));
    return 'Notification preferences saved.';
  }
  if (target === 'manage-member') {
    await rpc('manage_member', {member: id, approval: data.approval || null, suspend: !!data.suspend});
    return 'Account updated.';
  }
  if (target === 'cancel-plus') {
    await rpc('cancel_plus_subscription', {member_id: id, expected_until: data.expected_until});
    return 'NURSYNC Plus subscription cancelled.';
  }
  if (target === 'review-job') {
    await rpc('review_job', {job: id, decision: data.decision, note: data.note});
    return 'Vacancy decision saved.';
  }
  if (target === 'cpd-listing') {
    const listing = {...data, units: data.units ? Number(data.units) : null, end_date: data.end_date || null,
      published: !!data.published, registration_url: safeUrl(data.registration_url)};
    if (!listing.registration_url) throw new Error('Enter a valid HTTPS program link.');
    if (listing.end_date && listing.end_date < listing.start_date) throw new Error('Choose an end date on or after the training date.');
    if (listing.published && (!listing.accreditation || (form.dataset.sourceListing !== 'true' && listing.units === null))) {
      throw new Error(form.dataset.sourceListing === 'true' ? 'Enter the accreditation or confirmation notes before publishing.'
        : 'Enter approved units and the accreditation reference before publishing.');
    }
    await result(id ? table('cpd_listings').update(listing).eq('id', id) : table('cpd_listings').insert(listing));
    return 'CPD listing saved.';
  }
  if (target === 'ticket-reply') {
    await result(table('tickets').update(data).eq('id', id));
    return 'Support response saved.';
  }
}

async function handleSubmit(event) {
  const form = event.target;
  if (form.matches('form[data-faq-chat-form]')) {
    event.preventDefault();
    await askFAQ(form);
    return;
  }
  if (!form.matches('form[data-form], form[data-filter]')) return;
  event.preventDefault();
  if (!form.dataset.form) return;
  const [page] = route();
  const target = form.dataset.form;
  if (target === 'job-editor') {
    await submitJobEditor(form);
    return;
  }
  if (target === 'find-jobs') {
    go('jobs?' + new URLSearchParams(values(form)).toString());
    return;
  }
  if (target === 'view-filters') {
    go(page + '?' + new URLSearchParams(values(form)));
    return;
  }
  const auth = authPages.has(target) || ['password', 'delete-account'].includes(target);
  const controls = [...form.querySelectorAll('button[type="submit"]')];
  const data = values(form);
  if (target === 'cancel-plus' && !window.confirm('Cancel this member’s NURSYNC Plus subscription now? Premium access and the NFC card link will stop working immediately.')) return;
  if (target === 'purchase-card') {
    try { if (!await reviewCardOrder(form, data) || !form.isConnected) return; }
    catch (error) { return notify(error.message, true); }
  }
  controls.forEach((button) => { button.disabled = true; });
  state.pending += 1;
  try {
    if (auth) {
      state.authBusy = true;
      await updateAuth(target, form, data);
    } else {
      const feedback = await mutate(form, data);
      if (route()[0] === page) {
        if (target === 'cv' && event.submitter?.value === 'share') go('nfc');
        else if (target === 'career-event') go('calendar?' + new URLSearchParams({date: data.start.slice(0, 10), view: 'day'}));
        else await render({keepPosition: true});
      }
      if (target === 'purchase-card') showCardReceipt(data.method === 'delivery');
      notify(feedback);
    }
  } catch (error) {
    notify(error.message, true);
  } finally {
    state.authBusy = false;
    state.pending -= 1;
    controls.forEach((button) => { button.disabled = false; });
    flushRefresh();
  }
}

function applyFilter(form) {
  const filters = values(form);
  if (form.dataset.filter === 'jobs') {
    document.getElementById('job-results').innerHTML = jobCards(state.jobs, state.saved, state.jooble, {...filters, hasLeads: !!state.jobLeads.length});
    const externalFilters = {...filters, tracked: state.tracked};
    document.getElementById('job-leads').innerHTML = jobLeadCards(state.jobLeads, externalFilters);
    document.getElementById('jooble-results').innerHTML = joobleCards(state.jooble, externalFilters);
  } else if (form.dataset.filter === 'cpd') {
    const nurse = state.member?.role === 'nurse' && !state.member.suspended;
    document.getElementById('cpd-results').innerHTML = cpdList(state.cpd, {...filters, nurse, savedOnly: route()[1].get('list') === 'saved'});
  }
}

function handleInput(event) {
  const input = event.target;
  const form = input.form;
  if (!form) return;
  if (form.dataset.form === 'job-editor') {
    if (input.name !== 'listing_photo' || event.type === 'change') editJobEditor(form, input);
    return;
  }
  if (form.dataset.filter) applyFilter(form);
  if (form.dataset.form) state.edited = true;
  if (form.dataset.form === 'cv') {
    if (input.name === 'cv_photo' && event.type === 'change') {
      const file = input.files?.[0];
      if (file) cvPhotoUploads.set(form, processPhoto(file).then((photo) => {
        if (form.isConnected && input.files?.[0] === file) setCVPhoto(form, photo);
      }).catch((error) => notify(error.message, true)));
      return;
    }
    const document = readCV(form);
    if (input.name === 'template') {
      form.querySelectorAll('[data-color-template]').forEach((palette) => {
        palette.hidden = palette.dataset.colorTemplate !== document.template;
      });
    }
    const revision = form.dataset.revision === '' ? null : Number(form.dataset.revision);
    state.draft = {...state.draft, document, revision};
    root.querySelector('#cv-preview').innerHTML = cvDocument({...document, photo: selectedCVPhoto()});
  }
  if (form.dataset.form === 'purchase-card' && input.name === 'method') {
    const delivery = input.value === 'delivery';
    form.querySelector('[data-delivery-address]').hidden = !delivery;
    form.elements.address.required = delivery;
    form.elements.pin.required = delivery;
    if (delivery) void mountDeliveryMap(form);
  }
  if (form.dataset.form === 'purchase-card' && input.name === 'printed_name') {
    const name = input.value.trim() || 'Your name';
    form.querySelectorAll('[data-cardholder-preview]').forEach((preview) => { preview.textContent = name; });
  }
  if (form.dataset.form === 'sharing' && input.name === 'card_photo' && event.type === 'change') {
    root.querySelector('#nfc-cv-preview').innerHTML = nfcPreview(state.cv, input.checked);
  }
  if (form.dataset.form === 'application-status' && input.name === 'next_status') {
    updateInterview(form);
  }
}

function updateInterview(form) {
  const status = form.elements.next_status.value;
  const required = status === 'interview';
  form.querySelector('[data-interview]').hidden = !required;
  form.elements.meeting_at.required = required;
  form.elements.meeting_message.required = required;
  const previous = form.dataset.messageStatus;
  if (previous && previous !== status) {
    const drafts = decisionDrafts.get(form) ?? new Map();
    const message = form.elements.decision_message;
    drafts.set(previous, message.value);
    message.value = drafts.get(status) ?? applicationDecisionMessages[status];
    decisionDrafts.set(form, drafts);
  }
  form.dataset.messageStatus = status;
}

function setCVPhoto(form, photoOverride) {
  const document = readCV(form);
  const revision = form.dataset.revision === '' ? null : Number(form.dataset.revision);
  state.draft = {document, revision, photoOverride};
  state.edited = true;
  root.querySelector('#cv-preview').innerHTML = cvDocument({...document, photo: selectedCVPhoto()});
}

async function copyField(id) {
  const input = document.getElementById(id);
  input.select();
  input.setSelectionRange(0, input.value.length);
  try {
    await navigator.clipboard.writeText(input.value);
    notify('Link copied.');
  } catch {
    notify('The link is selected. Use your device’s copy command.');
  }
}

function readCardUrl(reader, signal) {
  return new Promise((resolve, reject) => {
    reader.addEventListener('reading', ({message}) => {
      const urlRecord = message.records.find(({recordType}) => recordType === 'url');
      resolve(urlRecord?.data ? new TextDecoder().decode(urlRecord.data) : '');
    }, {once: true, signal});
    reader.addEventListener('readingerror', () => reject(new Error('Unable to read card.')), {once: true, signal});
    signal.addEventListener('abort', () => reject(signal.reason), {once: true});
    reader.scan({signal}).catch(reject);
  });
}

async function operateCard(writing) {
  if (state.cardOperation) throw new Error('Finish the current NFC operation first.');
  const {card} = shareLinks(state.cv);
  if (!state.cv.visible || !supportsCardTools(card)) throw new Error('Open NURSYNC in Chrome on an NFC-enabled Android phone to use the card tools.');
  const controller = new AbortController();
  state.cardOperation = controller;
  const timer = setTimeout(() => controller.abort(), 30000);
  const progress = document.createElement('div');
  progress.className = 'notice';
  progress.innerHTML = `<span role="status">Hold ${writing ? 'a writable NFC card' : 'your NFC card'} against the back of your phone.</span>
    <button type="button" class="button outline" data-action="cancel-card-operation">Cancel</button>`;
  document.getElementById('card-url').closest('.card').append(progress);
  try {
    const reader = new window.NDEFReader();
    if (writing) {
      await reader.write({records: [{recordType: 'url', data: card}]}, {signal: controller.signal});
      notify('Card written. Tap it on a compatible phone to open the CV.');
    } else if (await readCardUrl(reader, controller.signal) === card) {
      notify('Card verified. It contains your current NURSYNC card link.');
    } else {
      notify('This card has a different or missing URL. Use Write NFC card to program it for this CV.', true);
    }
  } catch (error) {
    if (controller.signal.aborted) notify('NFC operation stopped.');
    else if (error.name === 'NotAllowedError') throw new Error('Allow NFC access in Chrome and try again.');
    else throw new Error(writing ? 'The card could not be written. Check that NFC is enabled and the card is writable.'
      : 'The card could not be read. Check that NFC is enabled and hold the card against the back of your phone.');
  } finally {
    clearTimeout(timer);
    controller.abort();
    progress.remove();
    state.cardOperation = null;
  }
}

function copyCareerDetails(form, fields, confirmOverwrite = true) {
  const changes = Object.entries(fields).map(([name, value]) => [form.elements.namedItem(name), value])
    .filter(([field, value]) => field && field.value !== value);
  if (!changes.length) return notify('There are no different shared details to copy.');
  if (confirmOverwrite && changes.some(([field]) => field.value.trim())
    && !window.confirm('Replace the matching fields that already contain different details?')) return;
  for (const [field, value] of changes) field.value = value;
  changes[0][0].dispatchEvent(new Event('input', {bubbles: true}));
  notify('Details copied. Review them and save when ready.');
}

function jobEditorValues(form) {
  const editor = jobEditors.get(form);
  const {listing_photo, remove_photo, ...data} = values(form);
  return {...data, old_salary: editor.oldSalary, listing_photo: remove_photo ? null : editor.photo};
}

function updateJobEditor(form, focus = false) {
  const editor = jobEditors.get(form);
  const sections = [...form.querySelectorAll('[data-job-step]')];
  const last = sections.length - 1;
  sections.forEach((section, index) => { section.hidden = index !== editor.step; });
  form.querySelector('[data-job-step-label]').textContent = `Step ${editor.step + 1} of ${sections.length}`;
  form.querySelector('[data-job-progress]').value = editor.step + 1;
  form.querySelector('[data-action="job-editor-prev"]').hidden = editor.step === 0;
  form.querySelector('[data-action="job-editor-next"]').hidden = editor.step === last;
  form.querySelector('[data-job-submit]').hidden = editor.step !== last;
  const preview = document.getElementById('job-editor-preview');
  preview.classList.toggle('job-preview-open', editor.step === last || Boolean(editor.preview));
  jobEditorPreview(form, jobEditorValues(form), editor.company);
  if (focus) sections[editor.step].querySelector('h2').focus();
}

function saveJobDraft(form) {
  const editor = jobEditors.get(form);
  clearTimeout(editor.timer);
  editor.timer = null;
  const status = form.querySelector('[data-job-draft-status]');
  const data = jobEditorValues(form);
  status.textContent = 'Saving draft…';
  editor.saving = (editor.saving || 0) + 1;
  editor.chain = editor.chain.catch(() => {}).then(async () => {
    if (state.session?.user.id !== editor.memberId) return;
    await result(table('job_listing_drafts').upsert({id: form.dataset.id, target_job: form.dataset.target || null, data}));
    status.textContent = 'Draft saved.';
  }).catch((error) => {
    status.textContent = 'Draft could not be saved. ' + error.message;
    throw error;
  }).finally(() => {
    editor.saving -= 1;
  });
  return editor.chain;
}

function queueJobDraft(form) {
  const editor = jobEditors.get(form);
  clearTimeout(editor.timer);
  editor.timer = setTimeout(() => {
    editor.timer = null;
    void saveJobDraft(form).catch(() => {});
  }, 600);
}

function editJobEditor(form, input) {
  const editor = jobEditors.get(form);
  if (editor.submitting) return;
  state.edited = true;
  if (input.name === 'listing_photo' && input.files?.[0]) {
    const file = input.files[0];
    editor.photoPending = processPhoto(file, 900).then((photo) => {
      if (input.files[0] !== file) return;
      editor.photo = photo;
      form.elements.remove_photo.checked = false;
      if (form.isConnected) updateJobEditor(form);
      queueJobDraft(form);
    }).catch((error) => {
      notify(error.message, true);
      input.value = '';
    });
    return;
  }
  updateJobEditor(form);
  queueJobDraft(form);
}

function validateJobStep(form, all = false) {
  const editor = jobEditors.get(form);
  const fields = [...form.querySelectorAll('[data-job-step] :is(input, select, textarea)')];
  const invalid = fields.find((field) => {
    const step = Number(field.closest('[data-job-step]').dataset.jobStep);
    return (all || step === editor.step) && !field.validity.valid;
  });
  if (!invalid) return true;
  editor.step = Number(invalid.closest('[data-job-step]').dataset.jobStep);
  updateJobEditor(form);
  invalid.reportValidity();
  return false;
}

async function submitJobEditor(form) {
  const editor = jobEditors.get(form);
  if (editor.submitting || !validateJobStep(form, true)) return;
  editor.submitting = true;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  state.pending += 1;
  try {
    await editor.photoPending;
    const data = jobEditorValues(form);
    const listing = listingPayload(data, data.listing_photo);
    if (data.minimum_salary && data.maximum_salary && Number(data.minimum_salary) > Number(data.maximum_salary)) {
      throw new Error('The maximum salary must be at least the minimum.');
    }
    if (data.application_deadline && data.application_opens && data.application_deadline < data.application_opens) {
      throw new Error('Choose an application deadline on or after the opening date.');
    }
    if (data.contact_url && !listing.contact_url) throw new Error('Enter a valid HTTPS recruitment website.');
    if (listing.skills.length > 25) throw new Error('Enter up to 25 matching skills.');
    if (listing.listing_details.questions?.some((q) => q.type === 'choice'
      && (q.options.length < 2 || q.options.length > 12 || q.options.some((option) => option.length > 150)))) {
      throw new Error('Enter 2 to 12 multiple-choice options with up to 150 characters each.');
    }
    await saveJobDraft(form);
    await rpc('submit_job_listing', {draft_id: form.dataset.id, listing});
    editor.timer = null;
    if (form.isConnected) go('job-listings');
    notify('Listing submitted for approval.');
  } catch (error) {
    notify(error.message, true);
  } finally {
    editor.submitting = false;
    button.disabled = false;
    state.pending -= 1;
    flushRefresh();
  }
}

async function jobEditorAction(form, target, id) {
  const editor = jobEditors.get(form);
  if (!editor || editor.submitting) return;
  if (target === 'job-editor-save') {
    await editor.photoPending;
    await saveJobDraft(form);
    return notify('Draft saved.');
  }
  if (target === 'job-editor-prev' || target === 'job-editor-next') {
    if (target === 'job-editor-next' && !validateJobStep(form)) return;
    editor.step += target === 'job-editor-next' ? 1 : -1;
    return updateJobEditor(form, true);
  }
  if (target === 'job-editor-preview') {
    editor.preview = true;
    updateJobEditor(form);
    document.getElementById('job-editor-preview').focus();
    return;
  }
  const title = form.elements.title.value.trim() || 'nursing role';
  const specialty = form.elements.specialty.value.trim() || title;
  if (target === 'draft-job-description' || target === 'draft-job-qualifications') {
    const field = form.elements[target === 'draft-job-description' ? 'description' : 'qualifications'];
    if (field.value.trim() && !window.confirm('Replace this field with the suggested draft?')) return;
    field.value = target === 'draft-job-description'
      ? `We are hiring for a ${title} position in ${specialty}. Collaborate with the care team, document patient care, and follow applicable clinical and safety protocols.\n\nConfirm the unit, patient population, and responsibilities before submitting.`
      : `- Add the education and license needed for ${specialty}.\n- Specify required certifications and clinical competencies.\n- Confirm any specialty experience requirements.`;
    return editJobEditor(form, field);
  }
  const field = form.elements.namedItem(id);
  const {selectionStart: start, selectionEnd: end, value} = field;
  const selected = value.slice(start, end) || 'Text';
  const formatted = target === 'format-job-bold' ? '**' + selected + '**'
    : selected.split('\n').map((line, index) => (target === 'format-job-bullets' ? '- ' : (index + 1) + '. ') + line).join('\n');
  if (value.length - (end - start) + formatted.length > field.maxLength) return notify('This field has reached its character limit.', true);
  field.setRangeText(formatted, start, end, 'select');
  field.focus();
  editJobEditor(form, field);
}

async function clickAction(target, id) {
  if (target === 'toggle-sounds') {
    setSound(!soundEnabled());
    return render({keepPosition:true});
  }
  if (target === 'open-alert') {
    const [kind, alertId] = id.split('/');
    if (!isToken(alertId)) return;
    await result(table('notifications').update({read:true}).eq('id',alertId));
    headerAlert = null;
    if (kind === 'hired') { celebrateHire(); playSound(true); }
    return go('alerts?open=' + encodeURIComponent(alertId));
  }
  if (target === 'read-employer-alerts') {
    await result(table('employer_application_alerts').update({read:true}).eq('read', false));
    return render({keepPosition:true});
  }
  if (/^(job-editor-|draft-job-|format-job-)/.test(target)) {
    return jobEditorAction(root.querySelector('form[data-form="job-editor"]'), target, id);
  }
  if (target === 'delete-job-draft') {
    if (!window.confirm('Delete this draft?')) return;
    await result(table('job_listing_drafts').delete().eq('id', id));
    notify('Draft deleted.');
    return render({keepPosition: true});
  }
  if (target.endsWith('-job-listing')) {
    const operation = target.split('-')[0];
    if (['delete','close','archive'].includes(operation) && !window.confirm(`${operation[0].toUpperCase() + operation.slice(1)} this listing?`)) return;
    await rpc('manage_job_listing', {job_id: id, operation});
    notify('Listing updated.');
    return render({keepPosition: true});
  }
  if (target === 'export-career-event') {
    const event = state.careerEvents.find((entry) => entry.id === id);
    if (event) exportCalendarEvent(event);
    return;
  }
  if (target === 'delete-career-event') {
    await result(table('career_events').delete().eq('id', id));
    notify('Calendar event removed.');
    const params = route()[1];
    params.delete('edit');
    return go('calendar?' + params);
  }
  if (target === 'reset-cv-colors') {
    const inputs = [...root.querySelectorAll('[data-color-template]:not([hidden]) input')];
    for (const input of inputs) input.value = input.dataset.defaultColor;
    inputs[0]?.dispatchEvent(new Event('input', {bubbles: true}));
    return;
  }
  if (target === 'card-photo-setting') {
    const setting = root.querySelector('input[name="card_photo"]');
    setting?.scrollIntoView({block: 'center'});
    setting?.focus({preventScroll: true});
    return;
  }
  if (target === 'download-cv') {
    const form = root.querySelector('form[data-form="cv"]');
    await cvPhotoUploads.get(form);
    const document = readCV(form);
    if (!hasPlus(state.member) && !['clinical','classic'].includes(document.template)) throw new Error('Choose a Free template or activate Plus.');
    return downloadCV({...document, photo: selectedCVPhoto()});
  }
  if (target === 'reset-cv-photo') {
    const form = root.querySelector('form[data-form="cv"]');
    form.elements.cv_photo.value = '';
    return setCVPhoto(form, null);
  }
  if (target === 'copy') return copyField(id);
  if (target === 'write-card' || target === 'verify-card') return operateCard(target === 'write-card');
  if (target === 'cancel-card-operation') return state.cardOperation?.abort();
  if (target === 'retry') return render();
  if (target === 'refresh-live') {
    if (hasEdits() && !window.confirm('Discard your unsaved changes and refresh this page?')) return;
    if (route()[0] === 'cv') state.draft = null;
    return render({keepPosition: true});
  }
  if (target === 'logout') {
    await result(requireCloud().auth.signOut({scope: 'local'}));
    clearAccount();
    return go('home');
  }
  if (target === 'profile-to-cv') {
    const form = root.querySelector('form[data-form="cv"]');
    const profile = await my('profiles');
    if (form.isConnected) return copyCareerDetails(form, cvFromProfile(profile).data);
    return;
  }
  if (target === 'cv-to-profile') {
    const fields = profileFieldsFromCV(readCV(root.querySelector('form[data-form="cv"]')));
    if (!Object.keys(fields).length) return notify('Enter some CV details before copying to your profile.');
    state.profileTransfer = {memberId: state.member.id, fields};
    return go('profile');
  }
  if (target === 'saved-cv-to-profile') {
    const form = root.querySelector('form[data-form="profile"]');
    const cv = await ownCV();
    if (!form.isConnected) return;
    const fields = profileFieldsFromCV(cv);
    if (!Object.keys(fields).length) return notify('Save a CV before filling your profile from it.');
    return copyCareerDetails(form, fields);
  }
  if (target === 'reload-cv') {
    if (state.draft && !window.confirm('Discard unsaved edits and reload your saved CV?')) return;
    state.draft = null;
    return render({keepPosition: true});
  }
  if (target === 'save-job') {
    const saved = state.saved.includes(id);
    await result(saved ? table('saved_jobs').delete().eq('job_id', id) : table('saved_jobs').insert({job_id: id}));
    notify(saved ? 'Job removed from saved jobs.' : 'Job saved.');
  }
  if (target === 'mark-external-applied') {
    const source = id.startsWith('jooble:') ? 'jooble' : 'lead';
    const listings = source === 'jooble' ? state.jooble?.jobs ?? [] : state.jobLeads;
    const record = listings.map((job) => externalJobRecord(job, source)).find((entry) => entry?.listing_key === id);
    if (!record) throw new Error('This listing is no longer available.');
    const {error} = await table('external_job_applications').insert(record);
    if (error && error.code !== '23505') throw new Error(error.message);
    notify('Application marked in your tracker.');
  }
  if (target === 'remove-external-applied') {
    await result(table('external_job_applications').delete().eq('listing_key', id));
    notify('Application removed from your tracker.');
  }
  if (target.startsWith('swipe-')) {
    const member = state.member;
    const [page] = route();
    if (member?.role !== 'nurse' || member.suspended || !swipeRoutes.has(page)) return;
    const cpd = page === 'cpd-swipe';
    const reviewed = cpd ? state.cpdReviewed : state.swipeReviewed;
    const noun = cpd ? 'program' : 'job';
    if (target === 'swipe-reset') reviewed.clear();
    else {
      if (id !== root.querySelector('[data-swipe-id]')?.dataset.swipeId) return;
      if (target === 'swipe-save' && isToken(id)) {
        const {error} = await (cpd ? table('saved_cpd').insert({cpd_id: id}) : table('saved_jobs').insert({job_id: id}));
        if (error && error.code !== '23505') throw new Error(error.message);
        notify(cpd ? 'CPD program saved.' : 'Job saved.');
      } else {
        if (target === 'swipe-save') notify(`Sample ${noun} reviewed.`);
        if (state.session?.user.id === member.id && route()[0] === page) reviewed.add(id);
      }
    }
  }
  if (target === 'withdraw') {
    if (!window.confirm('Withdraw this application?')) return;
    await rpc('change_application', {application: id, next_status: 'withdrawn', meeting_at: null, meeting_message: null});
    notify('Application withdrawn.');
  }
  if (target === 'read-alert') await result(table('notifications').update({read: true}).eq('id', id));
  if (target === 'read-all-alerts') await result(table('notifications').update({read: true}).eq('read', false).eq('dismissed', false));
  if (target === 'dismiss-alert') await result(table('notifications').update({dismissed: true}).eq('id', id));
  if (target === 'close-job') {
    if (!window.confirm('Close this vacancy to new applications?')) return;
    await rpc('review_job', {job: id, decision: 'closed', note: ''});
    notify('Vacancy closed.');
  }
  if (target === 'remove-cpd') {
    if (!window.confirm('Remove this CPD listing?')) return;
    await result(table('cpd_listings').delete().eq('id', id));
    notify('CPD listing removed.');
  }
  if (target === 'remove-saved-cpd') {
    await result(table('saved_cpd').delete().eq('cpd_id', id));
    notify('CPD program removed from saved.');
  }
  if (target === 'activate-card') {
    await rpc('set_nfc_card', {action: 'activate'});
    notify('NFC card link activated.');
  }
  if (target === 'revoke-card') {
    if (!window.confirm('Revoke this NFC card link?')) return;
    await rpc('set_nfc_card', {action: 'revoke'});
    notify('The card link has been revoked.');
  }
  await render({keepPosition: true});
}

function setMobileMenu(open, restoreFocus = false) {
  const menu = document.getElementById('mobile-menu');
  const toggle = root.querySelector('[data-action="menu"]');
  menu.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  if (restoreFocus) toggle.focus({preventScroll: true});
}

function setSidebar(mode, focus = false) {
  const sidebar = document.getElementById('desktop-sidebar');
  const toggle = root.querySelector('[data-action="sidebar"]');
  const open = Boolean(mode);
  state.sidebarMode = mode;
  sidebar.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close sidebar' : 'Open sidebar');
  if (focus) {
    const next = open ? sidebar.querySelector('[aria-current="page"]') ?? sidebar.querySelector('nav a') : toggle;
    next?.focus({preventScroll: true});
  }
}

function bindSidebarHover() {
  const supportsHover = matchMedia('(min-width: 901px) and (any-hover: hover) and (any-pointer: fine)');
  let atEdge = false;
  let closeTimer;
  window.addEventListener('pointermove', (event) => {
    if (!supportsHover.matches || event.pointerType !== 'mouse' || event.buttons || !state.session) return;
    const nearEdge = event.clientX <= 12;
    const enteredEdge = nearEdge && !atEdge;
    atEdge = nearEdge;
    if (state.sidebarMode === '' && enteredEdge) setSidebar('hover');
    if (state.sidebarMode !== 'hover') return;
    const sidebar = document.getElementById('desktop-sidebar');
    if (event.clientX <= sidebar.offsetWidth + 8) {
      clearTimeout(closeTimer);
      closeTimer = undefined;
    } else if (!closeTimer) {
      closeTimer = setTimeout(() => {
        closeTimer = undefined;
        if (state.sidebarMode === 'hover' && !sidebar.contains(document.activeElement)) setSidebar('');
      }, 180);
    }
  });
  document.documentElement.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    atEdge = false;
    if (state.sidebarMode === 'hover' && !document.getElementById('desktop-sidebar').contains(document.activeElement)) {
      setSidebar('');
    }
  });
  supportsHover.addEventListener('change', () => {
    atEdge = false;
    clearTimeout(closeTimer);
    closeTimer = undefined;
    if (state.sidebarMode === 'hover') setSidebar('');
  });
}

function bindSwipeCards(container) {
  let drag;
  container.addEventListener('pointerdown', (event) => {
    const card = event.target.closest('[data-swipe-id]');
    if (!card || state.pending || !event.isPrimary || event.button !== 0 || event.target.closest('a, button')) return;
    drag = {card, pointer: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false};
  });
  window.addEventListener('pointermove', (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (!drag.horizontal) {
      if (Math.abs(y) > 10 && Math.abs(y) >= Math.abs(x)) { drag = null; return; }
      if (Math.abs(x) < 10) return;
      drag.horizontal = true;
      if (drag.card.isConnected) drag.card.setPointerCapture(event.pointerId);
    }
    drag.card.style.setProperty('--swipe-x', `${x}px`);
    drag.card.style.setProperty('--swipe-tilt', `${Math.max(-12, Math.min(12, x / 22))}deg`);
    drag.card.dataset.swipeDirection = x > 0 ? 'right' : 'left';
  });
  function finish(event) {
    if (drag?.pointer !== event.pointerId) return;
    const {card, horizontal, x} = drag;
    drag = null;
    const distance = event.clientX - x;
    card.style.removeProperty('--swipe-x');
    card.style.removeProperty('--swipe-tilt');
    delete card.dataset.swipeDirection;
    if (event.type !== 'pointerup' || !horizontal || !card.isConnected || Math.abs(distance) < 64) return;
    container.querySelector(`[data-action="swipe-${distance > 0 ? 'save' : 'skip'}"]`)?.click();
  }
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
}

async function handleClick(event) {
  if (state.sidebarMode) {
    const sidebarLink = event.target.closest('#desktop-sidebar a');
    if (sidebarLink) setSidebar('', sidebarLink.hash === location.hash);
    else if (!event.target.closest('#desktop-sidebar, [data-action="sidebar"]')) setSidebar('');
  }
  const mobileLink = event.target.closest('#mobile-menu a');
  if (mobileLink) {
    setMobileMenu(false, mobileLink.hash === location.hash);
    return;
  }
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const target = button.dataset.action;
  const swipe = target.startsWith('swipe-');
  if (swipe && state.pending) return;
  if (target === 'menu') {
    setMobileMenu(button.getAttribute('aria-expanded') === 'false');
    return;
  }
  if (target === 'sidebar') {
    setSidebar(state.sidebarMode ? '' : 'pinned', true);
    return;
  }
  button.disabled = true;
  state.pending += 1;
  try {
    await clickAction(target, button.dataset.id);
    if (swipe) root.querySelector(`[data-action="${target}"], [data-action="swipe-reset"]`)?.focus({preventScroll: true});
  } catch (error) {
    notify(error.message, true);
  } finally {
    state.pending -= 1;
    button.disabled = false;
    flushRefresh();
  }
}

async function initialize() {
  if (hasShare) return initializeShared();
  playIntro();
  document.addEventListener('pointerdown', unlockSound);
  document.addEventListener('keydown', unlockSound);
  bindSwipeCards(root);
  bindSidebarHover();
  root.addEventListener('submit', handleSubmit);
  root.addEventListener('input', handleInput);
  root.addEventListener('change', handleInput);
  root.addEventListener('reset', (event) => {
    const form = event.target;
    if (form.dataset.filter === 'jobs') setTimeout(() => {
      if (form.isConnected) applyFilter(form);
    }, 0);
  });
  root.addEventListener('click', handleClick);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (document.getElementById('mobile-menu')?.getClientRects().length) {
      event.preventDefault();
      setMobileMenu(false, true);
    } else if (document.getElementById('desktop-sidebar')?.getClientRects().length) {
      event.preventDefault();
      setSidebar('', true);
    }
  });
  document.querySelector('.skip').addEventListener('click', (event) => {
    event.preventDefault();
    document.getElementById('main')?.focus();
  });
  window.addEventListener('hashchange', () => {
    const form = root.querySelector('form[data-form="job-editor"]');
    const editor = jobEditors.get(form);
    if (editor?.timer && !editor.submitting) {
      void saveJobDraft(form).catch((error) => notify(error.message, true));
    }
    state.cardOperation?.abort();
    if (state.sidebarMode) setSidebar('');
    void render({focus: true});
  });
  window.addEventListener('beforeunload', (event) => {
    const editor = jobEditors.get(root.querySelector('form[data-form="job-editor"]'));
    if (!editor?.timer && !editor?.submitting && !editor?.saving) return;
    event.preventDefault();
    event.returnValue = '';
  });
  if (cloud) {
    cloud.auth.onAuthStateChange((event, session) => {
      const changed = state.session?.user.id !== session?.user.id;
      if (changed && state.session) clearAccount();
      state.session = session;
      if (event === 'PASSWORD_RECOVERY') {
        state.recovery = true;
        if (!state.authBusy) setTimeout(() => go('reset'), 0);
      }
      if (event === 'SIGNED_OUT') clearAccount();
      if (changed && event !== 'INITIAL_SESSION' && !state.authBusy) setTimeout(() => void render(), 0);
    });
    state.authBusy = true;
    try {
      ({session: state.session} = await result(cloud.auth.getSession()));
      if (state.recovery) history.replaceState(null, '', '#reset');
      else if (otpCallback()) history.replaceState(null, '', location.pathname + location.search + '#confirm-email');
    } catch (error) {
      notify(error.message, true);
    } finally {
      state.authBusy = false;
    }
  }
  await render();
}

void initialize();
