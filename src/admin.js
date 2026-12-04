import {dateLabel, safeUrl} from './model.js';
import {uploadedJobPhoto} from './listing-photos.js';
import {recruitmentContact} from './recruitment.js';
import {extendedJobDetails, jobDescription} from './job-listing.js';
import {hasPlus} from './membership.js';
import {action, badge, checkbox, empty, external, field, heading, html, select, stateLabel, submit} from './ui.js';

function memberCard(member) {
  const profile = member.profiles ?? {};
  const employer = member.role === 'employer';
  const activePlus = hasPlus(member);
  const website = safeUrl(profile.data?.website);
  const displayName = employer ? (profile.data?.organization || profile.name || member.id)
    : (member.nurseName || profile.name || 'Unnamed nurse');
  return `<details class="row"><summary>${html(displayName)}
    · ${stateLabel(member.role)}${member.suspended ? ' · Suspended' : ''}</summary>
    <p class="muted">Account ID ${member.id} · Joined ${dateLabel(member.created_at)}</p>
    ${employer ? `<p>Employer verification ${badge(stateLabel(member.employer_status))}</p>
      <p>${html(profile.name)}${profile.data?.contact_email ? ' · ' + html(profile.data.contact_email) : ''}
        ${profile.data?.phone ? ' · ' + html(profile.data.phone) : ''}</p>
      ${profile.data?.location ? `<p>${html(profile.data.location)}</p>` : ''}
      ${website ? `<p>${external(website, 'Organization website')}</p>` : ''}
      <p class="prose">${html(profile.data?.description)}</p>` : ''}
    <form data-form="manage-member" data-id="${member.id}">
      ${employer ? select('approval', 'Organization verification', [
        ['', 'Keep current verification'], ['verified', 'Verify submitted organization'], ['declined', 'Decline verification'], ['pending', 'Return to pending'],
      ]) : ''}
      ${checkbox('suspend', 'Suspend account', member.suspended)}${submit('Update account')}
    </form>
    ${member.role === 'nurse' ? `<div class="spaced">
      <p>Subscription ${badge(activePlus ? 'NURSYNC Plus' : 'Free')}
        ${activePlus ? `· Active through ${dateLabel(member.plus_until, true)} Philippine time` : ''}</p>
      ${activePlus ? `<form data-form="cancel-plus" data-id="${html(member.id)}">
        <input type="hidden" name="expected_until" value="${html(member.plus_until)}">
        <button type="submit" class="button danger">Cancel subscription</button>
      </form>` : ''}
    </div>` : ''}
  </details>`;
}

function reviewCard(job) {
  const decisions = job.status === 'pending' ? [['published', 'Publish'], ['declined', 'Decline']] : [['closed', 'Close vacancy']];
  return `<details class="row"><summary>${html(job.title)} · ${html(job.company)} · ${stateLabel(job.status)}</summary>
    ${uploadedJobPhoto(job)}
    <p>${html(job.location)} · ${html(job.work_type)}${job.salary ? ' · ' + html(job.salary) : ''}</p>
    ${job.publish_at ? `<p>Requested publication ${dateLabel(job.publish_at, true)} Philippine time</p>` : ''}
    ${jobDescription(job.description)}<h3>Qualifications</h3>${jobDescription(job.qualifications)}${extendedJobDetails(job)}
    ${job.skills.length ? `<p>${job.skills.map(html).join(', ')}</p>` : ''}
    ${recruitmentContact(job)}
    <form data-form="review-job" data-id="${job.id}">${select('decision', 'Decision', decisions)}
      ${field('note', 'Note to employer (optional)', '', {type: 'textarea', max: 2000})}${submit('Save decision')}
    </form>
  </details>`;
}

function cpdForm(course = {}) {
  return `<form data-form="cpd-listing" data-id="${course.id ?? ''}" data-source-listing="${!!course.source_listing}">
    ${field('title', 'Program title', course.title, {required: true, max: 200})}
    ${field('provider', 'Provider', course.provider, {required: true, max: 200})}
    ${select('kind', 'Program type', ['Seminar', 'Webinar', 'Training', 'Conference', 'Symposium'], course.kind)}
    ${select('mode', 'Delivery mode', ['Online', 'In person', 'Hybrid', 'See provider'], course.mode)}
    ${field('units', 'Approved CPD units', course.units, {type: 'number', min: 0, upper: 999.99, step: '0.01'})}
    ${field('accreditation', course.source_listing ? 'Accreditation or confirmation notes' : 'Accreditation reference', course.accreditation, {max: 300})}
    ${field('start_date', 'Training date', course.start_date, {type: 'date', required: true})}
    ${field('end_date', 'End date', course.end_date, {type: 'date'})}
    ${field('venue', 'Venue or platform', course.venue, {max: 300})}
    ${field('schedule', 'Schedule or duration', course.schedule, {max: 300})}
    ${field('description', 'Program details', course.description, {type: 'textarea', max: 4000})}
    ${field('fee', 'Fee', course.fee, {required: true, max: 100})}
    ${field('registration_url', course.source_listing ? 'Program source link (HTTPS)' : 'Provider registration link (HTTPS)', course.registration_url, {type: 'url', required: true, max: 1000})}
    ${checkbox('published', course.source_listing ? 'Publish this source listing' : 'Publish this verified listing', course.published)}
    <div class="actions">${submit(course.id ? 'Save changes' : 'Add listing')}
      ${course.id ? action('remove-cpd', 'Remove listing', course.id, 'danger') : ''}</div>
  </form>`;
}

function ticketCard(ticket) {
  const body = ticket.reply ? '&body=' + encodeURIComponent(ticket.reply) : '';
  const email = 'mailto:' + encodeURIComponent(ticket.email) + '?subject=' + encodeURIComponent('Re: ' + ticket.subject) + body;
  return `<details class="row"><summary>${html(ticket.subject)} · ${html(ticket.category)} · ${stateLabel(ticket.status)}</summary>
    <p>${html(ticket.email)} · ${dateLabel(ticket.created_at)}${ticket.member_id ? '' : ' · Guest'}</p>
    <p class="prose">${html(ticket.message)}</p>
    <form data-form="ticket-reply" data-id="${ticket.id}">
      ${select('status', 'Status', [['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved']], ticket.status)}
      ${field('reply', 'Reply', ticket.reply, {type: 'textarea', max: 4000})}
      <div class="actions">${submit('Save response')}<a class="button outline" href="${html(email)}">Open reply in email</a></div>
      ${ticket.member_id ? '' : '<p class="muted">Use email to deliver the saved response to a guest.</p>'}
    </form>
  </details>`;
}

export function adminPage(members, jobs, cpd, tickets) {
  return heading('Admin Dashboard', 'Verify employers, review jobs, maintain CPD listings, and handle support reports.')
    + `<div class="admin-grid">
      <section class="card" aria-labelledby="admin-accounts"><h2 id="admin-accounts">Accounts</h2>
        ${members.length ? `<div class="admin-accounts">${members.map(memberCard).join('')}</div>` : empty('No member accounts yet.')}
      </section>
      <div class="admin-queues">
        <section class="card" aria-labelledby="admin-vacancies"><h2 id="admin-vacancies">Vacancy moderation</h2>
          ${jobs.length ? jobs.map(reviewCard).join('') : empty('No pending or published vacancies.')}
        </section>
        <section class="card" aria-labelledby="admin-inquiries"><h2 id="admin-inquiries">Inquiries and reports</h2>
          ${tickets.length ? tickets.map(ticketCard).join('') : empty('The support queue is empty.')}
        </section>
      </div>
      <section class="card admin-cpd" aria-labelledby="admin-cpd"><h2 id="admin-cpd">Manage CPD listings</h2>
        <details class="row"><summary>Add a CPD listing</summary>${cpdForm()}</details>
        <div class="admin-cpd-list">${cpd.map((course) => `<details class="row"><summary>${html(course.title)} · ${course.published ? 'Published' : 'Draft'}</summary>${cpdForm(course)}</details>`).join('')}</div>
      </section>
    </div>`;
}
