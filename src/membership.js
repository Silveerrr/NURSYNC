import {dateLabel} from './model.js';
import {deliveryPin, googleMapsLink} from './delivery-map.js';
import {badge, empty, field, heading, html, nav, select, submit} from './ui.js';

export const hasPlus = (member) => Date.parse(member?.plus_until) > Date.now();
const premiumLabel = 'Try Premium for P249/month';
const cardDesigns = {
  'clinical-teal': 'Clinical Teal',
  midnight: 'Midnight',
  pearl: 'Pearl',
};

function orderPinLink(item) {
  if (item.delivery_lat == null || item.delivery_lng == null) return '';
  return `<a class="button outline" href="${html(googleMapsLink({lat:item.delivery_lat,lng:item.delivery_lng}))}"
    target="_blank" rel="noopener noreferrer">Open delivery pin in Google Maps</a>`;
}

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
    ${item.card_design ? `<p>Card design: ${html(cardDesigns[item.card_design])}</p>` : ''}
    ${item.cardholder_name ? `<p>Name on card: ${html(item.cardholder_name)}</p>` : ''}
    ${orderPinLink(item)}
    ${item.note ? `<p class="prose">${html(item.note)}</p>` : ''}</div>`).join('') : empty('No purchase requests yet.')}</section>`;
}

export function cardOrder() {
  return `<section class="card"><h2>Get an NFC card</h2>
    <p>₱149 per card. Request delivery or purchase and pick up at DLSHSI. The team will confirm availability, payment details, and any delivery fee.</p>
    <form data-form="purchase-card">
      ${field('printed_name','Name on card (optional)','',{max:40,autocomplete:'name',placeholder:'Name to print on your card'})}
      <fieldset class="nfc-design-field"><legend>Choose your card design</legend>
        <div class="nfc-design-grid">${Object.entries(cardDesigns).map(([value, label], index) => `<label class="nfc-design-choice">
          <input type="radio" name="design" value="${value}" ${index === 0 ? 'checked' : ''} required>
          <span class="nfc-design-art nfc-art-${value}" aria-hidden="true">
            <strong>NurSync</strong><span class="nfc-art-tap">)))</span>
            <span class="nfc-art-caption"><span data-cardholder-preview>Your name</span><small>Digital Nursing CV</small></span>
          </span><span>${label}</span>
        </label>`).join('')}</div>
      </fieldset>
      ${select('method','How to get your card',[['pickup','Buy at DLSHSI (pickup)'],['delivery','Delivery']],'pickup')}
      ${field('phone','Contact phone','',{type:'tel',required:true,max:60})}
      <div data-delivery-address hidden>
        ${field('address','Delivery address','',{type:'textarea',max:600})}
        <h3>Delivery pin</h3>
        <div class="delivery-map" data-delivery-map hidden aria-label="Google Maps delivery location"></div>
        <p class="muted" data-map-status>Open Google Maps, drop a pin, and copy its latitude and longitude into the field below.</p>
        <a class="button outline" href="https://www.google.com/maps/" target="_blank" rel="noopener noreferrer">Open Google Maps</a>
        ${field('pin','Pin coordinates','',{max:48,placeholder:'Latitude, longitude'})}
      </div>
      ${submit('Review NFC card order')}
    </form>
    <dialog class="card nfc-order-review" aria-label="Confirm NFC card order">
      <h2>Check your order</h2><div data-order-summary></div>
      <form method="dialog" class="actions">
        <button class="button outline" value="edit" autofocus>Edit details</button><button class="button" value="confirm">Confirm order</button>
      </form>
    </dialog></section>`;
}

export async function reviewCardOrder(form, data) {
  const dialog = form.parentElement.querySelector('dialog');
  if (dialog.open) return false;
  const delivery = data.method === 'delivery';
  const pin = delivery ? deliveryPin(data.pin) : null;
  if (delivery && !pin) throw new Error('Place a delivery pin or enter valid latitude and longitude coordinates.');
  dialog.querySelector('[data-order-summary]').innerHTML = `<p>Check that your order details are correct.</p>
    <dl class="nfc-order-summary"><dt>Card design</dt><dd>${html(cardDesigns[data.design])}</dd>
      <dt>Name on card</dt><dd>${html(data.printed_name || 'Leave blank')}</dd>
      <dt>Card price</dt><dd>₱149</dd><dt>Contact phone</dt><dd>${html(data.phone)}</dd>
      <dt>Fulfillment</dt><dd>${delivery ? 'Delivery' : 'DLSHSI pickup'}</dd>
      ${delivery ? `<dt>Address</dt><dd class="prose">${html(data.address)}</dd>
        <dt>Delivery pin</dt><dd><a href="${html(googleMapsLink(pin))}" target="_blank" rel="noopener noreferrer">${html(pin.lat + ', ' + pin.lng)}</a></dd>` : ''}
    </dl>`;
  dialog.returnValue = '';
  dialog.showModal();
  await new Promise((resolve) => dialog.addEventListener('close', resolve, {once:true}));
  return dialog.returnValue === 'confirm';
}

export function showCardReceipt(delivery) {
  const receipt = document.createElement('dialog');
  receipt.className = 'card nfc-order-receipt';
  receipt.setAttribute('aria-labelledby', 'nfc-receipt-title');
  receipt.setAttribute('aria-describedby', 'nfc-receipt-detail');
  receipt.innerHTML = `<span class="nfc-receipt-check" aria-hidden="true">✓</span>
    <h2 id="nfc-receipt-title">Order received</h2>
    <p id="nfc-receipt-detail">${delivery ? 'We’ll deliver your card to the pinned address after the team confirms payment and delivery details.'
      : 'The team will confirm payment and arrange pickup at DLSHSI.'}</p>
    <form method="dialog"><button class="button" autofocus>Close</button></form>`;
  receipt.addEventListener('close', () => receipt.remove(), {once:true});
  document.body.append(receipt);
  receipt.showModal();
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
        ${item.card_design ? `<p>Card design: ${html(cardDesigns[item.card_design])}</p>` : ''}
        ${item.cardholder_name ? `<p>Name on card: ${html(item.cardholder_name)}</p>` : ''}
        ${item.address ? `<p class="prose">${html(item.address)}</p>` : ''}
        ${orderPinLink(item)}
        ${options.length ? `<form data-form="resolve-purchase" data-id="${html(item.id)}">
          ${select('decision','Decision',[['message','Send instructions without changing status'],...options])}${field('note','Message to requester',item.note,{type:'textarea',max:500})}${submit('Update request')}</form>`
          : `<p class="prose">${html(item.note)}</p>`}</section>`;
    }).join('') : empty('No purchase requests yet.'));
}
