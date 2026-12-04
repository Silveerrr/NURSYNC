import {action, empty, html, nav} from './ui.js';

export function swipeDeck({title, noun, entries, samples, saved, reviewed, browseLink, savedLink, renderCard,
  caughtUp = `You’re caught up on new ${noun}s.`}) {
  const sample = entries.length === 0;
  const queue = sample ? samples.map((entry, index) => ({...entry, id: 'sample-' + index})) : entries;
  const remaining = queue.filter((entry) => !reviewed.has(entry.id) && !saved.includes(entry.id));
  const next = remaining[0];
  return `<section class="swipe-deck" aria-labelledby="swipe-title">
    <header class="swipe-header">
      <div><h1 id="swipe-title" tabindex="-1">${title}</h1>
        ${next ? `<p class="muted swipe-count">${remaining.length}${sample ? ' sample' : ''} ${noun}${remaining.length === 1 ? '' : 's'} to review</p>` : ''}
      </div>
      ${browseLink}
    </header>
    ${next ? `<div class="swipe-stage" role="group" aria-label="Swipe left to skip or right to save">
      <div class="swipe-card" data-swipe-id="${html(next.id)}">${renderCard(next, sample, queue.indexOf(next))}
        <span class="swipe-feedback swipe-feedback-left" aria-hidden="true">Skip</span>
        <span class="swipe-feedback swipe-feedback-right" aria-hidden="true">Save</span>
      </div>
      <div class="swipe-actions">
        ${action('swipe-skip', '← Skip', next.id, 'outline')}
        ${action('swipe-save', 'Save →', next.id)}
      </div>
    </div>` : `<section class="card">
      ${empty(sample ? `You’ve reviewed the sample ${noun}s.` : caughtUp)}
      <div class="actions">${reviewed.size ? action('swipe-reset', 'Review skipped ' + noun + 's', '', 'outline') : ''}
        ${savedLink}</div>
    </section>`}
  </section>`;
}
