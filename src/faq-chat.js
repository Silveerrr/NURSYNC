import {field, submit} from './ui.js';

const conversations = new WeakMap();
const unavailable = 'The FAQ assistant is temporarily unavailable. Try again or use the FAQs below.';

export function faqChat() {
  return `<section class="card faq-chat" aria-labelledby="faq-chat-title">
    <h2 id="faq-chat-title">Ask the NURSYNC assistant</h2>
    <p class="muted">Ask about NURSYNC, nursing careers, education, or general nursing practice.</p>
    <div class="faq-chat-log" data-faq-chat-log role="log" aria-label="FAQ conversation" tabindex="0" hidden></div>
    <form data-faq-chat-form aria-describedby="faq-chat-privacy">
      ${field('question', 'Your question', '', {type: 'textarea', max: 1200, required: true,
        placeholder: 'How do I share my CV?'})}
      <div class="actions">${submit('Ask assistant')}<a href="#contact">Contact support</a></div>
    </form>
    <p class="muted faq-chat-privacy" id="faq-chat-privacy">Questions are sent to Google Gemini. Keep patient information and personal details out of the chat.</p>
    <p class="faq-chat-status" data-faq-chat-status role="status"></p>
  </section>`;
}

function addMessage(log, message) {
  const bubble = document.createElement('div');
  bubble.className = 'faq-chat-message ' + (message.role === 'user' ? 'faq-chat-question' : 'faq-chat-answer');
  const name = document.createElement('strong');
  name.textContent = message.role === 'user' ? 'You' : 'NURSYNC assistant';
  const content = document.createElement('p');
  content.textContent = message.content;
  bubble.append(name, content);
  log.append(bubble);
  log.hidden = false;
  log.scrollTop = log.scrollHeight;
}

export async function askFAQ(form) {
  const input = form.elements.question;
  const question = input.value.trim();
  const button = form.querySelector('button[type="submit"]');
  if (button.disabled) return;
  if (!question) {
    input.value = '';
    input.reportValidity();
    return;
  }

  const section = form.closest('.faq-chat');
  const log = section.querySelector('[data-faq-chat-log]');
  const status = section.querySelector('[data-faq-chat-status]');
  const message = {role: 'user', content: question};
  const messages = [...(conversations.get(form) ?? []), message];
  button.disabled = true;
  input.readOnly = true;
  status.textContent = 'Getting an answer…';
  try {
    const response = await fetch('/api/faq-chat', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({messages}),
      signal: AbortSignal.timeout(22_000),
    });
    const data = await response.json();
    if (!form.isConnected) return;
    if (!response.ok || typeof data.answer !== 'string' || !data.answer.trim()) {
      status.textContent = typeof data.error === 'string' ? data.error : unavailable;
      return;
    }
    const answer = {role: 'assistant', content: data.answer};
    conversations.set(form, [...messages, answer].slice(-6));
    addMessage(log, message);
    addMessage(log, answer);
    input.value = '';
    status.textContent = '';
  } catch {
    status.textContent = unavailable;
  } finally {
    button.disabled = false;
    input.readOnly = false;
  }
}
