import {dateLabel} from './model.js';
import {badge, empty, field, heading, html, nav, select, submit} from './ui.js';

export const hasPlus = (member) => Date.parse(member?.plus_until) > Date.now();
const premiumLabel = 'Try Premium for P249/month';

export function premiumLink(member, className = '') {
  return nav('subscription', hasPlus(member) ? 'Manage Premium' : premiumLabel, `premium-button ${className}`);
}

export function premiumPromotion(member) {
  const active = hasPlus(member);
  return `<section class="card callout premium-promotion" aria-label="NURSYNC Premium">
    <div><h2>NURSYNC Plus</h2><p>${active ? 'Your Premium membership includes every CV template and NFC card linking.'
      : 'Unlock every CV template and link your digital CV to an NFC card with NURSYNC Plus.'}</p></div>
    ${premiumLink(member)}
  </section>`;
}

export function purchaseHistory(requests) {
  return `<section class="card"><h2>Your requests</h2>${requests.length ? requests.map((item) => `<div class="row">
    <p><strong>${item.item === 'plus' ? 'NURSYNC Plus' : 'NFC card'}</strong> · ₱${item.price_pesos} · ${badge(item.status)}</p>
    <p>${dateLabel(item.created_at)}${item.fulfillment === 'pickup' ? ' · DLSHSI pickup' : item.fulfillment === 'delivery' ? ' · Delivery' : ''}</p>
    ${item.note ? `<p class="prose">${html(item.note)}</p>` : ''}</div>`).join('') : empty('No purchase requests yet.')}</section>`;
}

export function cardOrder() {
  return `<section class="card"><h2>Get an NFC card</h2>
    <p>₱149 per card. Request delivery or purchase and pick up at DLSHSI. The team will confirm availability, payment details, and any delivery fee.</p>
    <form data-form="purchase-card">
      ${select('method','How to get your card',[['pickup','Buy at DLSHSI (pickup)'],['delivery','Delivery']],'pickup')}
      ${field('phone','Contact phone','',{type:'tel',required:true,max:60})}
      <div data-delivery-address hidden>${field('address','Delivery address','',{type:'textarea',max:600})}</div>
      ${submit('Request NFC card')}
    </form></section>`;
}

export function membershipPage(member, requests) {
  const active = hasPlus(member);
  return heading('Subscription', 'Manage your NURSYNC membership and NFC card requests.', nav('nfc','My NFC Card','outline'))
    + `<div class="work-grid"><section class="card"><h2>Free</h2><p>Use Clinical or Classic to create and download your CV, and share it through a link or QR code.</p></section>
      <section class="card"><h2>NURSYNC Plus</h2><p><strong>₱249 per month</strong></p><p>Save and export every CV template and activate your NFC card link.</p>
      ${active ? `<p>Active through ${dateLabel(member.plus_until,true)}.</p>` : ''}
      <p>The team will send payment instructions in your request. Your month starts after the team confirms payment.</p>
      <form data-form="purchase-plus">${submit(active ? 'Request another month' : 'Request Plus')}</form></section></div>`
    + cardOrder() + purchaseHistory(requests);
}

export function purchaseAdmin(requests) {
  return heading('Subscription and card requests', 'Confirm payment, record pickup or delivery details, and close completed orders.')
    + (requests.length ? requests.map((item) => {
      const options = item.status === 'pending' ? [['confirmed',item.item === 'plus' ? 'Confirm payment and activate Plus' : 'Confirm card order'],['cancelled','Cancel request']]
        : item.item === 'card' && item.status === 'confirmed' ? [['fulfilled','Mark delivered or collected'],['cancelled','Cancel request']] : [];
      return `<section class="card"><h2>${item.item === 'plus' ? 'NURSYNC Plus' : 'NFC card'} · ₱${item.price_pesos}</h2>
        <p>${badge(item.status)} · ${html(item.fulfillment)} · ${dateLabel(item.created_at,true)}</p>
        <p>Account ID ${html(item.nurse_id)}${item.phone ? ' · ' + html(item.phone) : ''}</p>
        ${item.address ? `<p class="prose">${html(item.address)}</p>` : ''}
        ${options.length ? `<form data-form="resolve-purchase" data-id="${html(item.id)}">
          ${select('decision','Decision',[['message','Send instructions without changing status'],...options])}${field('note','Message to requester',item.note,{type:'textarea',max:500})}${submit('Update request')}</form>`
          : `<p class="prose">${html(item.note)}</p>`}</section>`;
    }).join('') : empty('No purchase requests yet.'));
}
