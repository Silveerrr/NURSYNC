import assert from 'node:assert/strict';
import {test} from 'node:test';
import {GET} from '../api/jooble.js';

test('Jooble returns only safe nursing listings and handles missing or failed credentials', async (t) => {
  const previous = process.env.JOOBLE_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.JOOBLE_API_KEY;
    else process.env.JOOBLE_API_KEY = previous;
  });
  const request = new Request('https://nursync.example/api/jooble');
  delete process.env.JOOBLE_API_KEY;
  assert.deepEqual(await (await GET(request)).json(), {enabled: false, jobs: []});
  process.env.JOOBLE_API_KEY = 'fixture-key';
  const nurse = {title: 'Staff Nurse', company: 'Test clinic', link: 'https://ph.jooble.org/jdp/123'};
  const upstream = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://ph.jooble.org/api/fixture-key');
    assert.equal(JSON.parse(options.body).location, 'Philippines');
    return Response.json({jobs: [nurse, nurse, {...nurse, link: 'https://example.com/'}, {...nurse, title: 'Accountant'}]});
  });
  const response = await GET(request);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {enabled: true, jobs: [{...nurse, location: '', salary: ''}]});
  assert.equal((await GET(new Request(request.url + '?q=other'))).status, 400);
  assert.equal(upstream.mock.callCount(), 1);
  upstream.mock.mockImplementation(async () => new Response(null, {status: 429}));
  const failed = await GET(request);
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), {enabled: true, jobs: [], unavailable: true});
});
