export const templates = {
  clinical: 'Clinical',
  classic: 'Classic',
  modern: 'Modern',
  executive: 'Executive',
};

export const cvFields = [
  {name: 'name', label: 'Full name and credentials', max: 150, required: true},
  {name: 'headline', label: 'Professional headline', max: 150},
  {name: 'location', label: 'City or region', max: 150},
  {name: 'email', label: 'Professional email', type: 'email', max: 254},
  {name: 'phone', label: 'Phone number', type: 'tel', max: 60},
  {name: 'summary', label: 'Professional summary', type: 'textarea', max: 1200, section: true},
  {name: 'education', label: 'Education', type: 'textarea', max: 1800, section: true},
  {name: 'qualifications', label: 'Nursing qualifications', type: 'textarea', max: 1500, section: true},
  {name: 'experience', label: 'Clinical and work experience', type: 'textarea', max: 4000, section: true},
  {name: 'skills', label: 'Skills', type: 'textarea', max: 1500, section: true},
  {name: 'certifications', label: 'Certifications and training', type: 'textarea', max: 1800, section: true},
];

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
  const fields = cvFields.filter(({name}) => cv.share_contacts || !['email', 'phone'].includes(name));
  const data = Object.fromEntries(fields.map(({name}) => [name, cv.data[name]]).filter(([, value]) => typeof value === 'string'));
  return {data, template: cv.template};
}

export function cvFromProfile(profile, email = '') {
  const {phone, location, headline, summary, education, qualifications, experience, skills, certifications} = profile?.data ?? {};
  return {
    template: 'clinical',
    data: {name: profile?.name ?? '', email, phone, location, headline, summary, education, qualifications, experience, skills, certifications},
  };
}

export function matchJobs(jobs, profile) {
  const normalize = (value) => value.normalize('NFKC').trim().toLowerCase();
  const skills = new Set(String(profile?.data.skills ?? '').split(/[,;\n]/).map(normalize).filter(Boolean));
  const years = Number(profile?.data.years ?? 0);
  return jobs.map((job) => {
    const required = [...new Set(job.skills.map(normalize))].filter(Boolean);
    const matched = required.filter((skill) => skills.has(skill));
    const meetsYears = years >= job.min_years;
    const total = required.length + Number(job.min_years > 0);
    const met = matched.length + Number(job.min_years > 0 && meetsYears);
    return {job, matched, meetsYears, met, total};
  }).filter(({met}) => met > 0).sort((a, b) => b.met / b.total - a.met / a.total || b.met - a.met);
}

export function dateLabel(value, time = false) {
  if (!value) return '';
  const date = new Date(time ? value : value.slice(0, 10) + 'T00:00:00+08:00');
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium', ...(time ? {timeStyle: 'short'} : {}), timeZone: 'Asia/Manila',
  }).format(date);
}
