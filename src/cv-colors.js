const standard = {
  paper: '#ffffff', body: '#202b2a', name: '#075b55', headline: '#202b2a',
  headings: '#075b55', contact: '#405b54', divider: '#c2e2d8',
};

export const templateColors = {
  clinical: standard,
  classic: {...standard, name: '#273449', headings: '#273449', divider: '#273449'},
  modern: {...standard, name: '#294b80', headings: '#294b80', divider: '#294b80'},
  executive: {...standard, body: '#191b20', name: '#111111', headline: '#191b20',
    headings: '#191b20', contact: '#191b20', divider: '#191b20',
    'gradient-start': '#165d62', 'gradient-end': '#064ba1', 'photo-border': '#0078a8'},
  nursing: {...standard, body: '#303848', name: '#ffffff', headline: '#ffffff',
    headings: '#303848', contact: '#303848', divider: '#303848',
    header: '#303848', sidebar: '#edf0f3', timeline: '#a5b0be', marker: '#303848', 'photo-border': '#ffffff'},
};

export const colorLabels = {
  paper: 'Page background', body: 'Body text', name: 'Name', headline: 'Professional headline',
  headings: 'Section headings', contact: 'Contact details', divider: 'Divider lines',
  'gradient-start': 'Header gradient start', 'gradient-end': 'Header gradient end',
  'photo-border': 'Photo border', header: 'Header background', sidebar: 'Sidebar background',
  timeline: 'Timeline line', marker: 'Timeline dots',
};

export function validColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

export function cvPalette(template, colors) {
  const defaults = Object.hasOwn(templateColors, template) ? templateColors[template] : standard;
  return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [
    key, validColor(colors?.[template]?.[key]) ? colors[template][key].toLowerCase() : value,
  ]));
}
