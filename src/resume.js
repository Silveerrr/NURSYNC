import {cvFields, cvGroups, documentForSharing, templates} from './model.js';
import {action, checkbox, empty, field, heading, html, nav, select, submit} from './ui.js';
import {colorLabels, cvPalette, templateColors, validColor} from './cv-colors.js';

export function readCV(form) {
  const fields = new FormData(form);
  const data = Object.fromEntries(cvFields.map(({name}) => [name, String(fields.get(name) ?? '').trim()])
    .filter(([, value]) => value));
  const colors = {};
  for (const [template, defaults] of Object.entries(templateColors)) {
    const overrides = Object.entries(defaults).flatMap(([key, fallback]) => {
      const value = fields.get(`color-${template}-${key}`);
      return validColor(value) && value.toLowerCase() !== fallback ? [[key, value.toLowerCase()]] : [];
    });
    if (overrides.length) colors[template] = Object.fromEntries(overrides);
  }
  if (Object.keys(colors).length) data.colors = colors;
  return {data, template: fields.get('template')};
}

function profilePhoto(photo) {
  return typeof photo === 'string' && photo.length <= 240000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo) ? photo : null;
}

const contactFields = cvFields.filter((field) => field.contact);

function cvContacts(data) {
  return contactFields.map(({name}) => data[name]).filter(Boolean);
}

function filledSections(data, column) {
  return cvFields.filter(({name, section}) => section && (!column || column === section) && data[name]);
}

function htmlSections(data, column) {
  return filledSections(data, column).map(({name, label}) => `<section><h3>${label}</h3><p>${html(data[name])}</p></section>`).join('');
}

function twoColumnDocument(data, photo, template, style) {
  const contacts = cvContacts(data);
  const sidebar = htmlSections(data, 'sidebar');
  return `<article class="resume resume-${template}" style="${style}">
    ${photo ? `<img class="resume-photo" src="${photo}" alt="Profile photo">` : ''}
    <header class="executive-name"><h2>${html(data.name || 'Your name')}</h2>
      ${data.headline ? `<p>${html(data.headline)}</p>` : ''}</header>
    ${contacts.length || sidebar ? `<div class="executive-sidebar">
      ${contacts.length ? `<section><h3>Contact</h3>${contacts.map((contact) => `<p class="resume-contact">${html(contact)}</p>`).join('')}</section>` : ''}
      ${sidebar}
    </div>` : ''}
    <div class="executive-sections">${htmlSections(data, 'main')}</div>
  </article>`;
}

export function cvDocument({data, template, photo}) {
  const image = profilePhoto(photo);
  const style = Object.entries(cvPalette(template, data.colors)).map(([key, value]) => `--cv-${key}:${value}`).join(';');
  if (template === 'executive' || template === 'nursing') return twoColumnDocument(data, image, template, style);
  const contacts = cvContacts(data).map(html).join(' · ');
  return `<article class="resume resume-${Object.hasOwn(templates, template) ? template : 'clinical'}" style="${style}">
    <div class="resume-heading">${image ? `<img class="resume-photo" src="${image}" alt="Profile photo">` : ''}
      <h2>${html(data.name || 'Your name')}</h2>
      ${data.headline ? `<p class="resume-headline">${html(data.headline)}</p>` : ''}
      ${contacts ? `<p class="resume-contact">${contacts}</p>` : ''}</div>
    <div class="resume-sections">${htmlSections(data)}</div>
  </article>`;
}

function colorControls(template, colors) {
  return `<details class="cv-color-settings">
    <summary>Template colors</summary>
    ${Object.entries(templateColors).map(([name, defaults]) => {
      const palette = cvPalette(name, colors);
      return `<div class="cv-color-grid" data-color-template="${name}"${name === template ? '' : ' hidden'}>
        ${Object.entries(defaults).map(([key, fallback]) => `<label class="cv-color-field">
          <input type="color" name="color-${name}-${key}" value="${palette[key]}" data-default-color="${fallback}">
          <span>${colorLabels[key]}</span>
        </label>`).join('')}
      </div>`;
    }).join('')}
    ${action('reset-cv-colors', 'Reset template colors', '', 'outline')}
  </details>`;
}

export function cvPage(document, authenticated, cloudReady, revision, plus = false) {
  return heading('CV Creator', 'Edit your nursing CV, choose a template, and see your changes as you type.',
    authenticated ? '' : nav('login?next=cv', 'Log in to save', 'secondary'))
    + `<div class="work-grid cv-grid">
      <section class="card"><form data-form="cv" data-revision="${revision ?? ''}">
        <div class="cv-template-tools">
          ${select('template', 'Template', Object.entries(templates).filter(([key]) => plus || ['clinical','classic',document.template].includes(key)), document.template)}
          ${authenticated ? action('profile-to-cv', 'Fill from nurse profile')
            + action('cv-to-profile', 'Copy to My Profile', '', 'outline') : ''}
        </div>
        ${plus ? '' : `<p class="muted">Free includes Clinical and Classic. ${authenticated ? nav('subscription','See Plus','outline') : ''}</p>`}
        <fieldset class="cv-fields"><legend>CV photo</legend>
          <label class="field"><span>Upload a CV photo</span><input name="cv_photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
          <p class="muted">Your upload takes priority over the profile picture when you preview or download this CV.</p>
          ${action('reset-cv-photo','Use profile photo','','outline')}
        </fieldset>
        ${authenticated ? '<p class="muted">Copy shared details between your CV and profile, then save the destination form. Save your CV to update its shared and NFC views.</p>' : ''}
        ${colorControls(document.template, document.data.colors)}
        ${cvGroups.map(({title, fields}) => `<fieldset class="cv-fields"><legend>${title}</legend>
          <div class="cv-field-grid">${fields.map((item) => field(item.name, item.label, document.data[item.name], item)).join('')}</div>
        </fieldset>`).join('')}
        <div class="actions">${authenticated ? submit('Save CV')
          + '<button class="button secondary" type="submit" value="share">Save and share CV</button>' : ''}
          ${action('download-cv', 'Download PDF', '', 'secondary')}
          ${authenticated ? action('reload-cv', 'Reload saved CV', '', 'outline') : ''}
        </div>
        ${authenticated ? '' : `<p class="muted">${cloudReady
          ? 'Log in with a nurse account to save and share your CV. This draft is available during this visit.'
          : 'You can edit, preview, and download a CV here. Saving and sharing require a connected cloud project.'}</p>`}
      </form></section>
      <section class="card preview-panel"><h2 class="section-heading" id="cv-preview-title">Live preview</h2>
        <div id="cv-preview" class="cv-preview-viewport" role="region" aria-labelledby="cv-preview-title" tabindex="0">${cvDocument(document)}</div>
      </section>
    </div>`;
}

export function sharingControls(cv, plus = false) {
  return `<form data-form="sharing">
    ${checkbox('visible', 'Allow anyone with the link to view my CV', cv.visible)}
    ${checkbox('contacts', 'Show the email and phone entered in my CV', cv.share_contacts)}
    ${plus && Object.hasOwn(cv, 'share_card_photo') ? checkbox('card_photo', 'Show my profile picture on the NFC CV', cv.share_card_photo) : ''}
    <p class="muted">Review what is shared below. Keep private details out of text fields that appear in your CV.</p>
    ${submit('Save visibility')}
  </form>`;
}

export function nfcPreview(cv, showPhoto = cv.share_card_photo) {
  const photo = profilePhoto(cv.profilePhoto);
  let status = '';
  if (!photo) {
    status = `<p>No profile picture is saved. Add one in My Profile to include it on your NFC CV.</p>
      ${nav('profile', 'Add a profile picture', 'outline')}`;
  } else if (!Object.hasOwn(cv, 'share_card_photo')) {
    status = '<p>Photo sharing is currently unavailable.</p>';
  } else if (showPhoto !== cv.share_card_photo) {
    status = '<p>Preview only. Select Save visibility to update the photo on your NFC link.</p>';
  } else if (!showPhoto) {
    status = `<p>Your saved profile picture is hidden on the NFC CV.</p>
      ${action('card-photo-setting', 'Change photo visibility', '', 'outline')}`;
  }
  return (status ? `<div class="notice nfc-photo-note">${status}</div>` : '')
    + `<div class="cv-preview-viewport" role="region" aria-labelledby="nfc-preview-title" tabindex="0">
      ${cvDocument({...documentForSharing(cv), photo: showPhoto ? photo : null})}
    </div>`;
}

export function nfcPage(cv, urls, directNfc, plus = false) {
  const cardReady = !!cv.card_id;
  return heading('My NFC Card', 'Share your latest saved CV with a link, QR code, or NFC card.', nav('cv', 'Edit CV', 'secondary'))
    + (cv.data.name ? `<div class="work-grid">
      <section class="card">
        <h2>CV visibility</h2>${sharingControls(cv, plus)}
        <h2 class="spaced">Direct CV link</h2>
        ${cv.visible ? `<label class="field"><span>Shareable URL</span><input readonly id="direct-url" value="${html(urls.direct)}"></label>
          <div class="actions">${action('copy', 'Copy CV link', 'direct-url')}
          <a class="button outline" href="${html(urls.direct)}" target="_blank" rel="noopener noreferrer">Open public CV</a></div>
          <div class="qr" id="cv-qr"></div>` : empty('Enable CV sharing to use the direct link and QR code.')}
      </section>
      <section class="card"><h2>NFC card</h2>
        ${plus ? `
        ${!cardReady && !cv.visible ? empty('Enable CV sharing to activate a card link.') : ''}
        ${!cardReady && cv.visible ? action('activate-card', 'Activate card link') : ''}
        ${cardReady ? `<label class="field"><span>NFC card URL</span><input readonly id="card-url" value="${html(urls.card)}"></label>
          ${!cv.visible ? '<p class="muted">Your card link is paused while your CV is private.</p>' : ''}
          <div class="actions">${action('copy', 'Copy card link', 'card-url')}
            ${cv.visible ? `<a class="button outline" href="${html(urls.card)}" target="_blank" rel="noopener noreferrer">Open NFC CV</a>` : ''}
            ${directNfc && cv.visible ? action('write-card', 'Write NFC card', '', '') + action('verify-card', 'Verify NFC card') : ''}
            ${action('revoke-card', 'Revoke card link', '', 'danger')}</div>
          <p>${directNfc ? 'Turn on NFC, write to a writable NDEF card, then verify it here.'
            : 'To program a card, open NURSYNC in Chrome on an NFC-enabled Android phone or use a native NFC writer app.'}</p>
          <p>Once programmed, tap the card with a compatible phone and open the notification to view the CV.</p>
          <p>If you lose your card, revoke its link. Activate a new one for your replacement card.</p>` : ''}
        ` : `<p>Activate NFC with NURSYNC Plus for ₱249 per month.</p>${nav('subscription','View subscription')}`}
      </section>${plus ? `<section class="card public-preview"><h2 id="nfc-preview-title">NFC CV preview</h2><div id="nfc-cv-preview">${nfcPreview(cv)}</div></section>` : ''}
    </div>` : `<section class="card">${empty('Save a CV to set up sharing and your NFC card.')}${nav('cv', 'Open CV Creator')}</section>`);
}

export async function renderQR(url, container) {
  const {default: qr} = await import('qrcode');
  const imageUrl = await qr.toDataURL(url, {width: 300, margin: 4, errorCorrectionLevel: 'M'});
  container.innerHTML = `<img src="${imageUrl}" width="180" height="180" alt="QR code for the direct CV link">
    <a class="button outline" download="nursync-cv-qr.png" href="${imageUrl}">Download QR code</a>`;
}

function pdfPaper(size, color) {
  return {type: 'rect', x: 0, y: 0, w: size.width, h: size.height, color};
}

function twoColumnPdf(data, portrait, template, palette) {
  const nursing = template === 'nursing';
  const section = (label, body, sidebar = false) => [
    {text: label.toUpperCase(), bold: true, fontSize: sidebar ? 11 : 14, color: palette.headings, headlineLevel: 2},
    {canvas: [
      {type: 'line', x1: 0, y1: 0, x2: sidebar ? 146 : 369, y2: 0, lineWidth: 1.25, lineColor: palette.divider},
      ...(nursing && !sidebar ? [
        {type: 'line', x1: -9, y1: -16, x2: -9, y2: 0, lineWidth: .7, lineColor: palette.timeline},
        {type: 'ellipse', x: -9, y: -11, r1: 2.6, r2: 2.6, color: palette.marker},
      ] : []),
    ], margin: [0, 4, 0, 8]},
    {stack: body, margin: [0, 0, 0, 14]},
  ];
  const contacts = cvContacts(data);
  const sidebar = [
    ...(contacts.length ? section('Contact', contacts.map((text) => ({text, color: palette.contact, margin: [0, 0, 0, 5]})), true) : []),
    ...filledSections(data, 'sidebar').flatMap(({name, label}) => section(label, [{text: data[name]}], true)),
  ];
  const main = filledSections(data, 'main').flatMap(({name, label}) => section(label, [{text: data[name]}]));
  const identity = [
    {text: data.name.toUpperCase(), fontSize: 28, bold: true, headlineLevel: 1, color: palette.name},
    ...(data.headline ? [{text: data.headline.toUpperCase(), fontSize: 13, bold: true, color: palette.headline, margin: [0, 6, 0, 0]}] : []),
  ];
  const headerColumns = [
    {width: nursing ? 126 : 146, stack: portrait ? [{image: portrait, width: nursing ? 110 : 138}] : []},
    {width: '*', stack: identity, alignment: nursing ? 'right' : 'center',
      margin: [0, nursing ? 16 : 57, 0, 0]},
  ];
  const header = nursing
    ? {table: {widths: ['*'], body: [[{columns: headerColumns, columnGap: 18, fillColor: palette.header, margin: [12, 12, 12, 12]}]]},
      layout: 'noBorders', margin: [0, 0, 0, 14]}
    : {columns: headerColumns, columnGap: 26, margin: [0, 0, 0, 19]};
  return {
    info: {title: `${data.name} · CV`},
    pageSize: 'A4',
    pageMargins: [24, 24, 30, 35],
    defaultStyle: {fontSize: 10.5, lineHeight: 1.2, color: palette.body},
    background: (page, size) => ({canvas: [
      pdfPaper(size, palette.paper),
      ...(page === 1 ? [
        nursing ? {type: 'rect', x: 24, y: 24, w: 158, h: 783, color: palette.sidebar}
          : {type: 'rect', x: 0, y: 0, w: size.width, h: 62, linearGradient: [palette['gradient-start'], palette['gradient-end']]},
      ] : []),
    ]}),
    content: [header, {columns: [
      {width: 146, stack: sidebar, margin: nursing ? [10, 0, 6, 0] : [0, 0, 0, 0]},
      {width: '*', stack: main},
    ], columnGap: 26}],
    pageBreakBefore(current, next) {
      return current.headlineLevel === 2 && next.length === 0;
    },
  };
}

async function roundPortrait(photo, borderColor) {
  const image = new Image();
  image.src = photo;
  await image.decode();
  const canvas = Object.assign(window.document.createElement('canvas'), {width: 280, height: 280});
  const context = canvas.getContext('2d');
  context.fillStyle = borderColor;
  context.beginPath();
  context.arc(140, 140, 140, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(140, 140, 131, 0, Math.PI * 2);
  context.clip();
  const size = Math.min(image.naturalWidth, image.naturalHeight);
  context.drawImage(image, (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2,
    size, size, 9, 9, 262, 262);
  return canvas.toDataURL('image/png');
}

export function pdfDefinition({data, template, photo}, portrait) {
  const palette = cvPalette(template, data.colors);
  if (template === 'executive' || template === 'nursing') return twoColumnPdf(data, portrait, template, palette);
  const image = profilePhoto(photo);
  const classic = template === 'classic';
  const modern = template === 'modern';
  const contact = cvContacts(data).join('  ·  ');
  const entries = filledSections(data);
  const sections = entries.flatMap(({name, label}, index) => [
    {text: label, style: 'section', headlineLevel: 2},
    {text: data[name], margin: [0, 0, 0, index === entries.length - 1 ? 0 : 10]},
  ]);
  const identity = {stack: [
    ...(image ? [{image, fit: [76, 76], margin: [0, 0, 0, 10]}] : []),
    {text: data.name, style: 'name', headlineLevel: 1},
    ...(data.headline ? [{text: data.headline, style: 'headline'}] : []),
    ...(contact ? [{text: contact, color: palette.contact, margin: [0, 5, 0, 0]}] : []),
  ], alignment: classic ? 'center' : 'left'};
  const header = modern ? [{
    table: {widths: ['*'], body: [[identity]]},
    layout: {hLineWidth: () => 0, vLineWidth: (index) => index === 0 ? 3 : 0, vLineColor: () => palette.divider, paddingLeft: () => 10},
    margin: [0, 0, 0, 14],
  }] : [identity, {canvas: [
    {type: 'line', x1: 0, y1: 0, x2: 503, y2: 0, lineWidth: classic ? 1 : 1.5, lineColor: palette.divider},
  ], margin: [0, 9, 0, 8]}];
  return {
    info: {title: `${data.name} · CV`},
    pageSize: 'A4',
    pageMargins: [46, 48, 46, 46],
    defaultStyle: {fontSize: 10.5, lineHeight: 1.2, color: palette.body},
    background: (_page, size) => ({canvas: [pdfPaper(size, palette.paper)]}),
    styles: {
      name: {fontSize: 26, bold: true, color: palette.name},
      headline: {fontSize: 12, color: palette.headline, margin: [0, 4, 0, 4]},
      section: {fontSize: 12, bold: true, color: palette.headings, margin: [0, 8, 0, 4]},
    },
    content: [...header, ...sections],
    pageBreakBefore(current, next) {
      return current.headlineLevel === 2 && next.length === 0;
    },
  };
}

export async function downloadCV(document) {
  if (!document.data.name) throw new Error('Enter your name before downloading the CV.');
  const photo = profilePhoto(document.photo);
  const round = ['executive', 'nursing'].includes(document.template);
  const [{default: pdfMake}, {default: fonts}, portrait] = await Promise.all([
    import('pdfmake/build/pdfmake.js'), import('pdfmake/build/vfs_fonts.js'),
    round && photo ? roundPortrait(photo, cvPalette(document.template, document.data.colors)['photo-border']) : null,
  ]);
  pdfMake.addVirtualFileSystem(fonts);
  const filename = document.data.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 80);
  const blob = await new Promise((resolve) => pdfMake.createPdf(pdfDefinition(document, portrait)).getBlob(resolve));
  const url = URL.createObjectURL(blob);
  const link = Object.assign(window.document.createElement('a'), {href: url, download: `${filename || 'NURSYNC'}-CV.pdf`});
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
