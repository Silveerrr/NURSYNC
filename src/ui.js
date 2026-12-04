export function html(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function nav(page, text, variant = '') {
  return `<a class="button ${variant}" href="#${page}">${text}</a>`;
}

export function external(url, label) {
  return `<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${html(label)}</a>`;
}

export function heading(title, description = '', action = '') {
  return `<div class="page-head"><div><h1 tabindex="-1">${title}</h1>${description ? `<p>${description}</p>` : ''}</div>${action}</div>`;
}

export const empty = (message) => `<p class="empty">${message}</p>`;
export const stateLabel = (value) => String(value ?? '').replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
export const badge = (value) => `<span class="badge">${html(value)}</span>`;
export const submit = (label, disabled = false) => `<button class="button" type="submit" ${disabled ? 'disabled' : ''}>${label}</button>`;
export const action = (name, label, id = '', variant = 'secondary') =>
  `<button class="button ${variant}" type="button" data-action="${name}" data-id="${html(id)}">${label}</button>`;

export function field(name, label, value = '', options = {}) {
  const {type = 'text', max, min, step, required, autocomplete, placeholder} = options;
  const attributes = [
    `name="${name}"`, max ? `maxlength="${max}"` : '', min !== undefined ? `min="${min}"` : '',
    step ? `step="${step}"` : '', required ? 'required' : '', autocomplete ? `autocomplete="${autocomplete}"` : '',
    placeholder ? `placeholder="${html(placeholder)}"` : '',
    options.suggestions ? `list="${html(options.suggestions)}"` : '',
  ].filter(Boolean).join(' ');
  const control = type === 'textarea'
    ? `<textarea ${attributes}>${html(value)}</textarea>`
    : `<input type="${type}" ${attributes} value="${html(value)}"${options.upper !== undefined ? ` max="${options.upper}"` : ''}>`;
  return `<label class="field"><span>${html(label)}</span>${control}</label>`;
}

export function select(name, label, options, selected = '', required = false) {
  return `<label class="field"><span>${html(label)}</span><select name="${name}"${required ? ' required' : ''}>${options.map((option) => {
    const [value, text] = Array.isArray(option) ? option : [option, option];
    return `<option value="${html(value)}"${value === selected ? ' selected' : ''}>${html(text)}</option>`;
  }).join('')}</select></label>`;
}

export function checkbox(name, label, checked, disabled = false) {
  return `<label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}> <span>${label}</span></label>`;
}

export function credentials(autocomplete = 'current-password', label = 'Password') {
  return field('password', label, '', {type: 'password', autocomplete, max: 128, required: true});
}

export function emailField(value = '', label = 'Email address', name = 'email') {
  return field(name, label, value, {type: 'email', autocomplete: 'email', max: 254, required: true});
}

export function gate(title, description, route = '') {
  return heading(title) + `<section class="card empty"><p>${description}</p>${nav('login' + (route ? '?next=' + route : ''), 'Log in')}${nav('signup' + (route ? '?next=' + route : ''), 'Sign up', 'secondary')}</section>`;
}

export function values(form) {
  return Object.fromEntries([...new FormData(form)].map(([key, value]) =>
    [key, typeof value === 'string' && !['password', 'current'].includes(key) ? value.trim() : value]));
}
