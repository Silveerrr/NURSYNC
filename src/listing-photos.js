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
const courseSubjects = [
  [/documentation|charting|handover/i, 'documentation'],
  [/infection|sanitation|precautions/i, 'infection'],
  [/triage|escalation|emergency/i, 'triage'],
];

function listingPhoto(title, subjects, fallback) {
  const subject = subjects.find(([pattern]) => pattern.test(title))?.[1] ?? fallback;
  return `<img class="catalog-card-photo photo-${subject}" src="${photos[subject]}" alt="" loading="lazy" decoding="async">`;
}

export const jobPhoto = (title, position = 0) => listingPhoto(title.replace(/[-–—]+/g, ' '), jobSubjects,
  generalNursing[position % generalNursing.length]);
export const coursePhoto = (title) => listingPhoto(title, courseSubjects, 'simulation');
