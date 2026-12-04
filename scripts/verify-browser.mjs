import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import {manilaDate} from '../src/model.js';

const paths = [
  process.env.NURSYNC_BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium',
].filter(Boolean);
const executablePath = paths.find(existsSync);
if (!executablePath) throw new Error('Set NURSYNC_BROWSER_PATH to an installed Chromium or Microsoft Edge executable.');

const projectUrl = 'https://nursync-browser-test.example.test';
const publicOrigin = 'https://nursync-browser-test.example.org';
const id = '20000000-0000-4000-8000-000000000001';
const shareId = '20000000-0000-4000-8000-000000000007';
const cardId = '20000000-0000-4000-8000-000000000008';
const users = {id, email: 'nurse@example.test', aud: 'authenticated'};
const payload = Buffer.from(JSON.stringify({sub: id, exp: Math.floor(Date.now() / 1000) + 3600})).toString('base64url');
const authSession = {access_token: 'eyJhbGciOiJub25lIn0.' + payload + '.test', expires_in: 3600,
  refresh_token: 'token', token_type: 'bearer', user: users};
const cv = {id, revision: 0, template: 'clinical', data: {}, share_id: shareId, card_id: null,
  visible: false, share_contacts: false, share_card_photo: false};
const days = manilaDate();
const alerts = [];
const saved = [];
const savedPrograms = [];
const externalApplications = new Map();
const calendarEvents = [];
const portrait = await readFile(new URL('../src/assets/nurse-portrait.jpg', import.meta.url));
let photo = 'data:image/jpeg;base64,' + portrait.toString('base64');
const nurseProfile = {id, name: 'Ada Cruz, RN', data: {skills: 'BLS, Triage', years: 3}};
let catalogPublished = true;
let sourceListings = false;
let adminMode = false;
let employerMode = false;
let nursePlus = true;
const purchaseRequests = [];
let postedVacancy;
let wizardVacancy;
const listingDrafts = new Map();
const jobApplications = [];
const adminAccounts = Array.from({length: 12}, (_, index) => ({
  id: '40000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'),
  role: 'nurse', created_at: days, nurseName: 'Test Nurse ' + (index + 1),
  plus_until: index === 0 ? '2099-01-01T00:00:00Z' : null,
}));
const cancellations = [];

Object.assign(process.env, {
  VITE_SUPABASE_URL: projectUrl,
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  VITE_PUBLIC_ORIGIN: publicOrigin,
  VITE_GOOGLE_MAPS_API_KEY: 'browser-fixture-maps-key',
});
const server = await createServer({
  configFile: false,
  server: {port: 0, host: '127.0.0.1'},
});
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await chromium.launch({executablePath, headless: true});
  const context = await browser.newContext({acceptDownloads: true});
  await context.route('https://maps.googleapis.com/maps/api/js?**', (route) => route.fulfill({contentType:'application/javascript', body:`
    window.google = {maps: {
      Map: class { constructor(node) { this.node = node } addListener(type, callback) {
        this.node.addEventListener(type, () => callback({latLng:{toJSON:()=>({lat:14.33,lng:120.95})}}));
      } panTo() {} },
      marker: {AdvancedMarkerElement: class {}},
    }};
    window.nursyncDeliveryMapsReady();
  `}));
  const channels = new Map();
  async function wireRealtime(browserContext) {
    await browserContext.routeWebSocket('wss://nursync-browser-test.example.test/realtime/v1/websocket?**', (socket) => {
      const watches = new Map();
      channels.set(socket, watches);
      socket.onMessage((message) => {
        const [join, ref, topic, event, payload] = JSON.parse(message.toString());
        const response = {};
        if (event === 'phx_join') {
          const bindings = payload.config.postgres_changes.map((binding, index) => ({...binding, id: index + 1}));
          watches.set(topic, {join, bindings});
          response.postgres_changes = bindings;
        }
        if (event === 'phx_leave') watches.delete(topic);
        if (['phx_join', 'phx_leave', 'heartbeat'].includes(event)) {
          socket.send(JSON.stringify([join, ref, topic, 'phx_reply', {status: 'ok', response}]));
        }
      });
      socket.onClose(() => channels.delete(socket));
    });
  }
  async function change(table, type, filter) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      for (const [socket, watches] of channels) {
        for (const [topic, {join, bindings}] of watches) {
          const match = bindings.find((binding) => binding.table === table && binding.event === type && binding.filter === filter);
          if (!match) continue;
          socket.send(JSON.stringify([join, null, topic, 'postgres_changes', {ids: [match.id], data: {
            schema: 'public', table, type, columns: [], record: {},
          }}]));
          return;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Realtime subscription was not joined for ' + table);
  }
  await wireRealtime(context);
  await context.addInitScript(() => {
    window.pageEntries = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (options?.id === 'page-entry') window.pageEntries.push({element: this, delay: options.delay});
      return animate.call(this, keyframes, options);
    };
    window.NDEFReader = class extends EventTarget {
      async write(payload) { window.writtenCardUrl = payload.records[0].data; }
      async scan({signal}) {
        window.simulateNfcTap = (url) => {
          if (signal.aborted) return;
          this.dispatchEvent(Object.assign(new Event('reading'), {
            message: {records: [{recordType: 'url', data: new TextEncoder().encode(url)}]},
          }));
        };
      }
    };
  });
  const authEvents = [];
  const serveFixture = async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.postDataJSON() || {};
    let data;
    if (path.startsWith('/auth/v1/')) {
      authEvents.push({path, body});
      if (path === '/auth/v1/signup') data = {user: users};
      else if (path === '/auth/v1/recover' || path === '/auth/v1/resend') data = {};
      else if (path === '/auth/v1/user') data = {user: users};
      else if (path === '/auth/v1/token' || path === '/auth/v1/verify') data = authSession;
      else throw new Error('Unexpected auth request ' + path);
    } else if (path === '/rest/v1/members') {
      data = new URL(request.url()).searchParams.get('role') === 'neq.admin' ? adminAccounts
        : [{id, role: adminMode ? 'admin' : employerMode ? 'employer' : 'nurse', notify_applications: true, plus_until:nursePlus ? '2099-01-01T00:00:00Z' : null,
          ...(employerMode ? {employer_status: 'verified', verified_organization: 'Teaching Clinic'} : {})}];
    } else if (path === '/rest/v1/rpc/admin_nurse_names') {
      data = adminAccounts.map((account) => ({id: account.id, name: account.nurseName}));
    } else if (path === '/rest/v1/rpc/cancel_plus_subscription') {
      cancellations.push(body);
      adminAccounts.find((account) => account.id === body.member_id).plus_until = null;
      data = null;
    } else if (path === '/rest/v1/purchase_requests') {
      data = purchaseRequests;
    } else if (path === '/rest/v1/rpc/request_nfc_card') {
      purchaseRequests.push({id:cardId,item:'card',fulfillment:body.method,price_pesos:149,status:'pending',created_at:days,
        card_design:body.selected_design,delivery_lat:body.pin_lat,delivery_lng:body.pin_lng,cardholder_name:body.printed_name});
      assert.equal(body.delivery_address,'Sample delivery address');
      assert.deepEqual([body.selected_design,body.pin_lat,body.pin_lng],['pearl',14.33,120.95]);
      data = cardId;
    } else if (path === '/rest/v1/profiles') {
      if (request.method() === 'PATCH') {
        if (Object.hasOwn(body, 'photo')) photo = body.photo;
        if (Object.hasOwn(body, 'name')) nurseProfile.name = body.name;
        if (body.data) nurseProfile.data = body.data;
      }
      data = [{...nurseProfile, photo}];
    } else if (path === '/rest/v1/cvs') {
      if (request.method() === 'PATCH') {
        Object.assign(cv, body);
        cv.revision += 1;
      }
      data = [cv];
    } else if (path === '/rest/v1/rpc/set_cv_sharing') {
      cv.visible = body.make_visible;
      cv.share_contacts = body.include_contacts;
      cv.share_card_photo = body.include_card_photo ?? cv.share_card_photo;
      data = null;
    } else if (path === '/rest/v1/rpc/set_nfc_card') {
      cv.card_id = body.action === 'activate' ? cardId : null;
      data = cv.card_id;
    } else if (path === '/rest/v1/rpc/read_shared_cv') {
      const selected = body.from_card ? cv.card_id : cv.share_id;
      const {email, phone, ...publicFields} = cv.data;
      data = cv.visible && selected === body.token ? {
        template: cv.template, data: cv.share_contacts ? cv.data : publicFields,
        ...(body.from_card && cv.share_card_photo ? {photo} : {}),
      } : null;
    } else if (path === '/rest/v1/jobs') {
      const params = new URL(request.url()).searchParams;
      if (request.method() === 'POST') postedVacancy = {...body, id: '80000000-0000-4000-8000-000000000001', status: 'pending',
        employer_id: id, created_at: new Date().toISOString()};
      data = catalogPublished && !adminMode ? [{id: shareId, title: 'Staff nurse', company: 'Teaching Clinic', location: 'Manila', work_type: 'Full-time',
        market: 'Philippines', skills: ['BLS'], min_years: 2, status: 'published', employer_id: id, created_at: new Date().toISOString()}] : [];
      if (postedVacancy && (employerMode || postedVacancy.status === 'published')) data.push(postedVacancy);
      if (wizardVacancy && employerMode) data.push(wizardVacancy);
      if (params.has('id')) data = data.filter((job) => params.get('id') === 'eq.' + job.id);
    } else if (path === '/rest/v1/job_listing_drafts') {
      const params = new URL(request.url()).searchParams;
      if (request.method() === 'POST') listingDrafts.set(body.id, {...body, updated_at: new Date().toISOString()});
      data = [...listingDrafts.values()].filter((draft) => !params.has('id') || params.get('id') === 'eq.' + draft.id);
    } else if (path === '/rest/v1/rpc/submit_job_listing') {
      wizardVacancy = {...body.listing,id:body.draft_id,status:'pending',employer_id:id,company:'Teaching Clinic',created_at:new Date().toISOString()};
      listingDrafts.delete(body.draft_id);
      data = wizardVacancy.id;
    } else if (path === '/rest/v1/rpc/record_job_view' || path === '/rest/v1/employer_application_alerts') {
      data = [];
    } else if (path === '/rest/v1/job_leads') {
      data = sourceListings ? [{id: 1, title: 'Nurse I', company: 'Valenzuela Medical Center', location: 'Valenzuela City',
        work_type: 'Plantilla', salary: 'Salary Grade 15', deadline: days, qualifications: 'BS Nursing',
        description: 'Two vacancies.', search_link: true, source_url: 'https://recruitment.valmed.ph/apply-job'},
      {id: 2, title: 'Nurse I', company: 'PASAY CITY GENERAL HOSPITAL', location: 'Pasay City',
        qualifications: 'BS Nursing', description: 'See hospital posting.', source_url: 'https://pasay.gov.ph/peso-jobs/nurse-i/'}] : [];
    } else if (path === '/rest/v1/saved_jobs') {
      if (request.method() === 'POST') saved.push(body);
      data = saved;
    } else if (path === '/rest/v1/applications') {
      const jobFilter = new URL(request.url()).searchParams.get('job_id');
      data = jobApplications.filter((entry) => !jobFilter || jobFilter === 'eq.' + entry.job_id);
    } else if (path === '/rest/v1/rpc/submit_application') {
      jobApplications.push({id: cardId, job_id: body.job, candidate: 'Ada Cruz, RN', candidate_email: 'ada@example.test',
        created_at: days, note: body.cover_note, status: 'submitted', jobs: {title: 'Staff nurse'}});
      data = cardId;
    } else if (path === '/rest/v1/rpc/change_application') {
      const application = jobApplications.find(({id}) => id === body.application);
      Object.assign(application, {status: body.next_status, decision_message: body.decision_message});
      alerts.push({id: application.id, message: 'Application update for Staff nurse', detail: body.decision_message, created_at: days});
      data = null;
    } else if (path === '/rest/v1/career_events') {
      if (request.method() === 'POST') calendarEvents.push({id: cardId, ...body});
      if (request.method() === 'DELETE') calendarEvents.length = 0;
      data = calendarEvents;
    } else if (path === '/rest/v1/career_activity') {
      data = [];
    } else if (path === '/rest/v1/rpc/sync_career_reminders') {
      data = null;
    } else if (path === '/rest/v1/external_job_applications') {
      if (request.method() === 'POST') externalApplications.set(body.listing_key, {...body, created_at: new Date().toISOString()});
      if (request.method() === 'DELETE') {
        const key = new URL(request.url()).searchParams.get('listing_key');
        externalApplications.delete(key.slice(3));
      }
      data = [...externalApplications.values()];
    } else if (path === '/rest/v1/saved_cpd') {
      if (request.method() === 'POST') savedPrograms.push(body);
      if (request.method() === 'DELETE') savedPrograms.length = 0;
      data = savedPrograms;
    } else if (path === '/rest/v1/tickets') {
      data = [];
    } else if (path === '/rest/v1/notifications') {
      const params = new URL(request.url()).searchParams;
      if (params.get('read') === 'eq.false' && request.method() === 'GET') {
        const unread = alerts.filter((entry) => !entry.read && !entry.dismissed);
        return route.fulfill({json: unread.slice(0, 3), headers: {'Content-Range': '*/' + unread.length, 'Access-Control-Expose-Headers': 'Content-Range'}});
      }
      if (request.method() === 'PATCH') alerts.forEach((entry) => Object.assign(entry, body));
      data = alerts;
    } else if (path === '/rest/v1/cpd_listings') {
      data = catalogPublished ? [{id: shareId, title: 'Patient Safety', provider: 'Teaching Center', kind: 'Webinar', mode: 'Online',
        units: 2, accreditation: 'QA TEST', fee: 'Free', start_date: days, registration_url: 'https://example.test/registration'}] : [];
      if (sourceListings) data.push({id: cardId, title: 'Imported Nursing Conference', provider: 'External Organizer', kind: 'Conference',
        mode: 'In person', units: null, source_listing: true, accreditation: 'CPD approval pending', fee: 'See provider',
        start_date: days, venue: 'Iloilo City', schedule: '4 hours', registration_url: 'https://example.test/conference'});
    } else {
      throw new Error('Unexpected test request ' + request.method() + ' ' + path);
    }
    await route.fulfill({json: data});
  };
  await context.route(projectUrl + '/**', serveFixture);
  const jooblePhotoFixtures = [
    ['Company Nurse', 'workplace-screening'],
    ['Occupational Health Nurse', 'workplace-vitals'],
    ['USRN (Registered Nurse)', 'nurse-portrait'],
    ['Nurse Interviewer (Risk Assessment)', 'health-assessment'],
    ['Remote Triage Nurse', 'telehealth'],
  ];
  await context.route('**/api/jooble', (route) => route.fulfill({json: {
    enabled: true, jobs: [
      {title: 'Clinic Nurse', company: 'Partner clinic', location: 'Cebu', link: 'https://ph.jooble.org/jdp/123'},
      ...jooblePhotoFixtures.map(([title], index) => ({
        title, company: 'Partner employer', location: 'Manila', link: 'https://ph.jooble.org/jdp/' + (124 + index),
      })),
    ],
  }}));
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const shown = (locator) => locator.waitFor({state: 'visible', timeout: 12000});
  const gone = (locator) => locator.waitFor({state: 'hidden', timeout: 12000});
  const faqVisitor = await browser.newPage({viewport: {width: 375, height: 750}});
  const faqRequests = [];
  await faqVisitor.route('**/api/faq-chat', async (route) => {
    faqRequests.push(route.request().postDataJSON().messages);
    if (faqRequests.length === 3) {
      await route.fulfill({status: 503, json: {error: 'The FAQ assistant is not available yet.'}});
      return;
    }
    await route.fulfill({json: {answer: faqRequests.length === 1 ? 'Save your CV, then enable sharing.' : 'Open My NFC Card.'}});
  });
  await faqVisitor.goto(base + '#faq');
  const faqQuestion = faqVisitor.getByLabel('Your question');
  const ask = faqVisitor.getByRole('button', {name: 'Ask assistant'});
  const faqLog = faqVisitor.getByRole('log', {name: 'FAQ conversation'});
  await faqQuestion.fill('How do I share my CV?');
  await ask.click();
  await shown(faqLog.getByText('Save your CV, then enable sharing.'));
  await faqQuestion.fill('Where do I do that?');
  await ask.click();
  await shown(faqLog.getByText('Open My NFC Card.'));
  assert.deepEqual(faqRequests[1].map(({role}) => role), ['user', 'assistant', 'user']);
  await faqQuestion.fill('What can I ask?');
  await ask.click();
  await shown(faqVisitor.getByText('The FAQ assistant is not available yet.'));
  assert.equal(await faqQuestion.inputValue(), 'What can I ask?');
  await shown(faqVisitor.getByText('What is NURSYNC?', {exact: true}));
  await faqVisitor.goto(base + '#home');
  await gone(ask);
  await faqVisitor.close();
  async function checkCvPreview(name) {
    const preview = page.getByRole('region', {name, exact: true});
    await shown(preview);
    assert.deepEqual(await preview.evaluate((frame) => {
      frame.scrollTop = 80;
      return {
        scrolls: frame.scrollTop > 0,
        fits: frame.scrollWidth <= frame.clientWidth,
        documentTypeSize: getComputedStyle(frame.querySelector('.resume')).fontSize,
      };
    }), {scrolls: true, fits: true, documentTypeSize: '14px'});
  }

  await page.goto(base);
  const intro = page.locator('.brand-intro.intro-ready');
  await shown(intro);
  assert.equal(await intro.evaluate((element) => getComputedStyle(element).animationDuration), '2.8s');
  await shown(page.getByRole('heading', {name: /Sync your skills/}));
  await gone(page.locator('.brand-intro'));
  await page.waitForFunction(() => document.querySelector('.landing-photo')?.naturalWidth > 0);
  assert.match(await page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage), /nursing-team/);
  await shown(page.locator('.public-nav').getByRole('link', {name: 'Find Jobs'}));
  await page.getByLabel('Role, employer, or city').fill('Cebu');
  await page.getByRole('button', {name: 'Search jobs'}).click();
  await shown(page.getByRole('heading', {name: 'Clinic Nurse'}));
  assert.match(await page.locator('.jobs-banner').evaluate((banner) => getComputedStyle(banner).backgroundImage), /nursing-team/);
  await gone(page.getByRole('heading', {name: 'Staff nurse'}));
  assert.ok(await page.evaluate(() => {
    const entries = window.pageEntries.filter(({element}) => element.isConnected);
    return entries.some(({element, delay}) => element.matches('.jobs-banner') && delay === 0)
      && entries.some(({element, delay}) => element.matches('#jooble-results article') && delay > 0);
  }));
  await page.getByRole('button', {name: 'Reset', exact: true}).click();
  await shown(page.getByRole('heading', {name: 'Staff nurse'}));
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.getByRole('link', {name: 'CV Creator', exact: true}).click();
  await shown(page.getByRole('heading', {name: 'CV Creator', exact: true}));
  assert.equal(await page.evaluate(() => window.pageEntries.some(({element}) => element.isConnected)), false);
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await page.getByLabel('Full name and credentials').fill('Ada Cruz, RN');
  await page.getByLabel('Professional summary').fill('A bilingual nurse with community experience.');
  await page.getByLabel('Professional email').fill('private@example.test');
  assert.deepEqual(await page.getByLabel('Template').locator('option').evaluateAll((options) => options.map((option) => option.value)), ['clinical','classic']);
  await page.getByLabel('Template').selectOption('classic');
  await shown(page.locator('#cv-preview .resume-classic'));
  const pdfPending = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Download PDF'}).click();
  const pdf = await pdfPending;
  assert.equal(pdf.suggestedFilename(), 'Ada-Cruz-RN-CV.pdf');
  const guestPdfBytes = (await readFile(await pdf.path())).toString('latin1');
  assert.ok(guestPdfBytes.startsWith('%PDF-'));
  assert.doesNotMatch(guestPdfBytes, /\/Subtype \/Image/);

  await page.getByRole('link', {name: 'Log in to save'}).click();
  await page.getByLabel('Email address').fill(users.email);
  await page.getByLabel('Password').fill('fake-password-for-test');
  await page.getByRole('button', {name: 'Log in'}).click();
  await page.getByLabel('Template').selectOption('executive');
  await page.getByLabel('Clinical and work experience').fill('Staff Nurse\nTeaching Clinic\nCoordinated patient intake and care plans.');
  await page.getByLabel('Educational background').fill('Bachelor of Science in Nursing');
  await page.getByLabel('Professional skills', {exact: true}).fill('Triage\nPatient education');
  const extraCVFields = [
    ['School or current institution', 'Teaching College'],
    ['Technical skills', 'Clinical charting'],
    ['Languages', 'English and Filipino'],
    ['Academic recognitions', 'Academic distinction'],
    ['General patient care', 'Vital signs'],
    ['Critical patient care', 'Airway assessment'],
    ['Research involvement', 'Patient education study'],
    ['Seminars attended', 'Infection prevention'],
    ['Leadership and organizational involvement', 'Student council'],
  ];
  for (const [label, value] of extraCVFields) {
    await page.getByLabel(label, {exact: true}).fill(value);
    await shown(page.locator('#cv-preview').getByText(value, {exact: true}));
  }
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', {name: 'Fill from nurse profile'}).click();
  await shown(page.locator('#cv-preview').getByText('BLS, Triage', {exact: true}));
  assert.equal(await page.getByLabel('Leadership and organizational involvement').inputValue(), 'Student council');
  await shown(page.locator('#cv-preview .resume-executive .executive-sidebar'));
  await page.waitForFunction(() => document.querySelector('#cv-preview .resume-photo')?.naturalWidth > 0);
  const photoPdfPending = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Download PDF'}).click();
  const executivePdf = await photoPdfPending;
  const executiveBytes = (await readFile(await executivePdf.path())).toString('latin1');
  assert.match(executiveBytes, /\/Subtype \/Image/);
  assert.match(executiveBytes, /\/ShadingType 2/);
  await page.getByRole('button', {name: 'Save and share CV'}).click();
  await shown(page.getByText('CV saved.', {exact: true}));
  await page.getByLabel('Allow anyone with the link to view my CV').check();
  await page.getByRole('button', {name: 'Save visibility'}).click();
  await shown(page.getByAltText('QR code for the direct CV link'));
  await page.getByRole('button', {name: 'Activate card link'}).click();
  const direct = await page.getByLabel('Shareable URL').inputValue();
  const card = await page.getByLabel('NFC card URL').inputValue();
  assert.equal(direct, publicOrigin + '/?cv=' + shareId);
  assert.equal(card, publicOrigin + '/?card=' + cardId);
  await page.getByRole('button', {name: 'Write NFC card'}).click();
  await shown(page.getByText('Card written. Tap it on a compatible phone to open the CV.'));
  assert.equal(await page.evaluate(() => window.writtenCardUrl), card);
  const verifyCard = page.getByRole('button', {name: 'Verify NFC card'});
  await verifyCard.click();
  await page.evaluate((url) => window.simulateNfcTap(url), card);
  await shown(page.getByText('Card verified. It contains your current NURSYNC card link.'));
  await verifyCard.click();
  await page.evaluate(() => window.simulateNfcTap('https://example.test/another-card'));
  await shown(page.getByText(/This card has a different or missing URL/));
  await verifyCard.click();
  await page.getByRole('button', {name: 'Cancel', exact: true}).click();
  await shown(page.getByText('NFC operation stopped.'));

  const visitorContext = await browser.newContext();
  await wireRealtime(visitorContext);
  await visitorContext.route(projectUrl + '/**', serveFixture);
  const visitor = await visitorContext.newPage();
  visitor.on('pageerror', (error) => errors.push(error.message));
  await visitor.goto(base + '?cv=' + shareId);
  await shown(visitor.getByRole('heading', {name: 'Ada Cruz, RN'}));
  const openSidebar = page.getByRole('button', {name: 'Open sidebar', exact: true});
  const closeSidebar = page.getByRole('button', {name: 'Close sidebar', exact: true});
  const sidebar = page.locator('#desktop-sidebar');
  await shown(openSidebar);
  await gone(sidebar);
  assert.equal(await openSidebar.getAttribute('aria-expanded'), 'false');
  const icon = await openSidebar.boundingBox();
  assert.ok(icon.x < 40 && icon.width === icon.height);
  await page.mouse.move(350, 220);
  await page.mouse.move(2, 220);
  await shown(sidebar);
  assert.equal(await closeSidebar.getAttribute('aria-expanded'), 'true');
  await page.mouse.move(350, 220);
  await gone(sidebar);
  await openSidebar.click();
  await shown(sidebar);
  assert.equal(await closeSidebar.getAttribute('aria-expanded'), 'true');
  await closeSidebar.click();
  await gone(sidebar);
  await shown(visitor.locator('.resume-executive .executive-sections'));
  await shown(visitor.getByText('Patient education study', {exact: true}));
  await gone(visitor.getByText('private@example.test'));
  await gone(visitor.locator('.resume-photo'));
  await visitor.goto(base + '?card=' + cardId);
  await shown(visitor.locator('.resume-executive'));
  await gone(visitor.locator('.resume-photo'));
  await shown(page.getByText('Your saved profile picture is hidden on the NFC CV.'));
  photo = null;
  await change('profiles', 'UPDATE', 'id=eq.' + id);
  await shown(page.getByText(/No profile picture is saved/));
  await page.getByRole('link', {name: 'Add a profile picture'}).click();
  await page.getByLabel('Profile picture', {exact: true}).setInputFiles({name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: portrait});
  await page.getByRole('button', {name: 'Save profile'}).click();
  await shown(page.getByText('Profile saved.', {exact: true}));
  assert.ok(photo.startsWith('data:image/jpeg;base64,'));
  await page.goto(base + '#nfc');
  await page.getByRole('button', {name: 'Change photo visibility'}).click();
  assert.equal(await page.getByLabel('Show my profile picture on the NFC CV').evaluate((input) => input === document.activeElement), true);
  await page.getByLabel('Show my profile picture on the NFC CV').check();
  await shown(page.getByText(/Preview only\. Select Save visibility/));
  await shown(page.locator('.public-preview .resume-photo'));
  assert.equal(cv.share_card_photo, false);
  await page.getByRole('button', {name: 'Save visibility'}).click();
  await gone(page.getByText(/Preview only\. Select Save visibility/));
  await visitor.evaluate(() => window.dispatchEvent(new Event('online')));
  await visitor.waitForFunction(() => document.querySelector('.resume-photo')?.naturalWidth > 0);
  await visitor.goto(base + '?cv=' + shareId);
  await shown(visitor.locator('.resume-executive'));
  await gone(visitor.locator('.resume-photo'));
  await page.getByRole('link', {name: 'Edit CV', exact: true}).click();
  await page.getByLabel('Template').selectOption('nursing');
  await page.getByText('Template colors', {exact: true}).click();
  const setCvColor = async (label, value) => page.getByLabel(label, {exact: true}).filter({visible: true}).fill(value);
  await setCvColor('Header background', '#5e354b');
  await setCvColor('Photo border', '#f4b860');
  await setCvColor('Sidebar background', '#faecf3');
  assert.equal(await page.locator('#cv-preview .executive-name').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(94, 53, 75)');
  await page.getByLabel('Template').selectOption('modern');
  await setCvColor('Name', '#400030');
  await page.getByRole('button', {name: 'Reset template colors'}).click();
  assert.equal(await page.getByLabel('Name', {exact: true}).filter({visible: true}).inputValue(), '#294b80');
  await page.getByLabel('Template').selectOption('nursing');
  assert.equal(await page.getByLabel('Header background', {exact: true}).filter({visible: true}).inputValue(), '#5e354b');
  await page.getByLabel('Professional summary').fill('Updated CV for cross-device sharing.');
  await change('cvs', 'UPDATE', 'id=eq.' + id);
  await shown(page.getByRole('button', {name: 'Refresh data'}));
  assert.equal(await page.getByLabel('Professional summary').inputValue(), 'Updated CV for cross-device sharing.');
  await shown(page.locator('#cv-preview .resume-nursing'));
  await checkCvPreview('Live preview');
  await page.setViewportSize({width: 1440, height: 900});
  const cvLayout = () => page.locator('.cv-grid').evaluate((grid) => {
    const [editor, preview] = [...grid.children].map((panel) => panel.getBoundingClientRect());
    const [name, headline] = [...grid.querySelector('.cv-field-grid').querySelectorAll('.field')].slice(0, 2)
      .map((field) => field.getBoundingClientRect());
    return {
      usesWidth: grid.getBoundingClientRect().width >= innerWidth * .9,
      editorWider: editor.width > preview.width,
      fieldsSideBySide: name.top === headline.top && headline.left > name.left,
      previewSticky: getComputedStyle(grid.lastElementChild).position === 'sticky',
    };
  });
  assert.deepEqual(await cvLayout(), {usesWidth: true, editorWider: true, fieldsSideBySide: true, previewSticky: true});
  await page.setViewportSize({width: 390, height: 780});
  assert.deepEqual(await cvLayout(), {usesWidth: true, editorWider: false, fieldsSideBySide: false, previewSticky: false});
  await page.setViewportSize({width: 1280, height: 720});
  const nursingPdfPending = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Download PDF'}).click();
  const nursingPdf = await nursingPdfPending;
  assert.match((await readFile(await nursingPdf.path())).toString('latin1'), /\/Subtype \/Image/);
  await page.getByRole('button', {name: 'Save and share CV'}).click();
  await shown(page.getByText('CV saved.', {exact: true}));
  await visitor.evaluate(() => window.dispatchEvent(new Event('online')));
  await shown(visitor.getByText('Updated CV for cross-device sharing.'));
  await shown(visitor.locator('.resume-nursing'));
  assert.equal(await page.getByLabel('NFC card URL').inputValue(), card);
  await shown(page.locator('.public-preview .resume-nursing .resume-photo'));
  await checkCvPreview('NFC CV preview');
  await page.setViewportSize({width: 390, height: 780});
  await checkCvPreview('NFC CV preview');
  await page.setViewportSize({width: 1280, height: 720});
  await visitor.goto(base + '?card=' + cardId);
  await shown(visitor.locator('.resume-nursing .resume-photo'));
  assert.equal(await visitor.locator('.resume-nursing .executive-name').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(94, 53, 75)');
  await page.getByLabel('Show my profile picture on the NFC CV').uncheck();
  await page.getByRole('button', {name: 'Save visibility'}).click();
  await gone(page.locator('.public-preview .resume-photo'));
  await visitor.evaluate(() => window.dispatchEvent(new Event('online')));
  await gone(visitor.locator('.resume-photo'));
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', {name: 'Revoke card link'}).click();
  await gone(page.getByLabel('NFC card URL'));
  await visitor.goto(base + '?card=' + cardId);
  await shown(visitor.getByRole('heading', {name: 'CV unavailable'}));
  await visitor.goto(base + '?cv=' + shareId);
  await shown(visitor.getByRole('heading', {name: 'Ada Cruz, RN'}));
  await openSidebar.click();
  await page.getByRole('link', {name: 'Find Jobs', exact: true}).click();
  await gone(sidebar);
  await shown(page.getByRole('heading', {name: 'Staff nurse'}));
  await shown(page.getByRole('heading', {name: 'Clinic Nurse'}));
  const joobleCards = page.locator('#jooble-results article');
  const clinicCard = joobleCards.filter({has: page.getByRole('heading', {name: 'Clinic Nurse', exact: true})});
  assert.equal(await clinicCard.getByRole('link', {name: 'View on Jooble'}).getAttribute('href'), 'https://ph.jooble.org/jdp/123');
  for (const [title, photo] of jooblePhotoFixtures) {
    const card = joobleCards.filter({has: page.getByRole('heading', {name: title, exact: true})});
    const image = card.locator('.catalog-card-photo');
    assert.ok((await image.getAttribute('src')).includes(photo));
  }
  await page.setViewportSize({width: 390, height: 844});
  await clinicCard.getByRole('button', {name: 'Mark as applied'}).click();
  const appliedClinic = clinicCard.getByRole('link', {name: 'Applied · View tracker'});
  await shown(appliedClinic);
  await page.reload();
  await appliedClinic.click();
  const trackedClinic = page.getByRole('article').filter({has: page.getByRole('heading', {name: 'Clinic Nurse', exact: true})});
  await shown(trackedClinic.getByRole('link', {name: 'Open original listing'}));
  assert.equal(await trackedClinic.getByRole('link', {name: 'Open original listing'}).getAttribute('href'), 'https://ph.jooble.org/jdp/123');
  await trackedClinic.getByRole('button', {name: 'Remove from tracker'}).click();
  await gone(trackedClinic);
  sourceListings = true;
  await page.goto(base + '#jobs?search=Pasay');
  await page.locator('#job-leads').getByRole('button', {name: 'Mark as applied'}).click();
  await page.locator('#job-leads').getByRole('link', {name: 'Applied · View tracker'}).click();
  await shown(page.getByRole('heading', {name: 'Nurse I', exact: true}));
  await page.getByRole('button', {name: 'Remove from tracker'}).click();
  await shown(page.getByText('No applications tracked yet.'));
  sourceListings = false;
  catalogPublished = false;
  await page.goto(base + '#swipe');
  const swipeCard = page.locator('[data-swipe-id]');
  await shown(swipeCard.getByText('Sample job', {exact: true}));
  for (const [width, height] of [[390, 844], [360, 620]]) {
    await page.setViewportSize({width, height});
    const stage = await page.locator('.swipe-stage').boundingBox();
    const card = await swipeCard.boundingBox();
    const photoBounds = await swipeCard.locator('.catalog-card-photo').boundingBox();
    const buttons = await page.locator('.swipe-actions').boundingBox();
    assert.ok(stage.height >= height * .75, `Swipe area is too short at ${width}×${height}`);
    assert.ok(card.width >= width * .9, `Swipe card is too narrow at ${width}×${height}`);
    assert.ok(photoBounds.height >= 112, `Swipe photo is too short at ${width}×${height}`);
    assert.ok(buttons.y + buttons.height <= height, `Swipe buttons end at ${buttons.y + buttons.height} in a ${width}×${height} viewport (stage starts at ${stage.y} and is ${stage.height} tall)`);
  }
  await page.setViewportSize({width: 390, height: 844});
  catalogPublished = true;
  await page.reload();
  await shown(swipeCard.getByRole('heading', {name: 'Staff nurse'}));
  const swipe = async (distance) => {
    await swipeCard.scrollIntoViewIfNeeded();
    const position = await swipeCard.boundingBox();
    const x = position.x + position.width / 2;
    const y = position.y + Math.min(120, position.height / 2);
    assert.equal(await page.evaluate(({x, y}) => Boolean(document.elementFromPoint(x, y)?.closest('[data-swipe-id]')), {x, y}), true);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, {steps: 6});
    assert.equal(await swipeCard.getAttribute('data-swipe-direction'), distance > 0 ? 'right' : 'left');
    await page.mouse.up();
  };
  await swipe(-90);
  await shown(page.getByText('You’re caught up on new vacancies.'));
  assert.equal(saved.length, 0);
  await page.getByRole('button', {name: 'Review skipped jobs'}).click();
  await shown(swipeCard);
  await swipe(90);
  await shown(page.getByText('You’re caught up on new vacancies.'));
  assert.deepEqual(saved, [{job_id: shareId}]);
  await page.setViewportSize({width: 1280, height: 720});
  await page.getByRole('link', {name: 'View saved jobs'}).click();
  await shown(page.getByRole('heading', {name: 'Staff nurse'}));
  assert.equal(await page.getByLabel('Show').inputValue(), 'saved');
  await page.getByLabel('Show').selectOption('all');
  await page.getByLabel('Location filter').selectOption('International');
  await shown(page.getByText('No jobs match your search.'));
  await gone(page.getByRole('heading', {name: 'Nursing jobs from Jooble'}));
  const jobActions = page.locator('.jobs-banner .actions');
  assert.deepEqual(await jobActions.evaluate((group) => {
    const [swipe, recommendations] = [...group.children].map((link) => link.getBoundingClientRect());
    return {aligned: swipe.top === recommendations.top, close: recommendations.left - swipe.right < 16};
  }), {aligned: true, close: true});
  await page.getByRole('link', {name: 'Job recommendations'}).click();
  await shown(page.getByText(/2 of 2 listed criteria met/));
  await openSidebar.click();
  await page.getByRole('link', {name: 'CPD Finder', exact: true}).click();
  await shown(page.getByRole('link', {name: 'Register with provider'}));
  await page.setViewportSize({width: 390, height: 844});
  await page.getByRole('link', {name: 'Swipe programs'}).click();
  await shown(swipeCard.getByRole('heading', {name: 'Patient Safety', exact: true}));
  assert.equal(await swipeCard.getByRole('link', {name: 'Register with provider'}).getAttribute('href'), 'https://example.test/registration');
  await swipe(-90);
  await shown(page.getByText('You’re caught up on new programs.'));
  assert.equal(savedPrograms.length, 0);
  await page.getByRole('button', {name: 'Review skipped programs'}).click();
  await shown(swipeCard);
  await swipe(90);
  await shown(page.getByText('You’re caught up on new programs.'));
  assert.deepEqual(savedPrograms, [{cpd_id: shareId}]);
  await page.getByRole('link', {name: 'View saved programs'}).click();
  await page.reload();
  await shown(page.getByRole('link', {name: 'Register with provider'}));
  await page.getByRole('button', {name: 'Remove from saved'}).click();
  await shown(page.getByText('You have no saved CPD programs.'));
  assert.equal(savedPrograms.length, 0);
  await page.getByRole('link', {name: 'Browse programs', exact: true}).click();
  await page.setViewportSize({width: 1280, height: 720});
  await shown(page.getByRole('heading', {name: 'CPD Finder', exact: true}));
  await shown(page.getByRole('link', {name: 'Register with provider'}));
  await page.getByLabel('Delivery format').selectOption('Hybrid');
  await shown(page.getByText('No CPD listings match your search.'));
  await openSidebar.click();
  await page.getByRole('link', {name: 'Notifications', exact: true}).click();
  await shown(page.locator('main').getByText('You’re all caught up.'));
  alerts.push({id: shareId, message: 'Interview invitation for Staff nurse', created_at: new Date().toISOString(), read: false});
  await change('notifications', 'INSERT', 'nurse_id=eq.' + id);
  await shown(page.locator('main').getByText('Interview invitation for Staff nurse'));
  const notificationBell = page.locator('summary[aria-label="Open notifications, 1 unread"]');
  await notificationBell.click();
  await shown(page.getByRole('link', {name: 'View all notifications'}));
  await notificationBell.click();
  await page.getByRole('button', {name: 'Mark all as read'}).click();
  await shown(page.locator('summary[aria-label="Open notifications, 0 unread"]'));
  alerts.push({id:cardId,message:'Your application for Staff nurse is now hired',created_at:new Date().toISOString(),read:false});
  alerts.push({id:'ccccc000-0000-4000-8000-000000000001',message:'Your application for Clinic Nurse is now declined',created_at:new Date().toISOString(),read:false});
  await change('notifications','INSERT','nurse_id=eq.' + id);
  await shown(page.locator('.topbar .header-alert'));
  await shown(page.locator('main .notification-declined'));
  await page.locator('main').getByRole('button',{name:'You were hired!',exact:true}).click();
  await shown(page.locator('.hire-confetti'));
  await openSidebar.click();
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('link', {name: 'Home', exact: true}).click();
  await shown(page.getByRole('heading', {name: /Welcome,/}));
  await shown(page.getByRole('heading', {name: 'Career Snapshot'}));
  const snapshot = page.getByRole('region', {name: 'Career Snapshot'});
  assert.equal(await snapshot.locator('.metric').count(), 3);
  assert.equal(await snapshot.getByRole('link', {name: 'View career insights'}).getAttribute('href'), '#insights');
  await page.setViewportSize({width: 320, height: 780});
  assert.ok(await snapshot.evaluate((panel) => {
    const grid = panel.querySelector('.career-metrics');
    const [profile, jobs, applications] = [...grid.children].map((metric) => metric.offsetTop);
    return grid.scrollWidth <= grid.clientWidth && profile === jobs && jobs === applications;
  }));
  await page.setViewportSize({width: 1280, height: 720});
  await page.getByRole('link', {name: 'Open calendar'}).click();
  await page.setViewportSize({width: 390, height: 780});
  await page.getByLabel('Event title').fill('Prepare for nursing interview');
  await page.getByRole('button', {name: 'Save event'}).click();
  await shown(page.getByRole('heading', {name: 'Prepare for nursing interview'}));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.reload();
  await shown(page.getByRole('heading', {name: 'Prepare for nursing interview'}));
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Export .ics'}).click();
  assert.equal((await download).suggestedFilename(), 'nursync-event.ics');
  await page.getByRole('link', {name: 'Edit event'}).click();
  await page.getByRole('button', {name: 'Delete event'}).click();
  await gone(page.getByRole('heading', {name: 'Prepare for nursing interview'}));
  await page.setViewportSize({width: 1280, height: 720});
  await page.goto(base + '#jobs');
  await shown(page.getByRole('heading', {name: 'Staff nurse'}));
  await openSidebar.click();
  await page.keyboard.press('Escape');
  await gone(sidebar);
  assert.equal(await openSidebar.evaluate((button) => document.activeElement === button), true);
  await page.locator('.job-board-filters').evaluate((filters) => Promise.all(filters.getAnimations().map((motion) => motion.finished)));
  const filtersBox = await page.locator('.job-board-filters').boundingBox();
  const resultsBox = await page.locator('.job-board-results').boundingBox();
  assert.ok(filtersBox.y + filtersBox.height <= resultsBox.y);
  assert.equal(filtersBox.width, resultsBox.width);
  const firstJobCard = page.locator('#job-results .catalog-card').first();
  const wideCard = await firstJobCard.boundingBox();
  await openSidebar.click();
  await page.mouse.move(350, 220);
  assert.equal(wideCard.width, (await firstJobCard.boundingBox()).width);
  await shown(sidebar);
  await page.setViewportSize({width: 390, height: 780});
  await gone(closeSidebar);
  assert.ok((await page.locator('.job-board-filters').boundingBox()).y < (await page.locator('.job-board-results').boundingBox()).y);
  await page.setViewportSize({width: 1280, height: 720});
  await gone(page.getByRole('button', {name: 'Menu', exact: true}));
  await page.getByRole('link', {name: 'CV Creator', exact: true}).click();
  await shown(page.getByRole('heading', {name: 'CV Creator', exact: true}));
  await page.setViewportSize({width: 360, height: 620});
  await page.evaluate(() => window.scrollTo(0, 600));
  const toggle = page.getByRole('button', {name: 'Menu', exact: true});
  const menu = page.getByRole('navigation', {name: 'Mobile navigation'});
  await toggle.click();
  const menuBox = await menu.boundingBox();
  assert.ok(menuBox.y >= 0 && menuBox.y + menuBox.height <= 620);
  assert.ok(await page.evaluate(() => scrollY) > 500);
  await page.keyboard.press('Escape');
  await gone(menu);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await toggle.evaluate((button) => document.activeElement === button), true);
  await toggle.click();
  await menu.getByRole('link', {name: 'CV Creator', exact: true}).click();
  await gone(menu);
  await toggle.click();
  await menu.getByRole('link', {name: 'FAQ', exact: true}).click();
  await page.getByText('Who can I contact if I have questions or concerns?', {exact: true}).click();
  await shown(page.getByText(/For questions, technical concerns/));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  catalogPublished = false;
  await visitor.goto(base + '#jobs');
  await shown(visitor.getByRole('heading', {name: 'Community Health Nurse'}));
  assert.equal(await visitor.getByText('Sample job', {exact: true}).count(), 4);
  assert.equal(await visitor.locator('#job-results .catalog-card-photo').evaluateAll((photos) => new Set(photos.map((photo) => photo.src)).size), 4);
  await visitor.locator('#job-results .catalog-card-photo').first().scrollIntoViewIfNeeded();
  await visitor.waitForFunction(() => document.querySelector('#job-results .catalog-card-photo')?.naturalWidth > 0);
  assert.equal(await visitor.locator('#job-results a').count(), 0);
  await visitor.getByLabel('Location filter').selectOption('International');
  await shown(visitor.getByRole('heading', {name: 'Critical Care Nurse'}));
  assert.equal(await visitor.getByText('Sample job', {exact: true}).count(), 1);
  await visitor.goto(base + '#cpd');
  await shown(visitor.getByRole('heading', {name: 'Patient Safety and Medication Checks'}));
  assert.match(await visitor.locator('.cpd-banner').evaluate((banner) => getComputedStyle(banner).backgroundImage), /clinical-learning/);
  for (const [width, height] of [[390, 844], [360, 620]]) {
    await visitor.setViewportSize({width, height});
    const card = visitor.locator('#cpd-results .catalog-card').first();
    const cardBounds = await card.boundingBox();
    const photoBounds = await card.locator('.catalog-card-photo').boundingBox();
    assert.ok(cardBounds.width >= width * .9 && cardBounds.height >= height * .77);
    assert.ok(photoBounds.height >= 144);
    assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.equal(await visitor.getByText('Sample program', {exact: true}).count(), 4);
  assert.equal(await visitor.locator('#cpd-results .catalog-card-photo').evaluateAll((photos) => new Set(photos.map((photo) => photo.src)).size), 4);
  await visitor.locator('#cpd-results .catalog-card-photo').first().scrollIntoViewIfNeeded();
  await visitor.waitForFunction(() => document.querySelector('#cpd-results .catalog-card-photo')?.naturalWidth > 0);
  assert.equal(await visitor.locator('#cpd-results a').count(), 0);
  await visitor.getByLabel('Delivery format').selectOption('Hybrid');
  await shown(visitor.getByRole('heading', {name: 'Triage and Escalation Essentials'}));
  assert.equal(await visitor.getByText('Sample program', {exact: true}).count(), 1);
  await shown(visitor.getByRole('link', {name: 'PRC CPDAS'}));
  sourceListings = true;
  await visitor.goto(base + '#jobs?search=Valenzuela');
  await shown(visitor.getByRole('heading', {name: 'Nurse I', exact: true}));
  assert.equal(await visitor.getByRole('link', {name: 'Search source listings'}).getAttribute('href'), 'https://recruitment.valmed.ph/apply-job');
  assert.equal(await visitor.locator('#job-leads .catalog-card-photo').getAttribute('alt'), '');
  await visitor.getByLabel('Location filter').selectOption('International');
  await gone(visitor.getByRole('heading', {name: 'Nurse I', exact: true}));
  await visitor.goto(base + '#jobs?search=Pasay');
  const hospitalPhoto = visitor.getByRole('img', {name: 'Pasay City General Hospital'});
  await hospitalPhoto.scrollIntoViewIfNeeded();
  await visitor.waitForFunction(() => document.querySelector('#job-leads .job-site-photo img')?.naturalWidth > 0);
  await shown(visitor.getByRole('link', {name: 'Photo by Gdfrdymldo1999'}));
  await visitor.goto(base + '#cpd');
  await shown(visitor.getByRole('heading', {name: 'Imported Nursing Conference'}));
  await shown(visitor.getByText('CPD approval pending', {exact: true}));
  await gone(visitor.getByText('null CPD units'));
  assert.equal(await visitor.getByRole('link', {name: 'View program source'}).getAttribute('href'), 'https://example.test/conference');
  sourceListings = false;
  catalogPublished = true;

  await visitor.goto(base + '#home');
  await shown(visitor.getByRole('heading', {name: /Sync your skills/}));
  await shown(visitor.getByRole('link', {name:'Try Premium for P249/month', exact:true}));
  for (const width of [320, 375, 390, 430]) {
    await visitor.setViewportSize({width, height: 750});
    const geometry = await visitor.locator('.top-actions').evaluate((actions) => {
      const [signup, menu] = [...actions.children].slice(-2).map((button) => button.getBoundingClientRect());
      return {aligned: signup.top === menu.top, fits: document.documentElement.scrollWidth <= innerWidth};
    });
    assert.deepEqual(geometry, {aligned: true, fits: true});
  }
  await visitor.getByRole('button', {name: 'Menu', exact: true}).click();
  await shown(visitor.getByRole('navigation', {name: 'Mobile navigation'}).getByRole('link', {name: 'Log in'}));
  await visitor.setViewportSize({width: 1280, height: 720});

  await visitor.goto(base + '#signup?role=employer');
  assert.equal(await visitor.getByLabel('Account type').inputValue(), 'employer');
  await visitor.getByLabel('Full name').fill('Test Employer');
  await visitor.getByLabel('Email address').fill('employer@example.test');
  await visitor.getByLabel(/Password \(at least/).fill('new-password-for-test');
  await visitor.getByRole('button', {name: 'Create an account', exact: true}).click();
  await shown(visitor.getByText(/Check your inbox for the verification email/));
  assert.equal(authEvents.find((event) => event.path === '/auth/v1/signup').body.data.role, 'employer');
  await visitor.getByRole('link', {name: 'Resend verification', exact: true}).click();
  await visitor.getByLabel('Email address').fill(users.email);
  await visitor.getByRole('button', {name: 'Resend verification email'}).click();
  await shown(visitor.getByText(/If verification is pending/));
  await visitor.getByRole('link', {name: 'Back to log in'}).click();
  await visitor.getByRole('link', {name: 'Forgot password?'}).click();
  await visitor.getByLabel('Email address').fill(users.email);
  await visitor.getByRole('button', {name: 'Send reset link'}).click();
  await shown(visitor.getByText(/you’ll receive a reset email/));
  await visitor.goto(base + '?token_hash=confirmation-fixture&type=email');
  await shown(visitor.getByRole('heading', {name: 'Confirm your email'}));
  assert.ok(!authEvents.some((event) => event.path === '/auth/v1/verify'));
  await visitor.getByRole('button', {name: 'Confirm your email'}).click();
  await shown(visitor.getByText('Your email address was verified.'));
  assert.ok(!visitor.url().includes('token_hash'));
  await visitor.goto(base + '?token_hash=recovery-fixture&type=recovery');
  await visitor.getByRole('button', {name: 'Continue to password reset'}).click();
  await visitor.getByLabel(/Password \(at least/).fill('reset-password-for-test');
  await visitor.getByRole('button', {name: 'Set a new password'}).click();
  await shown(visitor.getByText('Password updated.'));
  assert.ok(authEvents.some((event) => event.path === '/auth/v1/user' && event.body.password === 'reset-password-for-test'));

  await page.setViewportSize({width: 1280, height: 720});
  const vacancy = base + '#job?id=' + shareId;
  await page.goto(vacancy);
  await page.getByLabel('Message to the employer (optional)').fill('Interested in this vacancy.');
  await page.getByRole('button', {name: 'Submit application'}).click();
  await shown(page.getByText('Application submitted.', {exact: true}));
  employerMode = true;
  await page.reload();
  await shown(page.getByRole('heading', {name: 'Applicants', exact: true}));
  await shown(page.getByText('Ada Cruz, RN', {exact: true}));
  jobApplications.push({...jobApplications[0], id, candidate: 'Another Nurse', note: ''});
  await change('applications', 'INSERT');
  await shown(page.getByText('Another Nurse', {exact: true}));
  await page.getByText('Ada Cruz, RN', {exact: true}).click();
  await shown(page.getByText('Interested in this vacancy.'));
  await page.getByRole('link', {name: 'Employer Dashboard', exact: true}).click();
  await shown(page.getByRole('heading', {name: 'Applicant pipeline'}));
  await page.getByRole('link', {name: 'View vacancy · 2 applicants'}).click();
  await shown(page.getByRole('heading', {name: 'Applicants', exact: true}));
  await page.getByText('Ada Cruz, RN', {exact: true}).click();
  const applicant = page.locator('details.applicant[open]');
  const status = applicant.getByLabel('Update application status');
  const message = applicant.getByLabel('Message to applicant');
  await status.selectOption('declined');
  assert.match(await message.inputValue(), /sorry/);
  const decision = 'Thank you, Ada. We are sorry that we cannot move forward this time.';
  await message.fill(decision);
  await status.selectOption('shortlisted');
  assert.match(await message.inputValue(), /shortlisted/);
  await status.selectOption('declined');
  assert.equal(await message.inputValue(), decision);
  await applicant.getByRole('button', {name: 'Save status'}).click();
  await shown(page.getByText('Application status and message saved.', {exact: true}));
  await page.goto(base + '#employer');
  await page.getByText('Quick vacancy form',{exact:true}).click();
  const postForm = page.locator('form[data-form="post-job"]');
  await postForm.getByLabel('Job title').fill('Nursing supervisor');
  await postForm.getByLabel('City, province, or country').fill('Manila');
  await postForm.getByLabel('Job description').fill('Coordinate shift assignments.');
  await postForm.getByLabel('Required qualifications').fill('Active nursing license.');
  await postForm.getByLabel('Recruiter or department').fill('Nursing HR');
  await postForm.getByLabel('Recruiting email').fill('recruiting@example.test');
  await postForm.getByLabel('Recruiting phone').fill('+63 2 1234 5678');
  await postForm.getByLabel('Upload a listing photo (optional)').setInputFiles({name: 'vacancy.jpg', mimeType: 'image/jpeg', buffer: portrait});
  await postForm.getByRole('button', {name: 'Submit vacancy for review'}).click();
  await shown(page.getByText('Vacancy submitted for review.', {exact: true}));
  assert.match(postedVacancy.listing_photo, /^data:image\/jpeg;base64,/);
  await page.getByRole('link',{name:'Create a Job Listing',exact:true}).click();
  await shown(page.getByRole('heading',{name:'Create a Job Listing',exact:true}));
  const editor = page.locator('form[data-form="job-editor"]');
  await editor.getByLabel('Job title',{exact:true}).fill('Guided listing');
  await editor.getByLabel('City, province, or country').fill('Manila');
  await shown(editor.locator('[data-job-draft-status]').filter({hasText:'Draft saved.'}));
  await page.reload();
  assert.equal(await editor.getByLabel('Job title',{exact:true}).inputValue(),'Guided listing');
  const nextStep = editor.getByRole('button',{name:'Next',exact:true});
  await nextStep.click();
  await editor.getByRole('textbox',{name:'Job overview',exact:true}).fill('Guide the nursing team.');
  await nextStep.click();
  await editor.getByLabel('Other required qualifications').fill('Active nursing license');
  await nextStep.click();
  await editor.getByLabel('Minimum salary').fill('30000');
  await editor.getByLabel('Salary visibility').selectOption('confidential');
  await nextStep.click();
  await nextStep.click();
  await editor.getByLabel('Require a saved NURSYNC CV').check();
  await page.setViewportSize({width:390,height:800});
  await editor.getByRole('button',{name:'Preview listing',exact:true}).click();
  for (let i = 0; i < 3; i += 1) await nextStep.click();
  await shown(page.locator('#job-editor-preview').getByText('Guide the nursing team.'));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await editor.getByRole('button',{name:'Submit for approval'}).click();
  await shown(page.getByRole('heading',{name:'My Job Listings',exact:true}));
  await shown(page.getByRole('heading',{name:'Guided listing'}));
  assert.equal(wizardVacancy.salary,'Confidential');
  assert.equal(wizardVacancy.listing_details.minimum_salary,undefined);
  assert.equal(wizardVacancy.listing_details.require_cv,true);
  postedVacancy.status = 'published';
  employerMode = false;
  await page.goto(base + '#job?id=' + postedVacancy.id);
  await shown(page.getByRole('link', {name: 'recruiting@example.test'}));
  await page.locator('.vacancy-photo').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('.vacancy-photo')?.naturalWidth > 0);
  await page.goto(base + '#applications');
  await shown(page.getByText(decision, {exact: false}));
  await page.goto(base + '#alerts');
  await shown(page.getByText(decision, {exact: true}));
  await page.goto(base + '#cv');
  await shown(page.getByRole('heading', {name: 'CV Creator', exact: true}));
  const summary = page.locator('main textarea[name="summary"]');
  await summary.fill('Ready for community nursing.');
  await page.getByRole('button', {name: 'Copy to My Profile', exact: true}).click();
  await shown(page.getByRole('heading', {name: 'My Profile', exact: true}));
  assert.equal(await summary.inputValue(), 'Ready for community nursing.');
  assert.equal(Number(await page.getByLabel('Years of nursing experience').inputValue()), 3);
  assert.notEqual(nurseProfile.data.summary, 'Ready for community nursing.');
  await page.getByRole('button', {name: 'Save profile'}).click();
  await shown(page.getByText('Profile saved.', {exact: true}));
  assert.equal(nurseProfile.data.summary, 'Ready for community nursing.');
  assert.notEqual(cv.data.summary, 'Ready for community nursing.');
  await page.getByLabel('Full name', {exact: true}).fill('Different name');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', {name: 'Fill from saved CV'}).click();
  await shown(page.getByText('Details copied. Review them and save when ready.', {exact: true}));
  assert.equal(await page.getByLabel('Full name', {exact: true}).inputValue(), cv.data.name);
  assert.equal(await summary.inputValue(), cv.data.summary);
  assert.equal(nurseProfile.data.summary, 'Ready for community nursing.');
  await page.goto(base + '#cv');
  await page.getByLabel('Upload a CV photo').setInputFiles({name:'cv-only.jpg',mimeType:'image/jpeg',buffer:portrait});
  await page.getByRole('button',{name:'Save CV',exact:true}).click();
  await shown(page.getByText('CV saved.',{exact:true}));
  assert.match(cv.photo_override,/^data:image\/jpeg;base64,/);
  nursePlus = false;
  await page.setViewportSize({width:320,height:780});
  await page.goto(base + '#home');
  await shown(page.getByRole('heading',{name:'NURSYNC Plus',exact:true}));
  const upgrade = page.getByRole('banner').getByRole('link',{name:'Try Premium for P249/month',exact:true});
  await shown(upgrade);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await upgrade.click();
  await shown(page.getByRole('heading',{name:'Subscription',exact:true}));
  await page.goto(base + '#nfc');
  await shown(page.getByText('Activate NFC with NURSYNC Plus for ₱249 per month.'));
  await page.getByRole('link',{name:'View subscription',exact:true}).click();
  await shown(page.getByRole('heading',{name:'Subscription',exact:true}));
  await page.getByLabel('How to get your card').selectOption('delivery');
  await page.getByLabel('Contact phone',{exact:true}).fill('09123456789');
  await page.getByLabel('Delivery address').fill('Sample delivery address');
  assert.equal(await page.getByRole('radio').count(),3);
  await page.getByLabel('Name on card (optional)').fill('Ada Cruz, RN');
  assert.deepEqual(await page.locator('[data-cardholder-preview]').allTextContents(),Array(3).fill('Ada Cruz, RN'));
  await page.getByRole('radio',{name:'Pearl',exact:true}).check();
  await shown(page.getByText('Zoom in and tap the delivery point, or enter its coordinates below.'));
  await page.locator('[data-delivery-map]').click();
  assert.equal(await page.getByLabel('Pin coordinates').inputValue(),'14.330000, 120.950000');
  const review = page.getByRole('dialog',{name:'Confirm NFC card order'});
  const assertCentered = async (dialog) => {
    const offset = await dialog.evaluate((element) => {
      const {left, top, width, height} = element.getBoundingClientRect();
      return {x: left + width / 2 - innerWidth / 2, y: top + height / 2 - innerHeight / 2};
    });
    assert.ok(Math.abs(offset.x) < 2 && Math.abs(offset.y) < 2,
      `Dialog center differs from the viewport center by ${offset.x}px horizontally and ${offset.y}px vertically.`);
  };
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('button',{name:'Review NFC card order',exact:true}).click();
  await shown(review.getByText('Sample delivery address',{exact:true}));
  await shown(review.getByText('Ada Cruz, RN',{exact:true}));
  await assertCentered(review);
  await review.getByRole('button',{name:'Edit details'}).click();
  assert.equal(purchaseRequests.length,0);
  await page.setViewportSize({width:320,height:600});
  await page.getByRole('button',{name:'Review NFC card order',exact:true}).click();
  await assertCentered(review);
  await review.getByRole('button',{name:'Confirm order'}).click();
  const receipt = page.getByRole('dialog',{name:'Order received',exact:true});
  await shown(receipt);
  await page.waitForTimeout(2100);
  await shown(receipt);
  await assertCentered(receipt);
  await receipt.getByRole('button',{name:'Close',exact:true}).click();
  await gone(receipt);
  await shown(page.getByRole('link',{name:'Open delivery pin in Google Maps',exact:true}));
  await shown(page.getByText('Name on card: Ada Cruz, RN',{exact:true}));
  adminMode = true;
  await page.setViewportSize({width: 1600, height: 900});
  await page.goto(base + '#admin');
  await shown(page.getByRole('heading', {name: 'Admin Dashboard'}));
  const accounts = page.getByRole('region', {name: 'Accounts', exact: true});
  const inquiries = page.getByRole('region', {name: 'Inquiries and reports'});
  const cpdAdmin = page.getByRole('region', {name: 'Manage CPD listings'});
  const accountRows = accounts.locator('summary');
  assert.equal(await accountRows.count(), 12);
  assert.ok((await accountRows.nth(1).boundingBox()).x > (await accountRows.nth(0).boundingBox()).x);
  assert.ok((await inquiries.boundingBox()).y < (await accountRows.last().boundingBox()).y);
  assert.ok((await cpdAdmin.boundingBox()).width > 1400);
  const firstAccount = accounts.locator('details').first();
  await firstAccount.locator('summary').click();
  const cancelPlus = firstAccount.getByRole('button', {name: 'Cancel subscription'});
  await shown(cancelPlus);
  page.once('dialog', (dialog) => dialog.dismiss());
  await cancelPlus.click();
  assert.deepEqual(cancellations, []);
  page.once('dialog', (dialog) => dialog.accept());
  await cancelPlus.click();
  await shown(page.getByText('NURSYNC Plus subscription cancelled.', {exact: true}));
  assert.deepEqual(cancellations, [{member_id: adminAccounts[0].id, expected_until: '2099-01-01T00:00:00Z'}]);
  await firstAccount.locator('summary').click();
  await shown(firstAccount.getByText('Free', {exact: true}));
  await gone(cancelPlus);
  await cpdAdmin.getByText('Add a CPD listing', {exact: true}).click();
  const cpdForm = cpdAdmin.locator('details[open] form');
  const cpdTitle = cpdForm.getByLabel('Program title');
  const cpdProvider = cpdForm.getByLabel('Provider', {exact: true});
  assert.ok((await cpdProvider.boundingBox()).x > (await cpdTitle.boundingBox()).x);
  for (const width of [390, 320]) {
    await page.setViewportSize({width, height: 780});
    assert.ok((await cpdProvider.boundingBox()).y > (await cpdTitle.boundingBox()).y);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  assert.deepEqual(errors, []);
  console.log('Edge passed the logo intro, job and CPD swipes, saved programs, profile photos in PDFs, live notifications, CV sharing, QR export, simulated NFC writing, and phone navigation with local fixtures.');
} finally {
  await browser?.close();
  await server.close();
}
