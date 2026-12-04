import {applicationStatuses, dateLabel, manilaDate, nextApplicationStatuses, safeUrl} from './model.js';
import {extendedJobDetails, jobDescription, screeningAnswers, screeningFields} from './job-listing.js';
import {cvDocument} from './resume.js';
import {sampleJobs} from './catalog-examples.js';
import {jobPhoto, uploadedJobPhoto} from './listing-photos.js';
import {swipeDeck} from './swipe.js';
import {action, badge, checkbox, empty, field, heading, html, nav, select, stateLabel, submit} from './ui.js';

const markets = ['Philippines', 'International'];
const workTypes = ['Full-time', 'Part-time', 'Contract'];
const vacancyDetails = (job) => `<p class="muted">${html(job.company)} · ${html(job.location)} · ${html(job.work_type)}${job.salary ? ' · ' + html(job.salary) : ''}</p>`;
const vacancyLink = (id) => 'job?id=' + encodeURIComponent(id);
const decisionNote = (item) => item.decision_message
  ? `<p class="prose"><strong>Message from the employer</strong><br>${html(item.decision_message)}</p>` : '';

export const applicationDecisionMessages = {
  reviewing: 'Thank you for applying. We are reviewing your application and will let you know when we have an update.',
  shortlisted: 'Thank you for applying. You’ve been shortlisted for this role. We’ll contact you about the next steps.',
  interview: 'Thank you for applying. We’d like to invite you for an interview. Please review the schedule and instructions below.',
  hired: 'Congratulations! We’re pleased to confirm your selection for this role. We’ll contact you about the next steps.',
  declined: 'Thank you for taking the time to apply. We’re sorry that we won’t be moving forward with your application. We appreciate your interest and wish you the best in your job search.',
};

export function recruitmentContact(job) {
  const website = safeUrl(job.contact_url);
  const contacts = [
    job.contact_name ? html(job.contact_name) : '',
    job.contact_email ? `<a href="mailto:${encodeURIComponent(job.contact_email).replace('%40', '@')}">${html(job.contact_email)}</a>` : '',
    job.contact_phone ? `<a href="tel:${html(job.contact_phone.replace(/[^+0-9]/g, ''))}">${html(job.contact_phone)}</a>` : '',
    website ? `<a href="${html(website)}" target="_blank" rel="noopener noreferrer">Recruitment website</a>` : '',
  ].filter(Boolean);
  return contacts.length ? `<section class="vacancy-contact"><h3>Recruiting contacts</h3><ul>${contacts.map((value) => `<li>${value}</li>`).join('')}</ul></section>` : '';
}
const interviewResponses = {accepted: 'Accepted', declined: 'Declined', reschedule: 'New time requested'};
const interview = (item, canRespond = false) => item.interview_at && item.status === 'interview' ? `<div class="interview"><h3>Interview invitation</h3>
  <p>${dateLabel(item.interview_at, true)} Manila time</p><p class="prose">${html(item.interview_message)}</p>
  ${Object.hasOwn(interviewResponses, item.interview_response) ? `<p>${badge(interviewResponses[item.interview_response])}</p>` : ''}
  ${item.interview_reply ? `<p class="prose">${html(item.interview_reply)}</p>` : ''}
  ${canRespond && Date.parse(item.interview_at) > Date.now() ? `<form data-form="interview-response" data-id="${html(item.id)}">
    ${select('response', 'Respond to interview', [['accepted', 'Accept'], ['reschedule', 'Request a different time'], ['declined', 'Decline']], item.interview_response ?? 'accepted')}
    ${field('reply', 'Note for the employer if requesting a different time', item.interview_reply, {max: 1000})}
    ${submit('Send response')}</form>` : ''}</div>` : '';

export function jobCards(jobs, saved, jooble, {search = '', market = '', list = '', hasLeads = false} = {}) {
  const usingSamples = !jobs.length && !jooble?.jobs?.length && (!hasLeads || market === 'International') && list !== 'saved';
  const query = search.toLowerCase();
  const matches = (usingSamples ? sampleJobs : jobs).filter((entry) =>
    [entry.title, entry.company, entry.location, ...entry.skills].join(' ').toLowerCase().includes(query)
    && (!market || entry.market === market) && (list !== 'saved' || saved.includes(entry.id)));
  if (usingSamples) return `<p class="notice">Sample jobs are for preview only. Applications open when live vacancies are available.</p>
    ${matches.length ? matches.map((job, index) => vacancyCard(job, false, null, true, index)).join('') : empty('No sample jobs match your search.')}`;
  if (!matches.length) return empty(list === 'saved' ? 'No saved jobs match your search.'
    : jobs.length ? 'No jobs match your search.' : 'No NURSYNC employer vacancies have been published yet.');
  return matches.map((job, index) => vacancyCard(job, saved.includes(job.id), null, false, index)).join('');
}

function vacancyCard(job, saved, match, sample = false, position = 0) {
  const photo = match ? '' : jobPhoto(job, position);
  return `<article class="card listing${photo ? ' catalog-card' : ''}">${photo}<div${photo ? ' class="catalog-card-body"' : ''}><h2>${html(job.title)}</h2>${vacancyDetails(job)}
    ${sample ? badge('Sample job') : ''}
    ${job.skills.length ? `<div class="chips">${job.skills.map(badge).join('')}</div>` : ''}
    ${match ? `<p>${match.met} of ${match.total} listed criteria met${match.matched.length ? ' · ' + match.matched.map(html).join(', ') : ''}
      ${job.min_years && match.meetsYears ? ' · Experience requirement met' : ''}${match.locationMatch ? ' · Preferred location' : ''}</p>` : ''}
    ${saved ? badge('Saved') : ''}
    ${photo && !sample ? `<div class="catalog-card-action">${nav(vacancyLink(job.id), 'View job', 'outline')}</div>` : ''}</div>
    ${match ? `<div>${nav(vacancyLink(job.id), 'View job', 'outline')}</div>` : ''}
  </article>`;
}

export function externalJobRecord(job, source) {
  const listingUrl = safeUrl(source === 'jooble' ? job.link : job.source_url)
    || (source === 'lead' ? safeUrl(job.alternate_url) : '');
  if (!listingUrl || listingUrl.length > 2048) return null;
  const listingKey = source === 'jooble' ? 'jooble:' + listingUrl.split(/[?#]/, 1)[0] : 'lead:' + job.id;
  if (listingKey.length > 1000) return null;
  return {listing_key: listingKey, listing_url: listingUrl, title: job.title.slice(0, 250),
    company: (job.company ?? '').slice(0, 250), location: (job.location ?? '').slice(0, 250)};
}

function appliedControl(job, source, tracked) {
  if (!tracked) return '';
  const record = externalJobRecord(job, source);
  if (!record) return '';
  return tracked.has(record.listing_key) ? nav('applications', 'Applied · View tracker', 'secondary')
    : action('mark-external-applied', 'Mark as applied', record.listing_key, 'secondary');
}

export function joobleCards(feed, {search = '', market = '', list = '', tracked = null} = {}) {
  if (!feed?.enabled || market === 'International' || list === 'saved') return '';
  if (!feed.jobs.length && !feed.unavailable) return '';
  const jobs = feed.jobs.filter((job) => [job.title, job.company, job.location].join(' ').toLowerCase().includes(search.toLowerCase()));
  return `<section aria-labelledby="jooble-listings"><h2 id="jooble-listings">Nursing jobs from Jooble</h2>
    ${feed.unavailable ? empty('Jooble listings are temporarily unavailable.')
      : jobs.length ? jobs.map((job, index) => `<article class="card listing catalog-card">${jobPhoto(job, index)}
      <div class="catalog-card-body"><h3>${html(job.title)}</h3>
      <p>${[job.company, job.location, job.salary].filter(Boolean).map(html).join(' · ')}</p>
      <div class="actions catalog-card-action"><a class="button outline" href="${html(safeUrl(job.link))}" target="_blank" rel="noopener noreferrer">View on Jooble</a>
        ${appliedControl(job, 'jooble', tracked)}</div>
      </div></article>`).join('')
        : empty('No Jooble jobs match your search.')}</section>`;
}

export function jobLeadCards(leads, {search = '', market = '', list = '', tracked = null} = {}) {
  if (!leads.length || market === 'International' || list === 'saved') return '';
  const today = manilaDate();
  const expired = (lead) => lead.deadline && lead.deadline < today;
  const query = search.toLowerCase();
  const matches = leads.filter((lead) => [lead.title, lead.company, lead.location, lead.qualifications, lead.description]
    .join(' ').toLowerCase().includes(query)).sort((a, b) => Number(Boolean(expired(a))) - Number(Boolean(expired(b))));
  if (!matches.length) return '';
  return `<section aria-labelledby="job-leads-title"><h2 id="job-leads-title">Nursing job leads</h2>
    <p class="muted job-leads-note">Check availability and apply through the employer or listing site.</p>
    ${matches.map((lead, index) => {
      const source = safeUrl(lead.source_url);
      const alternate = safeUrl(lead.alternate_url);
      return `<article class="card listing catalog-card">${jobPhoto(lead, index)}
        <div class="catalog-card-body"><h3>${html(lead.title)}</h3>
          <p>${[lead.company, lead.location, lead.work_type, lead.salary].filter(Boolean).map(html).join(' · ')}</p>
          ${lead.deadline ? `<p>${expired(lead) ? badge('Deadline passed') : 'Apply by'} ${dateLabel(lead.deadline)}</p>` : ''}
          <details><summary>Qualifications and details</summary><p>${html(lead.qualifications)}</p><p>${html(lead.description)}</p></details>
          <div class="actions catalog-card-action">
            ${source ? `<a class="button outline" href="${html(source)}" target="_blank" rel="noopener noreferrer">${lead.search_link ? 'Search source listings' : 'View source listing'}</a>` : ''}
            ${alternate ? `<a class="button outline" href="${html(alternate)}" target="_blank" rel="noopener noreferrer">Alternate listing</a>` : ''}
            ${appliedControl(lead, 'lead', tracked)}
          </div>
        </div></article>`;
    }).join('')}
  </section>`;
}

export function jobsPage(jobs, saved, nurse, ready, jooble, {title = 'Find Jobs', list = 'all', leads = [], tracked = null} = {}) {
  return `<div class="catalog-banner jobs-banner">${heading(html(title), 'Search nursing vacancies and review their requirements before applying.',
    nurse ? `<div class="actions">${nav('swipe', 'Swipe jobs')}${nav('matching', 'Job recommendations', 'secondary')}${nav('applications', 'My applications', 'outline')}</div>` : '')}</div>`
    + (ready ? '' : '<p class="notice">Live job listings require a connected cloud project.</p>')
    + `<form class="job-board" data-filter="jobs">
      <section class="card filters job-board-filters" aria-label="Job filters">
        ${field('search', 'Search role, employer, skill, or location', '', {type: 'search', placeholder: 'Search nursing jobs'})}
        ${select('market', 'Location filter', [['', 'All locations'], ...markets])}
        ${nurse ? select('list', 'Show', [['all', 'All jobs'], ['saved', 'Saved jobs']], list) : ''}
        <button class="button outline" type="reset">Reset</button>
      </section>
      <div class="job-board-results" aria-label="Job results">
        <div id="job-results">${jobCards(jobs, saved, jooble, {list, hasLeads: !!leads.length})}</div>
        <div id="job-leads">${jobLeadCards(leads, {list, tracked})}</div>
        <div id="jooble-results">${joobleCards(jooble, {list, tracked})}</div>
      </div>
    </form>`;
}

export function jobPage(job, member, application, cv, saved, applicants = null) {
  if (!job) return heading('Job unavailable') + `<section class="card">${empty('This vacancy may have closed or been removed.')}${nav('jobs', 'Browse jobs')}</section>`;
  const today = manilaDate();
  const published = job.status === 'published' && (!job.publish_at || Date.parse(job.publish_at) <= Date.now())
    && (!job.application_opens || job.application_opens <= today) && (!job.application_deadline || job.application_deadline >= today);
  const nurse = member?.role === 'nurse' && !member.suspended;
  const owner = member?.role === 'employer' && member.id === job.employer_id;
  return heading(html(job.title), '', owner
    ? nav('employer', 'Employer Dashboard', 'secondary') : nav('jobs', 'All jobs', 'secondary'))
    + `<div class="work-grid"><article class="card">${uploadedJobPhoto(job)}${vacancyDetails(job)}${badge(stateLabel(job.status))}
      ${job.listing_details?.specialty ? `<p>${html(job.listing_details.specialty)}</p>` : ''}
      ${job.listing_details?.arrangement ? `<p>${html(job.listing_details.arrangement)}</p>` : ''}
      ${job.openings ? `<p>${job.openings} ${job.openings === 1 ? 'vacancy' : 'vacancies'}</p>` : ''}
      <h2 class="spaced">Job description</h2>${jobDescription(job.description)}
      <h2>Qualifications</h2>${jobDescription(job.qualifications)}
      ${job.min_years ? `<p>Minimum experience: ${job.min_years} years</p>` : ''}
      ${job.skills.length ? `<div class="chips">${job.skills.map(badge).join('')}</div>` : ''}
      ${extendedJobDetails(job)}
      ${recruitmentContact(job)}
    </article>${owner ? `<section class="card"><h2>Applicants</h2>
      ${applicants === null ? empty('Your employer account must be active and verified for the organization on this vacancy to review applications.')
        : applicants.length ? applicants.map(applicantCard).join('') : empty('No applications for this vacancy yet.')}
    </section>` : `<section class="card"><h2>Application</h2>
      ${application ? `<p>${badge(applicationStatuses[application.status])}</p>${decisionNote(application)}${interview(application)}${nav('applications', 'My applications', 'secondary')}`
        : !published ? empty(job.status === 'published' && job.application_opens && job.application_opens > today
          ? 'Applications open ' + dateLabel(job.application_opens) + '.' : 'This vacancy is closed to new applications.')
        : nurse ? `<form data-form="apply" data-id="${job.id}">
          <p>Your name and verified account email will be shared with this employer.</p>
          ${field('cover_note', job.listing_details?.require_cover_letter ? 'Cover letter' : 'Message to the employer (optional)', '',
            {type: 'textarea', max: 4000, required: Boolean(job.listing_details?.require_cover_letter)})}
          ${screeningFields(job)}
          ${cv?.data.name ? checkbox('attach_cv', 'Attach a copy of my saved CV', !!job.listing_details?.require_cv)
            : `<p class="muted">${job.listing_details?.require_cv ? 'This vacancy requires a saved CV.' : 'Save a CV to add it to your application.'}</p>`}
          ${job.listing_details?.require_cv && !cv?.data.name ? nav('cv','Open CV Creator','secondary') : submit('Submit application')}
        </form>` : member ? empty('Applications are available to active nurse accounts.') : nav('login?next=' + encodeURIComponent(vacancyLink(job.id)), 'Log in to apply')}
      ${nurse && published ? `<div class="spaced">${action('save-job', saved ? 'Remove saved job' : 'Save job', job.id)}</div>` : ''}
    </section>`}</div>`;
}

export function swipePage(jobs, saved, reviewed) {
  return swipeDeck({
    title: 'Swipe Jobs', noun: 'job', entries: jobs, samples: sampleJobs, saved, reviewed,
    browseLink: nav('jobs', 'Browse all jobs', 'outline'),
    savedLink: nav('jobs?list=saved', 'View saved jobs', 'secondary'),
    renderCard: (job, sample, index) => vacancyCard(job, false, null, sample, index),
    caughtUp: 'You’re caught up on new vacancies.',
  });
}

export function matchesPage(matches, externalMatches = []) {
  return heading('Job Recommendations', 'Matches use the skills and years of experience saved in My Profile. Jobs rank by the percentage of criteria you meet, and your preferred location helps break ties.',
    nav('profile', 'Update qualifications', 'secondary'))
    + '<h2>NURSYNC vacancies</h2>' + (matches.length ? matches.map((match) => vacancyCard(match.job, false, match)).join('')
      : empty('No NURSYNC vacancies match the skills or experience in your profile.'))
    + '<h2>External opportunities</h2><p>Matches use skills mentioned in the available listing text.</p>'
    + (externalMatches.length ? externalMatches.map(({job,url,matched,locationMatch}) => `<article class="card">
      <h3>${html(job.title)}</h3><p>${html(job.company)} · ${html(job.location)}</p>
      <p>Matched skills: ${html(matched.join(', '))}${locationMatch ? ' · Preferred location' : ''}</p>
      <a class="button outline" href="${html(url)}" target="_blank" rel="noopener noreferrer">Open external listing</a></article>`).join('')
      : empty('No external listings mention your saved skills.'));
}

export function applicationsPage(applications, external, status = '') {
  const filtered = Object.hasOwn(applicationStatuses, status);
  if (filtered) applications = applications.filter((item) => item.status === status);
  const rows = [...applications, ...(filtered ? [] : (external ?? []))].sort((a,b) => b.created_at.localeCompare(a.created_at));
  return heading('Applications', 'Track NURSYNC submissions and external applications in one place.')
    + (filtered ? `<p>Showing ${html(applicationStatuses[status].toLowerCase())} applications. ${nav('applications', 'All applications', 'outline')}</p>` : '')
    + (rows.length ? rows.map((item) => item.listing_key ? `<article class="card">
        <div class="listing"><div><h3>${html(item.title)}</h3>
          <p>${[item.company, item.location, 'Marked ' + dateLabel(item.created_at)].filter(Boolean).map(html).join(' · ')}</p></div>
          <div>${badge('External · Applied')}</div></div>
        <div class="actions">
          ${safeUrl(item.listing_url) ? `<a class="button outline" href="${html(safeUrl(item.listing_url))}" target="_blank" rel="noopener noreferrer">Open original listing</a>` : ''}
          ${action('remove-external-applied', 'Remove from tracker', item.listing_key, 'outline')}
        </div>
      </article>` : `<section class="card">
      <div class="listing"><div><h2>${html(item.jobs?.title ?? 'Vacancy')}</h2><p>${html(item.jobs?.company)} · Sent ${dateLabel(item.created_at)}</p></div>
      <div>${badge(applicationStatuses[item.status])}</div></div>
      ${decisionNote(item)}${interview(item, Object.hasOwn(item, 'interview_response'))}
      <div class="actions">${nav(vacancyLink(item.job_id), 'View vacancy', 'outline')}
        ${nextApplicationStatuses[item.status] ? action('withdraw', 'Withdraw application', item.id, 'danger') : ''}</div>
    </section>`).join('') : empty(filtered ? 'No applications have this status.' : 'No applications tracked yet.'));
}

const commonFields = [
  ['phone', 'Phone number', {type: 'tel', max: 60}],
  ['contact_email', 'Professional email', {type: 'email', max: 254}],
  ['location', 'City or region', {max: 150}],
];
const professionalFields = [
  ['headline', 'Professional headline', {max: 150}],
  ['summary', 'Professional summary', {type: 'textarea', max: 1200}],
  ['education', 'Educational background', {type: 'textarea', max: 1800}],
  ['qualifications', 'Nursing qualifications', {type: 'textarea', max: 1500}],
  ['experience', 'Clinical and work experience', {type: 'textarea', max: 4000}],
  ['years', 'Years of nursing experience', {type: 'number', min: 0, upper: 80, step: '0.1'}],
  ['skills', 'Skills (separate with commas or new lines)', {type: 'textarea', max: 1500}],
  ['certifications', 'Certifications and training', {type: 'textarea', max: 1800}],
  ['preferred_location', 'Preferred work location', {max: 150}],
  ['cpd_target', 'Personal CPD target (units)', {type: 'number', min: 0, upper: 999, step: '0.01'}],
];
const employerFields = [
  ['organization', 'Organization name', {max: 160, required: true}],
  ['website', 'Organization website (HTTPS)', {type: 'url', max: 500}],
  ['description', 'About your organization', {type: 'textarea', max: 4000}],
];

export function profilePage(profile, member, email) {
  const employer = member.role === 'employer';
  const fields = [...(employer ? employerFields : member.role === 'nurse' ? professionalFields : []), ...commonFields];
  return heading(employer ? 'Employer Profile' : 'My Profile', employer
    ? 'Provide your organization details for verification.' : 'Update your contact information and career details.')
    + `<div class="work-grid"><section class="card"><form data-form="profile">
      ${member.role === 'nurse' ? `<div class="actions">${action('saved-cv-to-profile', 'Fill from saved CV')}</div>
        <p class="muted">Review the copied details here, then select Save profile.</p>` : ''}
      ${field('name', employer ? 'Contact person' : 'Full name', profile.name, {required: true, max: 150, autocomplete: 'name'})}
      ${employer || member.role === 'admin' ? '' : `<label class="field"><span>Profile picture</span><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <p class="muted">Upload a JPEG, PNG, or WebP photo up to 10 MB. Your CV Creator preview and downloaded PDF use your saved profile photo.</p>
      ${profile.photo ? checkbox('remove_photo', 'Remove profile picture', false) : ''}`}
      ${fields.map(([name, label, options]) => field(name, label, profile.data[name], options)).join('')}
      ${member.role === 'nurse' ? select('career_status', 'Career status', [['', 'Choose a status'], 'Student nurse', 'New graduate', 'Licensed nurse', 'Returning to practice'], profile.data.career_status) : ''}
      ${submit('Save profile')}
    </form></section><aside class="card profile-summary">
      ${profile.photo ? `<img src="${html(profile.photo)}" width="100" height="100" class="profile-photo" alt="">`
        : `<span class="profile-placeholder" aria-hidden="true">${html(profile.name.trim().slice(0, 1).toUpperCase() || 'N')}</span>`}
      <h2>${html(profile.name || 'Your profile')}</h2><p>${html(email)}</p>
      ${employer ? `<p>Employer verification ${badge(stateLabel(member.employer_status))}</p>
        ${member.verified_organization ? `<p>Verified organization ${html(member.verified_organization)}</p>` : ''}
        <p>Contact support if your approved organization name needs to change.</p>${nav('employer', 'Employer dashboard', 'secondary')}`
        : member.role === 'nurse' ? nav('cv', 'Open CV Creator', 'secondary') : ''}
    </aside></div>`;
}

export function employerPage(member, jobs, applications, alerts = []) {
  const verified = member.employer_status === 'verified';
  const applicantCounts = new Map();
  for (const application of applications) {
    applicantCounts.set(application.job_id, (applicantCounts.get(application.job_id) ?? 0) + 1);
  }
  return heading('Employer Dashboard', 'Post vacancies and manage your applicants.',
    `<div class="actions">${verified ? nav('job-editor','Create a Job Listing') : ''}${nav('job-listings','My Job Listings','outline')}
      ${nav('profile', 'Employer profile', 'secondary')}</div>`)
    + (alerts.length ? `<section class="card"><h2>New applications</h2>
      <ul class="career-list">${alerts.map((alert) => `<li><a href="#${vacancyLink(alert.job_id)}">${html(alert.title)}</a>
        <small>${dateLabel(alert.created_at,true)}</small></li>`).join('')}</ul>
      ${action('read-employer-alerts','Mark application alerts as read','','outline')}</section>` : '')
    + `<div class="work-grid">
      <section class="card"><h2>Post a vacancy</h2>
      ${verified ? `<p>Posting for ${html(member.verified_organization)}. Vacancies go to NURSYNC for review.</p>
        <details class="row"><summary>Quick vacancy form</summary><form data-form="post-job">
        ${field('title', 'Job title', '', {max: 160, required: true})}
        ${field('location', 'City, province, or country', '', {max: 160, required: true})}
        ${select('market', 'Job location', markets)}${select('work_type', 'Employment type', workTypes)}
        ${field('description', 'Job description', '', {type: 'textarea', max: 8000, required: true})}
        ${field('qualifications', 'Required qualifications', '', {type: 'textarea', max: 5000, required: true})}
        ${field('skills', 'Required skills (comma separated)', '', {max: 1000})}
        ${field('min_years', 'Minimum years of experience', '0', {type: 'number', min: 0, upper: 80, step: 1, required: true})}
          ${field('salary', 'Compensation (optional)', '', {max: 150})}
          <fieldset class="vacancy-fields"><legend>Recruiting contacts</legend>
            <p class="muted">Optional. These details appear on the public vacancy after approval.</p>
            ${field('contact_name', 'Recruiter or department', '', {max: 150})}
            ${field('contact_email', 'Recruiting email', '', {type: 'email', max: 254})}
            ${field('contact_phone', 'Recruiting phone', '', {type: 'tel', max: 60})}
            ${field('contact_url', 'Recruitment website (HTTPS)', '', {type: 'url', max: 500})}
          </fieldset>
          <fieldset class="vacancy-fields"><legend>Listing photo</legend>
            <label class="field"><span>Upload a listing photo (optional)</span><input type="file" name="listing_photo" accept="image/jpeg,image/png,image/webp"></label>
            <p class="muted">Choose a JPEG, PNG, or WebP image up to 10 MB. It will appear on the vacancy card after approval.</p>
          </fieldset>
          ${submit('Submit vacancy for review')}
        </form></details>` : `<p>Verification status ${badge(stateLabel(member.employer_status))}</p>
          <p>Complete your employer profile so the NURSYNC team can review your organization.</p>${nav('profile', 'Complete employer profile')}`}
      </section>
      <section class="card"><h2>Your vacancies</h2>
      ${jobs.length ? jobs.map((job) => {
        const count = applicantCounts.get(job.id) ?? 0;
        return `<article class="row"><h3>${html(job.title)}</h3>${vacancyDetails(job)}
        <p>${badge(stateLabel(job.status))}</p>${job.review_note ? `<p class="prose">${html(job.review_note)}</p>` : ''}
        <div class="actions">${nav(vacancyLink(job.id), verified && member.verified_organization === job.company
          ? `View vacancy · ${count} ${count === 1 ? 'applicant' : 'applicants'}` : 'View vacancy', 'outline')}
        ${['pending', 'published'].includes(job.status) ? action('close-job', 'Close vacancy', job.id, 'danger') : ''}</div></article>`;
      }).join('')
        : empty('Vacancies you submit will appear here.')}</section>
    </div><section class="card"><h2>Applicant pipeline</h2>
      ${applications.length ? applications.map(applicantCard).join('') : empty('Applications to your vacancies will appear here.')}
    </section>`;
}

function applicantCard(item) {
  const next = nextApplicationStatuses[item.status];
  const fit = item.skill_match;
  return `<details class="row applicant"><summary><strong>${html(item.candidate)}</strong> · ${html(item.jobs?.title)} · ${html(applicationStatuses[item.status])}</summary>
    <p>Applied ${dateLabel(item.created_at)} · <a href="mailto:${encodeURIComponent(item.candidate_email)}">${html(item.candidate_email)}</a></p>
    ${item.note ? `<p class="prose">${html(item.note)}</p>` : ''}
    ${fit?.total ? `<p><strong>Profile match ${Math.round(fit.met / fit.total * 100)}%</strong> · ${fit.met} of ${fit.total} skill and experience criteria met at application</p>
      ${fit.matched.length ? `<p>Skills met: ${html(fit.matched.join(', '))}</p>` : ''}
      ${fit.missing.length ? `<p>Skills missing from profile: ${html(fit.missing.join(', '))}</p>` : ''}
      ${fit.experience_met == null ? '' : `<p>Minimum experience: ${fit.experience_met ? 'Met' : 'Below requirement'}</p>`}` : ''}
    ${screeningAnswers(item)}
    ${item.cv ? `<details><summary>View attached CV</summary>${cvDocument(item.cv)}</details>` : '<p>No CV attached.</p>'}
    ${decisionNote(item)}${interview(item)}
    ${next ? `<form data-form="application-status" data-id="${item.id}">
      ${select('next_status', 'Update application status', next.map((status) => [status, status === 'interview' ? 'Send interview invitation' : applicationStatuses[status]]))}
      ${field('decision_message', 'Message to applicant', applicationDecisionMessages[next[0]], {type: 'textarea', max: 2000, required: true})}
      <div data-interview hidden>
        ${field('meeting_at', 'Interview date and time (Manila time)', '', {type: 'datetime-local'})}
        ${field('meeting_message', 'Interview location or link and instructions', '', {type: 'textarea', max: 2000})}
      </div>${submit('Save status')}
    </form>` : ''}
  </details>`;
}
