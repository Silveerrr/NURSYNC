import assert from 'node:assert/strict';
import {test} from 'node:test';
import {GET} from '../api/jooble.js';

test('Jooble combines nursing searches, deduplicates listings and tolerates upstream failures', async (t) => {
  const previous = process.env.JOOBLE_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.JOOBLE_API_KEY;
    else process.env.JOOBLE_API_KEY = previous;
  });
  const request = new Request('https://nursync.example/api/jooble');
  delete process.env.JOOBLE_API_KEY;
  assert.deepEqual(await (await GET(request)).json(), {enabled: false, jobs: []});
  process.env.JOOBLE_API_KEY = 'fixture-key';
  const nurse = {id: 123, title: 'Staff Nurse', company: 'Test clinic', link: 'https://ph.jooble.org/jdp/123?tracking=first'};
  const later = {id: 124, title: 'Remote USRN', company: 'Test clinic', link: 'https://ph.jooble.org/jdp/124'};
  const specialist = {id: 125, title: 'ICU Nurse', company: 'Test hospital', link: 'https://ph.jooble.org/jdp/125'};
  const upstream = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://ph.jooble.org/api/fixture-key');
    const {keywords, page, location, ResultOnPage} = JSON.parse(options.body);
    assert.equal(location, 'Philippines');
    assert.equal(ResultOnPage, 30);
    assert.equal(options.redirect, 'error');
    if (page === 2) return Response.json({jobs: [{...nurse, id: undefined, link: 'https://ph.jooble.org/jdp/123?tracking=second'}, later]});
    if (keywords === 'registered nurse') return Response.json({jobs: [{...nurse, link: 'https://ph.jooble.org/jdp/alias'}]});
    if (keywords.includes('ICU nurse')) return Response.json({jobs: [specialist]});
    return Response.json({jobs: [nurse, {...nurse, link: 'https://example.com/'},
      {...nurse, title: 'Accountant', link: 'https://ph.jooble.org/jdp/126'}]});
  });
  const response = await GET(request);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {enabled: true, jobs: [nurse, later, specialist].map(({title, company, link}) => ({
    title, company, link, location: '', salary: '', summary: '',
  }))});
  assert.equal((await GET(new Request(request.url + '?q=other'))).status, 400);
  const attempted = upstream.mock.calls.map(({arguments: [, options]}) => JSON.parse(options.body));
  assert.deepEqual(attempted.map(({keywords, page}) => [keywords, page]), [
    ['nurse', 1], ['nurse', 2], ['registered nurse', 1], ['company nurse, ICU nurse, clinic nurse', 1],
  ]);
  upstream.mock.mockImplementation(async (_, {body}) => JSON.parse(body).page === 2
    ? Response.json({jobs: [later]}) : new Response(null, {status: 429}));
  const partial = await GET(request);
  assert.equal(partial.status, 200);
  assert.equal((await partial.json()).jobs[0].title, 'Remote USRN');
  assert.match(partial.headers.get('Vercel-CDN-Cache-Control'), /s-maxage=7200/);
  upstream.mock.mockImplementation(async () => new Response(null, {status: 429}));
  const failed = await GET(request);
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), {enabled: true, jobs: [], unavailable: true});
});
