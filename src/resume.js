import {cvFields, documentForSharing, templates} from './model.js';
import {action, checkbox, empty, field, heading, html, nav, select, submit} from './ui.js';

export function readCV(form) {
  const fields = new FormData(form);
  const data = Object.fromEntries(cvFields.map(({name}) => [name, String(fields.get(name) ?? '').trim()]));
  return {data, template: fields.get('template')};
}

function profilePhoto(photo) {
  return typeof photo === 'string' && photo.length <= 240000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo) ? photo : null;
}

export function cvDocument({data, template, photo}) {
  const image = profilePhoto(photo);
  const contacts = [data.location, data.email, data.phone].filter(Boolean).map(html).join(' · ');
  const sections = cvFields.filter(({name, section}) => section && data[name])
    .map(({name, label}) => `<section><h3>${label}</h3><p>${html(data[name])}</p></section>`).join('');
  return `<article class="resume resume-${Object.hasOwn(templates, template) ? template : 'clinical'}">
    <div class="resume-heading">${image ? `<img class="resume-photo" src="${image}" alt="Profile photo">` : ''}
      <h2>${html(data.name || 'Your name')}</h2>
      ${data.headline ? `<p class="resume-headline">${html(data.headline)}</p>` : ''}
      ${contacts ? `<p class="resume-contact">${contacts}</p>` : ''}</div>
    <div class="resume-sections">${sections}</div>
  </article>`;
}

export function cvPage(document, authenticated, cloudReady, revision) {
  return heading('CV Creator', 'Edit your nursing CV, choose a template, and see your changes as you type.',
    authenticated ? nav('nfc', 'Share your CV', 'secondary') : nav('login?next=cv', 'Log in to save', 'secondary'))
    + `<div class="work-grid cv-grid">
      <section class="card"><form data-form="cv" data-revision="${revision ?? ''}">
        ${select('template', 'Template', Object.entries(templates), document.template)}
        ${authenticated ? action('profile-to-cv', 'Fill from nurse profile') : ''}
        ${cvFields.map((item) => field(item.name, item.label, document.data[item.name], item)).join('')}
        <div class="actions">${authenticated ? submit('Save CV') : ''}
          ${action('download-cv', 'Download PDF', '', 'secondary')}
          ${authenticated ? action('reload-cv', 'Reload saved CV', '', 'outline') : ''}
        </div>
        ${authenticated ? '' : `<p class="muted">${cloudReady
          ? 'Log in with a nurse account to save and share your CV. This draft is available during this visit.'
          : 'You can edit, preview, and download a CV here. Saving and sharing require a connected cloud project.'}</p>`}
      </form></section>
      <section class="card preview-panel"><h2 class="section-heading">Live preview</h2><div id="cv-preview">${cvDocument(document)}</div></section>
    </div>`;
}

export function sharingControls(cv) {
  return `<form data-form="sharing">
    ${checkbox('visible', 'Allow anyone with the link to view my CV', cv.visible)}
    ${checkbox('contacts', 'Show the email and phone entered in my CV', cv.share_contacts)}
    <p class="muted">Review what is shared below. Keep private details out of text fields that appear in your CV.</p>
    ${submit('Save visibility')}
  </form>`;
}

export function nfcPage(cv, urls, directNfc) {
  const cardReady = !!cv.card_id;
  return heading('My NFC Card', 'Share your latest saved CV with a link, QR code, or NFC card.', nav('cv', 'Edit CV', 'secondary'))
    + (cv.data.name ? `<div class="work-grid">
      <section class="card">
        <h2>CV visibility</h2>${sharingControls(cv)}
        <h2 class="spaced">Direct CV link</h2>
        ${cv.visible ? `<label class="field"><span>Shareable URL</span><input readonly id="direct-url" value="${html(urls.direct)}"></label>
          <div class="actions">${action('copy', 'Copy CV link', 'direct-url')}
          <a class="button outline" href="${html(urls.direct)}" target="_blank" rel="noopener noreferrer">Open public CV</a></div>
          <div class="qr" id="cv-qr"></div>` : empty('Enable CV sharing to use the direct link and QR code.')}
      </section>
      <section class="card"><h2>NFC card</h2>
        ${!cardReady && !cv.visible ? empty('Enable CV sharing to activate a card link.') : ''}
        ${!cardReady && cv.visible ? action('activate-card', 'Activate card link') : ''}
        ${cardReady ? `<label class="field"><span>NFC card URL</span><input readonly id="card-url" value="${html(urls.card)}"></label>
          ${!cv.visible ? '<p class="muted">Your card link is paused while your CV is private.</p>' : ''}
          <div class="actions">${action('copy', 'Copy card link', 'card-url')}
            ${directNfc && cv.visible ? action('write-card', 'Write NFC card', '', '') + action('verify-card', 'Verify NFC card') : ''}
            ${action('revoke-card', 'Revoke card link', '', 'danger')}</div>
          <p>${directNfc ? 'Turn on NFC, write to a writable NDEF card, then verify it here.'
            : 'To program a card, open NURSYNC in Chrome on an NFC-enabled Android phone or use a native NFC writer app.'}</p>
          <p>Once programmed, tap the card with a compatible phone and open the notification to view the CV.</p>
          <p>If you lose your card, revoke its link. Activate a new one for your replacement card.</p>` : ''}
      </section><section class="card public-preview"><h2>Shared CV preview</h2>${cvDocument(documentForSharing(cv))}</section>
    </div>` : `<section class="card">${empty('Save a CV to set up sharing and your NFC card.')}${nav('cv', 'Open CV Creator')}</section>`);
}

export async function renderQR(url, container) {
  const {default: qr} = await import('qrcode');
  const imageUrl = await qr.toDataURL(url, {width: 300, margin: 4, errorCorrectionLevel: 'M'});
  container.innerHTML = `<img src="${imageUrl}" width="180" height="180" alt="QR code for the direct CV link">
    <a class="button outline" download="nursync-cv-qr.png" href="${imageUrl}">Download QR code</a>`;
}

export function pdfDefinition({data, template, photo}) {
  const image = profilePhoto(photo);
  const classic = template === 'classic';
  const modern = template === 'modern';
  const accent = classic ? '#273449' : modern ? '#294B80' : '#075B55';
  const contact = [data.location, data.email, data.phone].filter(Boolean).join('  ·  ');
  const sections = cvFields.filter(({name, section}) => section && data[name]).flatMap(({name, label}) => [
    {text: label, style: 'section', headlineLevel: 2},
    {text: data[name], margin: [0, 0, 0, 10]},
  ]);
  return {
    info: {title: `${data.name} · CV`},
    pageSize: 'A4',
    pageMargins: [46, 48, 46, 46],
    defaultStyle: {fontSize: 10.5, lineHeight: 1.2, color: '#202B2A'},
    styles: {
      name: {fontSize: 26, bold: true, color: accent},
      headline: {fontSize: 12, color: accent, margin: [0, 4, 0, 4]},
      section: {fontSize: 12, bold: true, color: accent, margin: [0, 8, 0, 4]},
    },
    content: [{
      stack: [
        ...(image ? [{image, fit: [76, 76], margin: [0, 0, 0, 10]}] : []),
        {text: data.name, style: 'name', headlineLevel: 1},
        ...(data.headline ? [{text: data.headline, style: 'headline'}] : []),
        ...(contact ? [{text: contact, margin: [0, 5, 0, 0]}] : []),
      ],
      margin: [0, 0, 0, modern ? 18 : 12],
      alignment: classic ? 'center' : 'left',
    }, ...sections],
    pageBreakBefore(current, next) {
      return current.headlineLevel === 2 && next.length === 0;
    },
  };
}

export async function downloadCV(document) {
  if (!document.data.name) throw new Error('Enter your name before downloading the CV.');
  const [{default: pdfMake}, {default: fonts}] = await Promise.all([
    import('pdfmake/build/pdfmake.js'), import('pdfmake/build/vfs_fonts.js'),
  ]);
  pdfMake.addVirtualFileSystem(fonts);
  const filename = document.data.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 80);
  const blob = await new Promise((resolve) => pdfMake.createPdf(pdfDefinition(document)).getBlob(resolve));
  const url = URL.createObjectURL(blob);
  const link = Object.assign(window.document.createElement('a'), {href: url, download: `${filename || 'NURSYNC'}-CV.pdf`});
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
