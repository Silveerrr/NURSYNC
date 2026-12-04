import {dateLabel, manilaDate, safeUrl} from './model.js';
import {uploadedJobPhoto} from './listing-photos.js';
import {action, badge, checkbox, empty, field, heading, html, nav, select, submit} from './ui.js';

const specialties = ['Emergency Room Nurse', 'Intensive Care Unit Nurse', 'Medical-Surgical Nurse', 'Operating Room Nurse',
  'Pediatric Nurse', 'Dialysis Nurse', 'Community Health Nurse', 'Occupational Health Nurse', 'Psychiatric Nurse',
  'Nursing Educator', 'General Staff Nurse'];
const certifications = ['PRC Registered Nurse License', 'Basic Life Support (BLS)', 'Advanced Cardiovascular Life Support (ACLS)',
  'Pediatric Advanced Life Support (PALS)', 'Basic Occupational Safety and Health (BOSH)', 'Intravenous Therapy Training'];
const benefits = ['Government-mandated benefits', 'Health insurance', 'Life insurance', 'Paid leave', 'Hazard pay', 'Night differential',
  'Overtime pay', 'Transportation allowance', 'Meal allowance', 'Uniform allowance', 'Performance bonuses',
  'Continuing Professional Development opportunities', 'Professional training and certifications', 'Career advancement opportunities'];
const flags = {
  fresh_graduates: 'Fresh graduates welcome', experience_required: 'Previous nursing experience required',
  specialty_experience: 'Specialty experience required', training_provided: 'Training provided',
  weekends: 'Weekend duties', holidays: 'Holiday duties', overtime: 'Overtime', on_call: 'On-call duties',
};
const steps = ['Job information', 'Description', 'Qualifications', 'Salary and benefits', 'Work schedule',
  'Application requirements', 'Recruitment', 'Job matching', 'Review and submit'];
const area = (name, label, data, required = false, max = 3000) => field(name, label, data[name], {type: 'textarea', max, required});
const list = (name, label, options, data) => `<fieldset class="job-editor-options"><legend>${label}</legend>${options.map((value, i) =>
  checkbox(name + '_' + i, value, !!data[name + '_' + i])).join('')}</fieldset>`;
const flagFields = (names, data) => names.map((name) => checkbox(name, flags[name], !!data[name])).join('');
const optionsSelected = (data, prefix, options) => options.filter((value, index) => data[prefix + '_' + index]);
const dateTime = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Manila', dateStyle: 'short', timeStyle: 'short'});
const questionTypes = [['short','Short answer'], ['long','Long answer'], ['yes_no','Yes or no'], ['choice','Multiple choice'], ['pdf','PDF upload']];

const editorFields = [
  'specialty', 'arrangement', 'responsibilities', 'scope', 'environment', 'education', 'license', 'competencies', 'technical',
  'communication', 'preferred', 'extra_certifications', 'pay_visibility', 'minimum_salary', 'maximum_salary', 'currency', 'frequency',
  'negotiable', 'extra_benefits', 'shift', 'hours', 'working_days', 'rest_days', 'start_date', 'require_cv', 'require_cover_letter',
  'supporting_documents', 'interview_method', 'hiring_date', 'recruitment_process', 'application_instructions', 'priority',
  ...Object.keys(flags), ...certifications.map((value, i) => 'cert_' + i), ...benefits.map((value, i) => 'benefit_' + i),
];

export function listingEditorData(job) {
  const questions = Object.fromEntries((job.listing_details?.questions || []).flatMap((q, i) =>
    Object.entries({text:q.text,type:q.type,options:q.options?.join('\n'),required:q.required}).map(([key,value]) => [`question_${i}_${key}`, value])));
  return {...job.listing_details, ...questions, title: job.title, location: job.location, market: job.market, work_type: job.work_type,
    description: job.description, qualifications: job.qualifications, skills: job.skills.join(', '), min_years: job.min_years,
    old_salary: job.listing_details?.pay_visibility ? '' : job.salary, openings: job.openings || 1, listing_photo: job.listing_photo,
    contact_name: job.contact_name, contact_email: job.contact_email, contact_phone: job.contact_phone, contact_url: job.contact_url,
    application_opens: job.application_opens, application_deadline: job.application_deadline,
    publish_at: job.publish_at && Date.parse(job.publish_at) > Date.now() ? dateTime.format(new Date(job.publish_at)).replace(' ', 'T') : '',
  };
}

function descriptionField(name, label, data, required = false) {
  return `<div class="job-editor-description">
    ${area(name, label, data, required, name === 'description' ? 8000 : 3000)}
    <div class="actions" aria-label="Format ${label}">${action('format-job-bold', 'Bold', name, 'outline')}
      ${action('format-job-bullets', 'Bullets', name, 'outline')}${action('format-job-numbered', 'Numbered list', name, 'outline')}</div>
  </div>`;
}

export function jobEditorPage(member, draft, target) {
  const d = draft.data;
  const name = (key, label, options = {}) => field(key, label, d[key], options);
  const choose = (key, label, options, fallback = '') => select(key, label, options, d[key] ?? fallback);
  const optional = (key, label, options) => choose(key, label, [['', 'Select an option'], ...options]);
  const required = {required: true, max: 160};
  const flag = (key, label) => checkbox(key, label, !!d[key]);
  const sections = [
    `${name('title','Job title',required)}
      ${name('specialty','Department or specialty',{max: 150, suggestions: 'nursing-specialties'})}
      <datalist id="nursing-specialties">${specialties.map((value) => `<option value="${html(value)}"></option>`).join('')}</datalist>
      ${name('location','City, province, or country',required)}
      ${choose('market','Job market',['Philippines','International'],'Philippines')}
      ${field('openings','Number of vacancies',d.openings ?? 1,{type:'number',min:1,upper:1000,required:true})}
      ${choose('work_type','Employment type',['Full-time','Part-time','Contract'],'Full-time')}
      ${optional('arrangement','Work arrangement',['On-site','Hybrid','Remote'])}`,
    `${action('draft-job-description','Draft description from job title', '', 'secondary')}
      ${descriptionField('description','Job overview',d,true)}${descriptionField('responsibilities','Duties and responsibilities',d)}
      ${descriptionField('scope','Scope of practice',d)}${descriptionField('environment','Work environment',d)}`,
    `${name('education','Minimum education',{max:300})}${name('license','Professional license',{max:300})}
      ${field('min_years','Minimum years of clinical experience',d.min_years ?? 0,{type:'number',min:0,upper:80,required:true})}
      ${list('cert','Required certifications',certifications,d)}${area('extra_certifications','Other required certifications',d)}
      ${area('competencies','Required clinical competencies',d)}${area('technical','Technical skills',d)}
      ${area('communication','Communication skills',d)}
      ${action('draft-job-qualifications','Draft qualifications from specialty','','secondary')}
      ${area('qualifications','Other required qualifications',d,true,5000)}${area('preferred','Preferred qualifications',d)}
      ${flagFields(['fresh_graduates','experience_required','specialty_experience','training_provided'],d)}`,
    `${name('minimum_salary','Minimum salary',{type:'number',min:0,upper:999999999,step:'0.01'})}
      ${name('maximum_salary','Maximum salary',{type:'number',min:0,upper:999999999,step:'0.01'})}
      ${choose('currency','Currency',['PHP','USD','SGD','AED','SAR','GBP','EUR','AUD','CAD'],'PHP')}
      ${choose('frequency','Salary frequency',['Hourly','Daily','Monthly','Annually'],'Monthly')}
      ${choose('pay_visibility','Salary visibility',[['public','Public'],['confidential','Confidential']],'public')}
      ${flag('negotiable','Salary negotiable')}${list('benefit','Employee benefits',benefits,d)}
      ${area('extra_benefits','Custom benefits',d)}`,
    `${optional('shift','Shift',['Morning','Afternoon','Night','Rotating','Flexible'])}
      ${name('hours','Hours per shift',{type:'number',min:1,upper:24,step:'0.5'})}
      ${name('working_days','Working days',{max:250})}${name('rest_days','Rest days',{max:250})}
      ${name('start_date','Expected start date',{type:'date'})}${flagFields(['weekends','holidays','overtime','on_call'],d)}`,
    `${flag('require_cv','Require a saved NURSYNC CV')}${flag('require_cover_letter','Require a cover letter in the application message')}
      ${area('supporting_documents','Additional documents to request after application',d)}
      <p class="muted">Use the recruitment instructions to tell shortlisted candidates how to submit additional documents.</p>
      ${Array.from({length:3}, (_, i) => `<details class="row"><summary>Screening question ${i + 1} (optional)</summary>
        ${name(`question_${i}_text`,'Question',{max:300})}${choose(`question_${i}_type`,'Answer type',questionTypes,'short')}
        ${area(`question_${i}_options`,'Multiple choice options (one per line)',d,false,1200)}
        ${flag(`question_${i}_required`,'Require an answer')}</details>`).join('')}`,
    `${name('application_opens','Application opening date',{type:'date'})}${name('application_deadline','Application deadline',{type:'date'})}
      ${name('hiring_date','Expected hiring date',{type:'date'})}${optional('interview_method','Interview method',['In person','Video call','Phone call','Hybrid'])}
      ${area('recruitment_process','Recruitment process',d)}${area('application_instructions','Additional application instructions',d)}
      ${name('contact_name','Recruiter or department',{max:150})}${name('contact_email','Recruiting email',{type:'email',max:254})}
      ${name('contact_phone','Recruiting phone',{type:'tel',max:60})}${name('contact_url','Recruitment website (HTTPS)',{type:'url',max:500})}
      <label class="field"><span>Listing photo (optional)</span><input type="file" name="listing_photo" accept="image/jpeg,image/png,image/webp"></label>
      ${flag('remove_photo','Remove the saved listing photo')}
      <p class="muted">Recruiting contacts and the photo are public after approval.</p>`,
    `${area('skills','Required matching skills (comma separated)',d,false,1500)}
      ${area('priority','Priority qualifications for reviewer reference',d)}
      <p class="muted">NURSYNC matches the listed skills and minimum years against saved nurse profiles. Employers make the recruitment decisions.</p>`,
    `<p>Review your listing before sending it for approval. Leave publication time blank to go live after approval, or choose a future Philippine date and time.</p>
      ${target ? '<p>Submitting edits returns this listing to moderation. Existing applications stay with the listing.</p>' : ''}
      ${name('publish_at','Schedule publication (Philippine time)',{type:'datetime-local'})}`,
  ];
  return heading(target ? 'Edit Job Listing' : 'Create a Job Listing', 'Posting for ' + html(member.verified_organization),
    nav('job-listings', 'My Job Listings', 'outline'))
    + `<div class="job-editor-grid">
      <section class="card"><form data-form="job-editor" data-id="${html(draft.id)}" data-target="${html(target ?? '')}" novalidate>
        <p class="muted" data-job-draft-status role="status">Draft saves automatically as you work.</p>
        <label class="field"><span data-job-step-label>Step 1 of ${steps.length}</span><progress data-job-progress max="${steps.length}" value="1"></progress></label>
        ${sections.map((contents, index) => `<section class="job-editor-step" data-job-step="${index}"${index ? ' hidden' : ''}><h2 tabindex="-1">${steps[index]}</h2>${contents}</section>`).join('')}
        <div class="actions job-editor-actions">
          ${action('job-editor-prev','Previous','','outline')}${action('job-editor-next','Next')}
          ${action('job-editor-save','Save draft','','outline')}${action('job-editor-preview','Preview listing','','outline')}
          <span data-job-submit hidden>${submit('Submit for approval')}</span>
        </div>
      </form></section>
      <section class="card job-editor-preview" id="job-editor-preview" tabindex="-1"><h2>Listing preview</h2><div data-job-preview></div></section>
    </div>`;
}

export function listingPayload(data, photo) {
  const salary = new Intl.NumberFormat('en-PH', {maximumFractionDigits: 2});
  const numbers = [data.minimum_salary, data.maximum_salary].filter((value) => value !== '' && value != null);
  const salaryText = data.pay_visibility === 'confidential' ? 'Confidential' : numbers.length
    ? [data.currency + ' ' + numbers.map((value) => salary.format(Number(value))).join('–'), data.frequency?.toLowerCase()].filter(Boolean).join(' / ')
    : data.old_salary || '';
  const details = Object.fromEntries(editorFields.filter((key) => data[key]).map((key) => [key, data[key]]));
  for (const key of ['negotiable', 'require_cv', 'require_cover_letter', ...Object.keys(flags)]) {
    if (details[key]) details[key] = true;
  }
  const questions = Array.from({length:3}, (_, i) => ({
    text: data[`question_${i}_text`], type: data[`question_${i}_type`], required: !!data[`question_${i}_required`],
    options: data[`question_${i}_type`] === 'choice'
      ? [...new Set((data[`question_${i}_options`] || '').split('\n').map((value) => value.trim()).filter(Boolean))] : [],
  })).filter((question) => question.text);
  if (questions.length) details.questions = questions;
  if (data.pay_visibility === 'confidential') {
    delete details.minimum_salary;
    delete details.maximum_salary;
  }
  return {title: data.title || '', location: data.location || '', market: data.market || 'Philippines', work_type: data.work_type || 'Full-time',
    description: data.description || '', qualifications: data.qualifications || '',
    skills: [...new Set(String(data.skills || '').split(/[,;\n]/).map((skill) => skill.trim()).filter(Boolean))],
    min_years: Number(data.min_years) || 0, openings: Number(data.openings) || 1,
    salary: [salaryText, data.negotiable && data.pay_visibility !== 'confidential' ? 'Negotiable' : ''].filter(Boolean).join(' · '),
    contact_name: data.contact_name || '', contact_email: data.contact_email || '', contact_phone: data.contact_phone || '',
    contact_url: safeUrl(data.contact_url), listing_photo: photo || null, application_opens: data.application_opens || null,
    application_deadline: data.application_deadline || null, publish_at: data.publish_at ? data.publish_at + '+08:00' : null,
    listing_details: details};
}

function formatted(value) {
  const bold = (line) => html(line).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return String(value ?? '').split(/\r?\n/).map((line) => {
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    return bullet ? '• ' + bold(bullet[1]) : bold(line);
  }).join('<br>');
}

export function jobDescription(value) {
  return `<p class="prose">${formatted(value)}</p>`;
}

export function screeningFields(job) {
  return (job.listing_details?.questions || []).map((question, i) => {
    const name = 'screening_' + i;
    if (question.type === 'pdf') return `<label class="field"><span>${html(question.text)} (PDF, up to 192 KB${question.required ? ', required' : ''})</span>
      <input type="file" name="${name}" accept="application/pdf" ${question.required ? 'required' : ''}></label>`;
    if (question.type === 'yes_no' || question.type === 'choice') {
      const choices = question.type === 'yes_no' ? ['Yes','No'] : question.options;
      return select(name, question.text + (question.required ? ' (required)' : ''), [['','Choose an answer'], ...choices], '', question.required);
    }
    return field(name, question.text + (question.required ? ' (required)' : ''), '', {
      type: question.type === 'long' ? 'textarea' : 'text', max: question.type === 'long' ? 2000 : 300, required: question.required,
    });
  }).join('');
}

export function screeningAnswers(item) {
  return (Array.isArray(item.screening_answers) ? item.screening_answers : []).map((answer, i) =>
    `<p><strong>${html(answer.question)}</strong><br>${answer.type === 'pdf' && /^data:application\/pdf;base64,JVBERi0[A-Za-z0-9+/=]+$/.test(answer.value)
      ? `<a href="${answer.value}" download="screening-document-${i + 1}.pdf">Download PDF</a>` : html(answer.value)}</p>`).join('');
}

export function extendedJobDetails(job) {
  const d = job.listing_details ?? {};
  const education = [d.education, d.license, ...optionsSelected(d, 'cert', certifications), d.extra_certifications].filter(Boolean);
  const conditions = [...optionsSelected(d,'benefit',benefits), d.extra_benefits].filter(Boolean);
  const schedule = [d.shift, d.hours ? d.hours + ' hours per shift' : '', d.working_days, d.rest_days,
    d.start_date ? 'Expected start ' + dateLabel(d.start_date) : '',
    ...['weekends','holidays','overtime','on_call'].filter((key) => d[key]).map((key) => flags[key])].filter(Boolean);
  const application = [d.require_cv ? 'Attach your saved NURSYNC CV.' : '', d.require_cover_letter ? 'Include a cover letter in your application message.' : '',
    d.supporting_documents ? 'Additional documents for shortlisted applicants: ' + d.supporting_documents : '',
    job.application_opens ? 'Applications open ' + dateLabel(job.application_opens) : '',
    job.application_deadline ? 'Apply by ' + dateLabel(job.application_deadline) : '', d.interview_method, d.recruitment_process, d.application_instructions].filter(Boolean);
  const block = (label, values) => values.length ? `<h3>${label}</h3>${values.map(jobDescription).join('')}` : '';
  return block('Duties and work environment', [d.responsibilities,d.scope,d.environment].filter(Boolean))
    + block('Education, license and certifications', education)
    + block('Competencies and other qualifications', [d.competencies,d.technical,d.communication,
      ...['fresh_graduates','experience_required','specialty_experience','training_provided'].filter((key) => d[key]).map((key) => flags[key])].filter(Boolean))
    + block('Preferred qualifications', [d.preferred].filter(Boolean))
    + block('Benefits', conditions) + block('Work schedule', schedule) + block('Application requirements and recruitment', application);
}

export function jobEditorPreview(form, data, company) {
  const job = {...listingPayload(data, data.listing_photo), company};
  form.closest('.job-editor-grid').querySelector('[data-job-preview]').innerHTML = `${uploadedJobPhoto(job)}
    <h3>${html(job.title || 'Job title')}</h3><p>${html(company)} · ${badge('Verified employer')}</p>
    <p>${[job.location, job.work_type, job.salary, data.specialty, data.arrangement].filter(Boolean).map(html).join(' · ')} ·
      ${job.openings} ${job.openings === 1 ? 'vacancy' : 'vacancies'}</p>
    <h3>Job description</h3>${jobDescription(job.description)}
    <h3>Qualifications</h3>${jobDescription(job.qualifications)}
    ${job.min_years ? `<p>Minimum experience: ${job.min_years} years</p>` : ''}
    ${job.skills.length ? `<div class="chips">${job.skills.map(badge).join('')}</div>` : ''}
    ${extendedJobDetails(job)}
    ${job.listing_details.questions?.length ? '<h3>Screening questions</h3>' + screeningFields(job) : ''}
    ${[job.contact_name, job.contact_email, job.contact_phone, job.contact_url].some(Boolean)
      ? `<h3>Recruiting contacts</h3><p>${[job.contact_name, job.contact_email, job.contact_phone, job.contact_url].filter(Boolean).map(html).join(' · ')}</p>` : ''}
    <button class="button" disabled>Apply now</button>`;
}

export function listingStatus(job) {
  if (job.status === 'published' && job.publish_at && Date.parse(job.publish_at) > Date.now()) return 'Scheduled';
  if (job.status === 'published' && job.application_deadline && job.application_deadline < manilaDate()) return 'Expired';
  return {published:'Active',paused:'Paused',pending:'Pending review',declined:'Declined',closed:'Closed',archived:'Archived'}[job.status] || job.status;
}

export function jobListingsPage(member, jobs, drafts, applications, params) {
  const verified = member.employer_status === 'verified';
  const search = (params.get('search') || '').slice(0,120);
  const filter = params.get('status') || '';
  const sort = params.get('sort') || 'newest';
  const rows = [
    ...drafts.map((d) => ({...d, title: d.data.title || 'Untitled listing', label: 'Draft', date: d.updated_at, draft: true})),
    ...jobs.map((job) => ({...job, label: listingStatus(job), date: job.created_at})),
  ].filter((row) => (!filter || row.label === filter) && row.title.toLowerCase().includes(search.toLowerCase()));
  rows.sort((a,b) => sort === 'title' ? a.title.localeCompare(b.title)
    : sort === 'deadline' ? (a.application_deadline || '9999').localeCompare(b.application_deadline || '9999') : b.date.localeCompare(a.date));
  return heading('My Job Listings', 'Manage your drafts, vacancies, and applications.', verified ? nav('job-editor','Create a Job Listing') : '')
    + `<form class="card career-toolbar" data-form="view-filters">
      ${field('search','Search listings',search,{type:'search',max:120})}
      ${select('status','Listing status',[['','All statuses'],'Draft','Pending review','Scheduled','Active','Paused','Expired','Closed','Archived','Declined'],filter)}
      ${select('sort','Sort by',[['newest','Newest first'],['deadline','Deadline'],['title','Title']],sort)}${submit('Apply filters')}
    </form>${rows.length ? rows.map((row) => {
      const id = encodeURIComponent(row.id);
      if (row.draft) return `<article class="card"><h2>${html(row.title)}</h2><p>${badge('Draft')} · Saved ${dateLabel(row.date,true)}</p>
        <div class="actions">${verified ? nav('job-editor?id=' + id,'Continue draft') : ''}
        ${action('delete-job-draft','Delete draft',row.id,'outline')}</div></article>`;
      const own = verified && member.verified_organization === row.company;
      const applicants = applications.filter((application) => application.job_id === row.id);
      const when = row.application_deadline ? ' · Deadline ' + dateLabel(row.application_deadline) : '';
      return `<article class="card"><h2>${html(row.title)}</h2><p>${badge(row.label)} · ${row.openings || 1} vacancies${when}
        ${row.published_at ? ' · Publication ' + dateLabel(row.published_at,true) : ''}</p>
        <p>${applicants.length} applications · ${applicants.filter(({skill_match: fit}) => fit?.total && fit.met === fit.total).length} full skill matches ·
          ${applicants.filter(({status}) => status === 'shortlisted').length} shortlisted · ${applicants.filter(({status}) => status === 'hired').length} hired · ${row.signed_in_views ?? 0} unique nurse views</p>
        ${row.review_note ? `<p>${html(row.review_note)}</p>` : ''}
        <div class="actions">${nav('job?id=' + id,'View applicants','outline')}
        ${own && row.status !== 'archived' ? nav('job-editor?edit=' + id,'Edit listing','outline') : ''}
        ${own ? nav('job-editor?duplicate=' + id,'Duplicate listing','outline') : ''}
        ${own && row.status === 'published' && row.label !== 'Expired' ? action('pause-job-listing','Pause recruitment',row.id,'outline') : ''}
        ${own && row.status === 'paused' && (!row.application_deadline || row.application_deadline >= manilaDate())
          ? action('resume-job-listing','Resume recruitment',row.id,'outline') : ''}
        ${own && ['pending','published','paused'].includes(row.status) ? action('close-job-listing','Close recruitment',row.id,'outline') : ''}
        ${own && ['closed','declined'].includes(row.status) ? action('archive-job-listing','Archive listing',row.id,'outline') : ''}
        ${own && !applicants.length && ['pending','declined','closed','archived'].includes(row.status)
          ? action('delete-job-listing','Delete listing',row.id,'danger') : ''}</div>
        ${own && ['published','paused'].includes(row.status) ? `<details class="row"><summary>Extend application deadline</summary>
          <form data-form="extend-job-deadline" data-id="${id}" class="career-toolbar">
            ${field('deadline','New deadline','',{type:'date',required:true,min:manilaDate()})}${submit('Save deadline')}</form></details>` : ''}
        </article>`;
    }).join('') : empty('No job listings match these filters.')}`;
}
