import community from './assets/community-care.jpg';
import pediatric from './assets/pediatric-care.jpg';
import ward from './assets/ward-care.jpg';
import team from './assets/nursing-team.jpg';
import simulation from './assets/nurse-simulation.jpg';
import documentation from './assets/clinical-documentation.jpg';
import infection from './assets/clinical-learning.jpg';
import triage from './assets/triage-training.jpg';

const photos = {community, pediatric, ward, team, simulation, documentation, infection, triage};
const jobSubjects = [
  [/pediatric|children|neonatal/i, 'pediatric'],
  [/community|public health|home care/i, 'community'],
  [/critical care|intensive care|\bicu\b|emergency/i, 'team'],
];
const courseSubjects = [
  [/documentation|charting|handover/i, 'documentation'],
  [/infection|sanitation|precautions/i, 'infection'],
  [/triage|escalation|emergency/i, 'triage'],
];

function listingPhoto(title, subjects, fallback) {
  const subject = subjects.find(([pattern]) => pattern.test(title))?.[1] ?? fallback;
  return `<img class="catalog-card-photo photo-${subject}" src="${photos[subject]}" alt="" loading="lazy" decoding="async">`;
}

export const jobPhoto = (title) => listingPhoto(title, jobSubjects, 'ward');
export const coursePhoto = (title) => listingPhoto(title, courseSubjects, 'simulation');
