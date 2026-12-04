import {applicationStatuses, dateLabel, manilaDate, safeUrl} from './model.js';
import {action, badge, empty, field, heading, html, nav, select, submit} from './ui.js';

const dayFormat = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Manila', dateStyle: 'short'});
const localTime = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Manila', dateStyle: 'short', timeStyle: 'short'});
const dayOf = (date) => dayFormat.format(new Date(date));
const addDays = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
const divide = (part, total) => total ? Math.round(100 * part / total) : 0;

function groupBy(entries, keyOf) {
  const groups = new Map();
  for (const entry of entries) {
    const key = keyOf(entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  return groups;
}

export const eventTypes = {
  interview: 'Interview', cpd: 'CPD activity', education: 'Further education', deadline: 'Application deadline',
  professional: 'Professional event', credential: 'License or certification expiration', personal: 'Personal reminder',
};
const eventOptions = Object.entries(eventTypes);
const ownEventTypes = eventOptions.filter(([key]) => key !== 'interview');
const eventStatuses = [['scheduled', 'Scheduled'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];
const reminderOptions = [['', 'None'], ['15', '15 minutes before'], ['60', '1 hour before'], ['1440', '1 day before'], ['10080', '1 week before']];

function completion(profile) {
  const data = profile?.data ?? {};
  const present = (value) => typeof value === 'string' && value.trim().length > 0;
  const sections = [
    ['photo', 'Profile photo', 5, Boolean(profile?.photo)],
    ['name', 'Personal information', 10, present(profile?.name) && present(data.location)],
    ['contact_email', 'Contact information', 10, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact_email ?? '') || /\d{7}/.test((data.phone ?? '').replace(/\D/g, ''))],
    ['summary', 'Professional summary', 10, present(data.summary)],
    ['education', 'Education', 15, present(data.education)],
    ['career_status', 'Career status or qualifications', 15, present(data.career_status) || present(data.qualifications)],
    ['experience', 'Work or clinical experience', 15, present(data.experience), ['Student nurse', 'New graduate'].includes(data.career_status)],
    ['skills', 'Skills', 10, present(data.skills)],
    ['certifications', 'Certifications and training', 5, present(data.certifications)],
    ['preferred_location', 'Career preferences', 5, present(data.preferred_location)],
  ].filter(([, , , completed, optional]) => completed || !optional);
  return {sections, score: divide(sections.reduce((sum, [, , weight, done]) => sum + (done ? weight : 0), 0),
    sections.reduce((sum, [, , weight]) => sum + weight, 0))};
}

function profileProgress(profile) {
  const {sections, score} = completion(profile);
  const next = sections.find(([, , , done]) => !done);
  return `<section class="card"><h2>Profile completion</h2><div class="career-ring" style="--progress:${score}%" aria-label="${score}% complete"><strong>${score}%</strong></div>
    <p>${next ? 'Suggested next step: ' + html(next[1]) : 'Your professional profile is complete.'}</p>
    ${nav(next ? 'profile?field=' + next[0] : 'profile', next ? 'Complete my profile' : 'View profile', 'secondary')}
    <details><summary>Profile checklist</summary><ul class="career-checklist">${sections.map(([key, label, , done]) =>
      `<li>${done ? '✓ ' + html(label) : `<a href="#profile?field=${key}">${html(label)}</a>`}</li>`).join('')}</ul></details>
  </section>`;
}

export function scheduledEvents(events, applications) {
  return [...events, ...applications.filter((item) => item.status === 'interview' && item.interview_at
    && !['declined', 'reschedule'].includes(item.interview_response)).map((item) => ({
    id: 'interview-' + item.id, category: 'interview', title: item.jobs?.title ?? 'Interview',
    starts_at: item.interview_at, ends_at: null, description: item.interview_message, location: item.jobs?.company,
    status: item.interview_response === 'accepted' ? 'confirmed' : 'invited',
  }))].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

function counts({profile, matches, saved, applications, external, events}) {
  const active = applications.filter(({status}) => ['submitted', 'reviewing', 'shortlisted', 'interview'].includes(status)).length;
  const interviews = scheduledEvents([], applications).filter(({starts_at}) => Date.parse(starts_at) > Date.now()).length;
  const completed = events.filter(({category, status}) => category === 'cpd' && status === 'completed');
  const units = Math.round(completed.reduce((sum, item) => sum + Number(item.cpd_units ?? 0), 0) * 100) / 100;
  return {score: completion(profile).score, matches: matches.length, saved: saved.length, active, external: external.length,
    interviews, units, completed: completed.length};
}

const activityTypes = {
  profile: ['Profile', 'Profile updated', 'profile'], cv: ['CV', 'CV updated', 'cv'],
  shared_cv: ['CV', 'Digital CV sharing enabled', 'nfc'], saved_job: ['Employment', 'Job saved', 'jobs?list=saved'],
  saved_cpd: ['CPD and Education', 'CPD program saved', 'cpd?list=saved'],
  external_application: ['Employment', 'External application recorded', 'applications'],
  application: ['Employment', 'Application submitted', 'applications'],
  application_status: ['Employment', 'Application status changed', 'applications'],
  interview: ['Employment', 'Interview invitation scheduled', 'calendar'],
  interview_response: ['Employment', 'Interview response sent', 'applications?status=interview'],
  calendar: ['Schedule', 'Calendar event added', 'calendar'],
  cpd_completed: ['CPD and Education', 'CPD completion recorded', 'calendar?category=cpd'],
};

function activityList(activity) {
  const today = manilaDate();
  const groups = groupBy(activity, ({created_at}) => {
    const day = dayOf(created_at);
    return day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : day >= addDays(today, -6) ? 'Past week' : 'Earlier';
  });
  return [...groups].map(([group, entries]) => `<h3>${group}</h3><ul class="career-list">${entries.map((entry) => {
    const [, title, href] = activityTypes[entry.kind];
    return `<li><a href="#${href}">${title}</a>${entry.detail ? `<span>${html(entry.detail)}</span>` : ''}
      <small>${dateLabel(entry.created_at, true)}</small></li>`;
  }).join('')}</ul>`).join('') || empty('Your career activity will appear here as you use NURSYNC.');
}

export function activityPage(activity, params) {
  const categories = [...new Set(Object.values(activityTypes).map(([category]) => category))];
  const category = params.get('category') ?? '';
  const days = [7, 30, 90].includes(Number(params.get('days'))) ? Number(params.get('days')) : 30;
  const today = manilaDate();
  const first = addDays(today, 1 - days);
  const period = activity.filter((entry) => dayOf(entry.created_at) >= first && (!category || activityTypes[entry.kind][0] === category));
  const daily = groupBy(period, (entry) => dayOf(entry.created_at));
  const page = Math.min(Math.max(1, Number.parseInt(params.get('page'), 10) || 1), Math.max(1, Math.ceil(period.length / 20)));
  const link = (next) => 'activity?' + new URLSearchParams({category, days: String(days), page: String(next)});
  const maximum = Math.max(1, ...[...daily.values()].map((entries) => entries.length));
  return heading('Recent Activity', 'Review your recorded career actions.')
    + `<form class="card career-toolbar" data-form="view-filters">
      ${select('category', 'Activity category', [['', 'All activities'], ...categories], category)}
      ${select('days', 'Time range', ['7', '30', '90'].map((value) => [value, 'Last ' + value + ' days']), String(days))}
      ${submit('Apply filters')}</form>
      ${period.length ? `<section class="card"><h2>Activity by day</h2><ul class="career-bars">${[...daily].reverse().map(([day, rows]) =>
        `<li><span>${dateLabel(day)}</span><meter min="0" max="${maximum}" value="${rows.length}" aria-label="Activities on ${dateLabel(day)}"></meter><strong>${rows.length}</strong></li>`).join('')}</ul></section>` : ''}
      <section class="card">${activityList(period.slice((page - 1) * 20, page * 20))}
        <div class="actions">${page > 1 ? nav(link(page - 1), 'Previous page', 'outline') : ''}
          ${period.length > page * 20 ? nav(link(page + 1), 'Next page', 'outline') : ''}</div>
      </section>`;
}

function recommendations({profile, cv, matches, applications}) {
  const next = completion(profile).sections.find(([, , , done]) => !done);
  return `<ul class="career-list">
    ${next ? `<li><a href="#profile?field=${next[0]}">Add ${html(next[1].toLowerCase())} to your profile</a></li>` : ''}
    ${!cv?.data?.name ? '<li><a href="#cv">Create a CV for your next application</a></li>' : ''}
    ${matches.length ? '<li><a href="#matching">Review jobs that match your recorded skills or experience</a></li>' : '<li><a href="#jobs">Browse current nursing vacancies</a></li>'}
    ${applications.some(({status}) => status === 'reviewing') ? '<li><a href="#applications">Review applications awaiting an update</a></li>' : ''}
    <li><a href="#cpd">Explore professional development programs</a></li>
  </ul>`;
}

export function dashboardPage(data) {
  const stats = counts(data);
  const firstName = data.profile?.name?.trim().split(/\s+/)[0];
  const metrics = [['Profile completion', stats.score + '%', 'profile'], ['Job matches', stats.matches, 'matching'],
    ['Active applications', stats.active, 'applications'], ['Saved jobs', stats.saved, 'jobs?list=saved'],
    ['External applications', stats.external, 'applications'], ['Interview invitations', stats.interviews, 'calendar?category=interview'],
    ['Self-recorded CPD units', stats.units, 'calendar?category=cpd']];
  const upcoming = scheduledEvents(data.events, data.applications).filter((event) => event.status !== 'cancelled' && Date.parse(event.starts_at) > Date.now()).slice(0, 4);
  return `<div class="career-welcome">${heading(firstName ? 'Welcome, ' + html(firstName) : 'Nurse Dashboard', 'Your applications, schedule, and career progress in one place.', nav('jobs', 'Find jobs', 'secondary'))}</div>
    <section class="career-snapshot" aria-labelledby="career-snapshot">
      <header class="career-snapshot-header"><h2 id="career-snapshot">Career Snapshot</h2>
        <a href="#insights" class="career-snapshot-link" aria-label="View career insights"><span aria-hidden="true">›</span></a>
      </header>
      <div class="career-metrics">${metrics.map(([label, value, route]) => `<a class="metric" href="#${route}"><strong>${value}</strong><span>${label}</span></a>`).join('')}</div>
    </section>
    <div class="career-grid"><div class="career-column">
      <section class="card"><h2>Quick access</h2><div class="actions">${nav('cv', 'CV Creator', 'outline')}${nav('nfc', 'Digital CV', 'outline')}
        ${nav('applications', 'Applications', 'outline')}${nav('cpd', 'CPD Finder', 'outline')}${nav('insights', 'Career Insights', 'outline')}</div></section>
      <section class="card"><h2>Recommended jobs</h2>${data.matches.length ? `<ul class="career-list">${data.matches.slice(0, 3).map(({job, met, total}) =>
        `<li><a href="#job?id=${encodeURIComponent(job.id)}">${html(job.title)}</a><span>${html(job.company)} · ${met} of ${total} listed criteria met</span></li>`).join('')}</ul>`
        : empty('Job matches will appear when your saved skills or experience meet criteria in current NURSYNC vacancies.')}${nav('matching', 'View job matches', 'outline')}</section>
      <section class="card"><h2>Recent Activity</h2>${activityList(data.activity.slice(0, 5))}${nav('activity', 'View activity history', 'outline')}</section>
    </div><aside class="career-column">
      ${profileProgress(data.profile)}
      <section class="card"><h2>Upcoming schedule</h2>${upcoming.length ? `<ul class="career-list">${upcoming.map((event) =>
        `<li><a href="#calendar?date=${dayOf(event.starts_at)}">${html(event.title)}</a><span>${dateLabel(event.starts_at, true)}</span></li>`).join('')}</ul>`
        : empty('No upcoming events.')}${nav('calendar', 'Open calendar', 'secondary')}</section>
      <section class="card"><h2>Career recommendations</h2>${recommendations(data)}</section>
    </aside></div>`;
}

export function insightsPage(data) {
  const stats = counts(data);
  const {matches, applications, profile, cv, events} = data;
  const cvSections = ['name', 'summary', 'education', 'experience', 'skills'];
  const cvCount = cvSections.filter((key) => cv?.data?.[key]?.trim()).length;
  const statuses = ['submitted', 'reviewing', 'shortlisted', 'interview', 'hired', 'declined', 'withdrawn'];
  const skills = [...groupBy(matches.flatMap(({job}) => [...new Set(job.skills.map((skill) => skill.trim().toLowerCase()))]).filter(Boolean), (skill) => skill)]
    .sort((a, b) => b[1].length - a[1].length).slice(0, 10);
  const recorded = new Set(String(profile?.data?.skills ?? '').toLowerCase().split(/[,;\n]/).map((value) => value.trim()));
  const average = matches.length ? Math.round(matches.reduce((sum, entry) => sum + entry.met / entry.total, 0) / matches.length * 100) : null;
  const goal = Number(profile?.data?.cpd_target ?? 0);
  return heading('Career Insights', 'Understand your progress using your saved profile and activity.')
    + `<div class="career-grid"><div class="career-column">
      <section class="card"><h2>Career readiness</h2><p><strong>${stats.score}%</strong> of applicable profile fields completed · <strong>${cvCount}/${cvSections.length}</strong> core CV sections filled</p>
        <p>Profile completion weights your saved sections. The CV check counts your name, summary, education, experience, and skills. These measures describe document completeness.</p>${nav('cv', 'Review CV', 'outline')}</section>
      <section class="card"><h2>Application stages</h2><p>Counts reflect current status in NURSYNC.</p>
        <ul class="career-list">${statuses.map((status) => `<li><a href="#applications?status=${status}">${applicationStatuses[status]}</a>
          <strong>${applications.filter((item) => item.status === status).length}</strong></li>`).join('')}</ul>
        ${nav('applications', 'View applications', 'outline')}</section>
      <section class="card"><h2>Job match analysis</h2>
        ${average === null ? empty('No jobs match your recorded skills or experience yet.') : `<p>Average criteria met across ${matches.length} matched jobs: <strong>${average}%</strong>.</p>
          <p>Top match: <a href="#job?id=${encodeURIComponent(matches[0].job.id)}">${html(matches[0].job.title)}</a> · ${matches[0].met} of ${matches[0].total} criteria met.</p>`}
        <p>Preferred location: ${html(profile?.data?.preferred_location || 'Add a location in your profile')}</p>
        ${nav('matching', 'See why jobs matched', 'outline')}</section>
    </div><aside class="career-column">
      <section class="card"><h2>Skills requested in matching jobs</h2>${skills.length ? `<ul class="career-list">${skills.map(([skill, entries]) =>
        `<li><strong>${html(skill)}</strong><span>${entries.length} matching listings · ${recorded.has(skill) ? 'In your profile' : 'Missing from your profile'}</span></li>`).join('')}</ul>` : empty('No skills data from matched jobs yet.')}${nav('cpd', 'Explore training', 'outline')}</section>
      <section class="card"><h2>Professional development</h2><p><strong>${stats.units}</strong> self-recorded CPD units from ${stats.completed} completed activities.</p>
        ${goal > 0 ? `<p>${stats.units} of ${goal} units toward your personal goal</p><progress max="${goal}" value="${Math.min(stats.units, goal)}" aria-label="Personal CPD goal progress"></progress>` : ''}
        <p>${events.filter((event) => event.category === 'cpd' && event.status === 'scheduled' && Date.parse(event.starts_at) > Date.now()).length} upcoming CPD activities on your calendar.</p>
        <div class="actions">${nav('calendar?category=cpd', 'Manage CPD activities', 'outline')}${nav('profile?field=cpd_target', 'Set CPD goal', 'secondary')}</div></section>
      <section class="card"><h2>Career recommendations</h2>${recommendations(data)}</section>
    </aside></div>`;
}

function eventDetails(event) {
  const interview = event.category === 'interview';
  const meeting = safeUrl(event.meeting_url);
  return `<article class="career-event event-${event.category}"><h3>${html(event.title)}</h3>
    <p>${dateLabel(event.starts_at, true)}${event.ends_at ? ' – ' + dateLabel(event.ends_at, true) : ''}</p>
    <p>${badge(eventTypes[event.category])} ${badge(interview && event.status === 'invited' ? 'Employer invitation' : event.status)}${event.cpd_units != null ? ' · ' + html(event.cpd_units) + ' self-recorded units' : ''}</p>
    ${event.location ? `<p>${html(event.location)}</p>` : ''}${event.description ? `<p class="prose">${html(event.description)}</p>` : ''}
    ${event.reminder_minutes ? `<p class="muted">Reminder: ${reminderOptions.find(([value]) => Number(value) === event.reminder_minutes)?.[1] ?? ''}</p>` : ''}
    <div class="actions">${meeting ? `<a class="button outline" href="${html(meeting)}" target="_blank" rel="noopener noreferrer">Join meeting</a>` : ''}
      ${event.job_id ? nav('job?id=' + encodeURIComponent(event.job_id), 'Open vacancy', 'outline')
        : interview ? nav('applications?status=interview', 'View invitation', 'outline')
        : nav('calendar?date=' + dayOf(event.starts_at) + '&edit=' + encodeURIComponent(event.id), 'Edit event', 'outline')}
      ${action('export-career-event', 'Export .ics', event.id, 'outline')}
    </div></article>`;
}

export function calendarPage(events, params, course = null, recruitment = false) {
  const today = manilaDate();
  const dateParam = params.get('date');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam ?? '') && Number.isFinite(Date.parse(dateParam)) ? dateParam : course?.start_date ?? today;
  const view = ['month', 'week', 'day', 'agenda'].includes(params.get('view')) ? params.get('view') : 'month';
  const category = Object.hasOwn(eventTypes, params.get('category')) ? params.get('category') : '';
  const selected = events.find((event) => event.id === params.get('edit') && event.category !== 'interview');
  const monthStart = date.slice(0, 7) + '-01';
  const weekday = (day) => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const weekStart = addDays(date, -weekday(date));
  const anchor = view === 'month' ? addDays(monthStart, -weekday(monthStart)) : view === 'week' ? weekStart : date;
  const moveMonth = (offset) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1 + offset, 1)).toISOString().slice(0, 10);
  const calendarLink = (day, targetView = view) => (recruitment ? 'recruitment-calendar?' : 'calendar?') + new URLSearchParams({date: day, view: targetView, category});
  const jump = view === 'week' ? 7 : view === 'agenda' ? 30 : 1;
  const visible = events.filter((event) => !category || event.category === category);
  const byDate = groupBy(visible, (event) => dayOf(event.starts_at));
  const agenda = view === 'agenda' ? visible.filter((event) => dayOf(event.starts_at) >= date && dayOf(event.starts_at) < addDays(date, 30)) : byDate.get(date) ?? [];
  const addCategory = ownEventTypes.some(([value]) => value === category) ? category : 'personal';
  return heading(recruitment ? 'Recruitment Calendar' : 'Calendar', recruitment ? 'Application deadlines and interviews in Philippine time.'
    : 'Manage your schedule in Philippine time. Reminders appear in NURSYNC when you open the workspace.')
    + `<form class="card career-toolbar" data-form="view-filters">
      ${select('view', 'Calendar view', [['month', 'Month'], ['week', 'Week'], ['day', 'Day'], ['agenda', '30-day agenda']], view)}
      ${field('date', 'Date', date, {type: 'date', required: true})}${select('category', 'Event category', [['', 'All categories'], ...eventOptions], category)}
      ${submit('Apply filters')}</form>
      <div${recruitment ? '' : ' class="career-grid"'}><section class="card">
        <div class="actions">${nav(calendarLink(view === 'month' ? moveMonth(-1) : addDays(date, -jump)), 'Previous', 'outline')}
          ${nav(calendarLink(today), 'Today', 'outline')}${nav(calendarLink(view === 'month' ? moveMonth(1) : addDays(date, jump)), 'Next', 'outline')}</div>
        ${view === 'month' || view === 'week' ? `<div class="career-calendar">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => `<strong>${day}</strong>`).join('')}
          ${Array.from({length: view === 'month' ? 42 : 7}, (_, index) => {
            const day = addDays(anchor, index);
            const total = byDate.get(day)?.length ?? 0;
            return `<a href="#${html(calendarLink(day))}" aria-label="${dateLabel(day)}, ${total} events"${day === date ? ' aria-current="date"' : ''}>
              <span>${Number(day.slice(-2))}</span>${total ? `<small>${total}</small>` : ''}</a>`;
          }).join('')}</div>` : ''}
        <h2>${view === 'agenda' ? '30-day agenda from ' : ''}${dateLabel(date)}</h2>
        ${agenda.map(eventDetails).join('') || empty('No events scheduled in this view.')}
      </section>${recruitment ? '' : `<aside class="card"><h2>${selected ? 'Edit event' : course ? 'Add CPD activity' : 'Add an event'}</h2>
        ${course && !selected ? `<p>Confirm the event times with ${html(course.provider)}. Saving creates a calendar entry. Register with the provider separately.</p>
          ${safeUrl(course.registration_url) ? `<a href="${html(safeUrl(course.registration_url))}" target="_blank" rel="noopener noreferrer">Open program source</a>` : ''}` : ''}
        <form data-form="career-event" data-id="${selected?.id ?? ''}">
          ${field('title', 'Event title', selected?.title ?? course?.title?.slice(0, 160) ?? '', {max: 160, required: true})}
          ${select('category', 'Category', ownEventTypes, selected?.category ?? (course ? 'cpd' : addCategory))}
          ${field('start', 'Starts (Philippine time)', selected ? localTime.format(new Date(selected.starts_at)).replace(' ', 'T') : date + 'T09:00', {type: 'datetime-local', required: true})}
          ${field('end', 'Ends (Philippine time)', selected ? localTime.format(new Date(selected.ends_at)).replace(' ', 'T') : (course?.end_date || date) + 'T10:00', {type: 'datetime-local', required: true})}
          ${field('location', 'Location', selected?.location ?? course?.venue?.slice(0, 160), {max: 160})}
          ${field('meeting_url', 'Meeting link (HTTPS)', selected?.meeting_url, {type: 'url', max: 1000})}
          ${field('description', 'Description', selected?.description ?? course?.schedule, {type: 'textarea', max: 2000})}
          ${select('reminder_minutes', 'In-app reminder', reminderOptions, String(selected?.reminder_minutes ?? ''))}
          ${select('status', 'Status', eventStatuses, selected?.status ?? 'scheduled')}
          ${field('cpd_units', 'Self-recorded units (completed CPD only)', selected?.cpd_units, {type: 'number', min: 0, upper: 999.99, step: '0.01'})}
          <div class="actions">${submit('Save event')}${selected ? action('delete-career-event', 'Delete event', selected.id, 'outline') : ''}</div>
        </form>
      </aside>`}</div>`;
}

export function exportCalendarEvent(event) {
  const icsText = (value) => String(value ?? '').replace(/\\/g, '\\\\').replace(/\r?\n|\r/g, '\\n').replace(/([;,])/g, '\\$1');
  const date = (value) => new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NURSYNC//Career Calendar//EN', 'BEGIN:VEVENT',
    'UID:' + event.id + '@nursync', 'DTSTAMP:' + date(Date.now()), 'DTSTART:' + date(event.starts_at),
    ...(event.ends_at ? ['DTEND:' + date(event.ends_at)] : []), 'SUMMARY:' + icsText(event.title),
    'LOCATION:' + icsText(event.location), 'DESCRIPTION:' + icsText(event.description),
    ...(safeUrl(event.meeting_url) ? ['URL:' + safeUrl(event.meeting_url)] : []),
    ...(event.reminder_minutes ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Event reminder',
      'TRIGGER:-PT' + event.reminder_minutes + 'M', 'END:VALARM'] : []),
    'END:VEVENT', 'END:VCALENDAR'];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], {type: 'text/calendar;charset=utf-8'}));
  Object.assign(document.createElement('a'), {href: url, download: 'nursync-event.ics'}).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
