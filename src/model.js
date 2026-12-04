export const templates = {
  clinical: 'Clinical',
  classic: 'Classic',
  modern: 'Modern',
  executive: 'Executive',
  nursing: 'Nursing Portfolio',
};

export const cvGroups = [
  {title: 'Contact and identity', fields: [
    {name: 'name', label: 'Full name and credentials', max: 150, required: true},
    {name: 'headline', label: 'Professional headline', max: 150},
    {name: 'phone', label: 'Phone number', type: 'tel', max: 60, contact: true, private: true},
    {name: 'email', label: 'Professional email', type: 'email', max: 254, contact: true, private: true},
    {name: 'location', label: 'City, province, or region', max: 150, contact: true},
    {name: 'institution', label: 'School or current institution', max: 180, contact: true},
  ]},
  {title: 'Skills and languages', fields: [
    {name: 'skills', label: 'Professional skills', type: 'textarea', max: 1500, section: 'sidebar'},
    {name: 'technical_skills', label: 'Technical skills', type: 'textarea', max: 1500, section: 'sidebar'},
    {name: 'languages', label: 'Languages', type: 'textarea', max: 600, section: 'sidebar', placeholder: 'Language and proficiency, one per line'},
  ]},
  {title: 'Profile and education', fields: [
    {name: 'summary', label: 'Professional summary', type: 'textarea', max: 1200, section: 'main'},
    {name: 'education', label: 'Educational background', type: 'textarea', max: 1800, section: 'main', placeholder: 'Institution, program or degree, and dates'},
    {name: 'recognitions', label: 'Academic recognitions', type: 'textarea', max: 1800, section: 'main', placeholder: 'Award or honor, institution, and year'},
  ]},
  {title: 'Clinical competencies and experience', fields: [
    {name: 'general_care', label: 'General patient care', type: 'textarea', max: 1800, section: 'main', placeholder: 'Competencies in assessment, monitoring, and general care'},
    {name: 'critical_care', label: 'Critical patient care', type: 'textarea', max: 1800, section: 'main', placeholder: 'Competencies in emergency or critical care'},
    {name: 'experience', label: 'Clinical and work experience', type: 'textarea', max: 4000, section: 'main', placeholder: 'Unit or role, facility, dates, and responsibilities'},
  ]},
  {title: 'Research, seminars, and leadership', fields: [
    {name: 'research', label: 'Research involvement', type: 'textarea', max: 1800, section: 'main', placeholder: 'Study or presentation title, your role, and date'},
    {name: 'seminars', label: 'Seminars attended', type: 'textarea', max: 1800, section: 'main', placeholder: 'Seminar title, organizer, and date'},
    {name: 'leadership', label: 'Leadership and organizational involvement', type: 'textarea', max: 1800, section: 'main', placeholder: 'Organization or activity, role, and dates'},
  ]},
  {title: 'Qualifications and certifications', fields: [
    {name: 'qualifications', label: 'Nursing qualifications', type: 'textarea', max: 1500, section: 'main'},
    {name: 'certifications', label: 'Certifications and training', type: 'textarea', max: 1800, section: 'main'},
  ]},
];

export const cvFields = cvGroups.flatMap(({fields}) => fields);

export const applicationStatuses = {
  submitted: 'Submitted',
  reviewing: 'Under review',
  shortlisted: 'Shortlisted',
  interview: 'Interview invited',
  hired: 'Hired',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
};

export const nextApplicationStatuses = {
  submitted: ['reviewing', 'shortlisted', 'interview', 'declined'],
  reviewing: ['shortlisted', 'interview', 'declined'],
  shortlisted: ['interview', 'hired', 'declined'],
  interview: ['interview', 'hired', 'declined'],
};

export const ticketCategories = [
  'Account help', 'Website or NFC help', 'Employer or recruitment', 'Referral request', 'Report a problem', 'Privacy', 'Other',
];

export const isToken = (value) => /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value ?? '');

export function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function browserUrl(origin, path, kind, token) {
  const url = new URL(path, origin);
  url.searchParams.set(kind, token);
  return url.href;
}

export function documentForSharing(cv) {
  const fields = cvFields.filter((field) => cv.share_contacts || !field.private);
  const data = Object.fromEntries(fields.map(({name}) => [name, cv.data[name]]).filter(([, value]) => typeof value === 'string'));
  if (cv.data.colors) data.colors = cv.data.colors;
  return {data, template: cv.template};
}

const sharedCareerFields = ['name', 'phone', 'location', 'headline', 'summary', 'education', 'qualifications', 'experience', 'skills', 'certifications'];

function copyCareerFields(fields, emailField, email) {
  const shared = Object.fromEntries(sharedCareerFields.map((field) => [field, fields?.[field]]));
  return Object.fromEntries(Object.entries({...shared, [emailField]: email})
    .filter(([, value]) => typeof value === 'string' && value.trim())
    .map(([field, value]) => [field, value.trim()]));
}

export function cvFromProfile(profile, fallbackEmail = '') {
  const contactEmail = profile?.data?.contact_email;
  const email = (typeof contactEmail === 'string' && contactEmail.trim()) || fallbackEmail;
  return {template: 'clinical', data: copyCareerFields({...profile?.data, name: profile?.name}, 'email', email)};
}

export function profileFieldsFromCV(cv) {
  return copyCareerFields(cv?.data, 'contact_email', cv?.data?.email);
}

export function matchJobs(jobs, profile) {
  const normalize = (value) => value.normalize('NFKC').trim().toLowerCase();
  const skills = new Set(String(profile?.data.skills ?? '').split(/[,;\n]/).map(normalize).filter(Boolean));
  const years = Number(profile?.data.years ?? 0);
  const preferredLocation = normalize(String(profile?.data.preferred_location ?? ''));
  return jobs.map((job) => {
    const required = [...new Set(job.skills.map(normalize))].filter(Boolean);
    const matched = required.filter((skill) => skills.has(skill));
    const meetsYears = years >= job.min_years;
    const total = required.length + Number(job.min_years > 0);
    const met = matched.length + Number(job.min_years > 0 && meetsYears);
    const locationMatch = preferredLocation !== '' && normalize(job.location ?? '').includes(preferredLocation);
    return {job, matched, meetsYears, met, total, locationMatch};
  }).filter(({met}) => met > 0).sort((a, b) => b.met / b.total - a.met / a.total || Number(b.locationMatch) - Number(a.locationMatch) || b.met - a.met);
}

export function matchExternalJobs(jobs, profile) {
  const normalize = (value) => String(value ?? '').normalize('NFKC').toLowerCase().trim();
  const skills = [...new Set(normalize(profile?.data?.skills).split(/[,;\n]/).map((part) => part.trim()).filter(Boolean))];
  const preferred = normalize(profile?.data?.preferred_location);
  return jobs.flatMap((job) => {
    const listing = normalize([job.title, job.summary, job.qualifications, job.description].filter(Boolean).join(' '));
    const matched = skills.filter((skill) => {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp('(?:^|[^\\p{L}\\p{N}])' + escaped + '(?:$|[^\\p{L}\\p{N}])', 'u').test(listing);
    });
    const url = safeUrl(job.link || job.source_url);
    return url && matched.length ? [{job,url,matched,locationMatch:!!preferred && normalize(job.location).includes(preferred)}] : [];
  }).sort((a,b) => b.matched.length - a.matched.length || Number(b.locationMatch) - Number(a.locationMatch));
}

export function manilaDate() {
  return new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
}

export function dateLabel(value, time = false) {
  if (!value) return '';
  const date = new Date(time ? value : value.slice(0, 10) + 'T00:00:00+08:00');
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium', ...(time ? {timeStyle: 'short'} : {}), timeZone: 'Asia/Manila',
  }).format(date);
}
