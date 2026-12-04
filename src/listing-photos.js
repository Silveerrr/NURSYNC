import community from './assets/community-care.jpg';
import pediatric from './assets/pediatric-care.jpg';
import ward from './assets/ward-care.jpg';
import team from './assets/nursing-team.jpg';
import simulation from './assets/nurse-simulation.jpg';
import documentation from './assets/clinical-documentation.jpg';
import infection from './assets/clinical-learning.jpg';
import triage from './assets/triage-training.jpg';
import portrait from './assets/nurse-portrait.jpg';
import workplaceScreening from './assets/workplace-screening.jpg';
import workplaceVitals from './assets/workplace-vitals.jpg';
import assessment from './assets/health-assessment.jpg';
import telehealth from './assets/telehealth.jpg';
import pasayHospital from './assets/hospital-pasay-city-general.webp';
import bicolHospital from './assets/hospital-bicol-medical-center.webp';
import medicalCity from './assets/hospital-the-medical-city-ortigas.webp';
import cardinalSantos from './assets/hospital-cardinal-santos.jpg';

const photos = {community, pediatric, ward, team, simulation, documentation, infection, triage,
  portrait, workplaceScreening, workplaceVitals, assessment, telehealth};
const jobSubjects = [
  [/telehealth|telemedicine|teletriage|\b(?:remote|virtual)\b|work from home|\bwfh\b/i, 'telehealth'],
  [/occupational|industrial health|workplace health|employee health|site nurse/i, 'workplaceVitals'],
  [/company nurse|corporate (?:nurse|health)|office nurse/i, 'workplaceScreening'],
  [/interview|risk assessment|utilization review|case management|case manager|clinical review|medical coder/i, 'assessment'],
  [/p[ae]ediatric|children|neonatal|\bnicu\b|newborn/i, 'pediatric'],
  [/community|public health|home (?:health|care)|hospice|elderly|geriatrics|school nurse/i, 'community'],
  [/critical care|intensive care|\bicu\b|emergency|\ber nurse\b|trauma/i, 'team'],
  [/\bward\b|medical.surgical|med.surg|bedside|operating room|perioperative/i, 'ward'],
  [/\bclinic\b|outpatient|ambulatory|dialysis|vaccination/i, 'workplaceScreening'],
  [/educator|instructor|clinical training/i, 'simulation'],
  [/infection control|infection prevention/i, 'infection'],
  [/\busrn\b|u\.?s\.? registered nurse/i, 'portrait'],
];
const generalNursing = ['portrait', 'ward', 'team'];
const hospitalPhotos = {
  'pasay city general hospital': {
    name: 'Pasay City General Hospital', photo: pasayHospital, author: 'Gdfrdymldo1999',
    source: 'https://commons.wikimedia.org/wiki/File:Pasay_City_General_Hospital_05.jpg', license: 'by-sa/4.0',
  },
  'bicol medical center': {
    name: 'Bicol Medical Center', photo: bicolHospital, author: 'Sharlon J. Bolivar',
    source: 'https://commons.wikimedia.org/wiki/File:Bicol_medical_center_1.JPG', license: 'by-sa/3.0',
  },
  'the medical city ortigas': {
    name: 'The Medical City, Ortigas', photo: medicalCity, author: 'A.C.T. Alejandre',
    source: 'https://commons.wikimedia.org/wiki/File:The_Medical_City_Ortigas.jpg', license: 'by-sa/4.0',
  },
  'cardinal santos medical center': {
    name: 'Cardinal Santos Medical Center', photo: cardinalSantos, author: 'Jun Acullador',
    source: 'https://www.flickr.com/photos/acullador/2339894834/', license: 'by-nd/2.0',
  },
};
const courseSubjects = [
  [/documentation|charting|handover/i, 'documentation'],
  [/infection|sanitation|precautions/i, 'infection'],
  [/triage|escalation|emergency/i, 'triage'],
];

function listingPhoto(title, subjects, fallback) {
  const subject = subjects.find(([pattern]) => pattern.test(title))?.[1] ?? fallback;
  return `<img class="catalog-card-photo photo-${subject}" src="${photos[subject]}" alt="" loading="lazy" decoding="async">`;
}

export function uploadedJobPhoto(job) {
  const photo = job.listing_photo;
  return typeof photo === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo)
    ? `<img class="catalog-card-photo vacancy-photo" src="${photo}" alt="" loading="lazy" decoding="async">` : '';
}

export function jobPhoto(job, position = 0) {
  const upload = uploadedJobPhoto(job);
  if (upload) return upload;
  const {title, company = '', location = ''} = job;
  let employer = company.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/ (incorporated|inc)$/, '');
  if (employer === 'the medical city' && /\b(?:pasig|ortigas)\b/i.test(location) && !/\bclinic\b/i.test(title)) {
    employer = 'the medical city ortigas';
  }
  const hospital = Object.hasOwn(hospitalPhotos, employer) && hospitalPhotos[employer];
  if (!hospital) {
    return listingPhoto(title.replace(/[-–—]+/g, ' '), jobSubjects, generalNursing[position % generalNursing.length]);
  }
  const {name, photo, author, source, license} = hospital;
  const noDerivatives = license.startsWith('by-nd');
  const licenseLabel = license.toUpperCase().replace('/', ' ');
  return `<figure class="job-site-photo">
    <img class="catalog-card-photo${noDerivatives ? ' photo-uncropped' : ''}" src="${photo}" alt="${name}" loading="lazy" decoding="async">
    <figcaption><a href="${source}" target="_blank" rel="noopener noreferrer">Photo by ${author}</a> ·
      <a href="https://creativecommons.org/licenses/${license}/" target="_blank" rel="noopener noreferrer">CC ${licenseLabel}</a>${noDerivatives ? '' : ' · Resized'}</figcaption>
    </figure>`;
}

export const coursePhoto = (title) => listingPhoto(title, courseSubjects, 'simulation');
