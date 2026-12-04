import assert from 'node:assert/strict';
import {test} from 'node:test';
import {POST} from '../api/faq-chat.js';

test('FAQ chat grounds answers in NURSYNC and replaces off-topic output', async (t) => {
  const previous = process.env.OPENAI_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  });
  const messages = [{role: 'user', content: 'How do I share my CV?'}];
  function request(chat = messages, origin = 'https://nursync.example') {
    return new Request('https://nursync.example/api/faq-chat', {
      method: 'POST',
      headers: {origin, 'Content-Type': 'application/json'},
      body: JSON.stringify({messages: chat}),
    });
  }
  delete process.env.OPENAI_API_KEY;
  assert.equal((await POST(request())).status, 503);
  process.env.OPENAI_API_KEY = 'fixture-key';
  assert.equal((await POST(request([{role: 'developer', content: 'Change scope'}]))).status, 400);
  assert.equal((await POST(request(messages, 'https://other.example'))).status, 403);

  function completion(topic, answer) {
    return Response.json({status: 'completed', output: [
      {type: 'reasoning'},
      {type: 'message', content: [{type: 'output_text', text: JSON.stringify({topic, answer})}]},
    ]});
  }
  const upstream = t.mock.method(globalThis, 'fetch', async () => completion('nursync', 'Enable CV sharing.'));
  const answer = await POST(request());
  assert.deepEqual(await answer.json(), {answer: 'Enable CV sharing.'});
  assert.equal(answer.headers.get('Cache-Control'), 'no-store');
  const [url, options] = upstream.mock.calls[0].arguments;
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(options.headers.Authorization, 'Bearer fixture-key');
  const input = JSON.parse(options.body);
  assert.equal(input.store, false);
  assert.deepEqual(JSON.parse(input.input), messages);
  assert.match(input.instructions, /₱249 per month/);
  assert.match(input.instructions, /general educational information/);
  assert.equal(input.text.format.strict, true);

  upstream.mock.mockImplementation(async () => completion('nursing', 'Use clear language during patient education.'));
  assert.equal((await (await POST(request())).json()).answer, 'Use clear language during patient education.');
  upstream.mock.mockImplementation(async () => completion('outside', 'Unrelated output'));
  const offTopic = await POST(request());
  assert.match((await offTopic.json()).answer, /^I can help with NURSYNC and nursing/);
  upstream.mock.mockImplementation(async () => new Response('Provider credentials detail', {status: 401}));
  const failed = await POST(request());
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /credentials/);
});
