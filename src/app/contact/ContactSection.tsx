'use client';

// The form of /contact: the topic, what fits that topic, name, email, message, Send.
// It posts to /api/contact with { name, email, message, subject }; the route
// saves it and the database queues the team alert, and files it in a
// conference's inbox when the message names a conference the sender applied to.

import { useId, useState } from 'react';
import CrispButton from '@/components/CrispButton';
import { GavelIcon } from '@/components/GavelIcon';
import { TOPICS, type Topic } from './topics';

const INK = '#1C1410';
export const TEAM_EMAIL = 'info@gavelling.com';

const CONTACT_CSS = `
.gv-h2{margin:0 0 16px;color:${INK};font-size:clamp(22px,2.2vw,30px);font-weight:800;letter-spacing:-0.03em;line-height:1.15}
.gv-topics{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.gv-topic{min-height:50px;padding:8px 14px;border-radius:14px;border:none;cursor:pointer;font:inherit;font-size:15.5px;font-weight:700;line-height:1.25;color:${INK};background:#FFFFFF;
  box-shadow:inset 0 0 0 1px rgba(28,20,16,0.18),0 1px 1px rgba(28,20,16,0.06);transition:background-color 150ms ease,color 150ms ease,transform 150ms ease}
.gv-topic:hover{background:#FAF8F3}
.gv-topic:active{transform:scale(0.97)}
.gv-topic[aria-pressed="true"]{background:#1B3828;color:#FFFFFF;box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 1px 2px rgba(16,34,24,0.4)}
.gv-topic:focus,.gv-fit:focus{outline:none}
.gv-topic:focus-visible,.gv-fit:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.gv-info{display:grid;grid-template-rows:0fr;transition:grid-template-rows 320ms cubic-bezier(0.22,1,0.36,1)}
.gv-info[data-open="true"]{grid-template-rows:1fr}
.gv-info>div{overflow:hidden;min-height:0}
.gv-info-in{padding:16px 3px 3px;margin:0 -3px;animation:gv-info-in 280ms ease-out}
@keyframes gv-info-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.gv-fits{display:grid;gap:8px;margin-top:12px}
@media (min-width:640px){.gv-fits{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}}
.gv-fit{display:flex;align-items:center;gap:10px;min-height:58px;padding:8px 12px 8px 10px;border-radius:14px;background:#F8F2E2;color:${INK};font-size:14.5px;font-weight:600;line-height:1.3;text-decoration:none;transition:background-color 150ms ease}
@media (min-width:640px){.gv-fit{min-height:80px}}
.gv-fit:hover{background:#F3E9CD}
.gv-label{display:block;color:${INK};font-size:15px;font-weight:700;margin-bottom:7px}
.gv-field{display:block;width:100%;min-height:50px;border-radius:14px;border:1px solid rgba(28,20,16,0.2);background:#FFFFFF;color:${INK};
  font-size:16px;padding:12px 16px;font-family:inherit;transition:border-color 140ms ease,box-shadow 140ms ease}
.gv-field::placeholder{color:#7A6F62;opacity:1}
.gv-field:focus{outline:none;border-color:#B6871F;box-shadow:0 0 0 3px rgba(182,135,31,0.18)}
.gv-again{background:none;border:none;padding:10px 0;cursor:pointer;font:inherit;font-size:16px;font-weight:700;color:${INK};text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:2px}
.gv-again:focus{outline:none}
.gv-again:focus-visible{outline:2px solid #B6871F;outline-offset:2px;border-radius:4px}
@media (prefers-reduced-motion:reduce){.gv-topic,.gv-info,.gv-fit{transition:none}.gv-info-in{animation:none}}
`;

/** What fits the chosen topic. The links open beside the form, so nothing typed is lost. */
function TopicInfo({ topic, questions }: { topic: Topic; questions: Record<string, string> }) {
  return (
    <div className="gv-info-in" key={topic.id}>
      <p style={{ margin: 0, color: INK, fontSize: 16, fontWeight: 500, lineHeight: 1.4 }}>{topic.tell}</p>
      <div className="gv-fits">
        {topic.links.map((l) => {
          const href = 'help' in l ? `/help#${l.help}` : l.href;
          return (
            <a key={href} className="gv-fit" href={href} target="_blank" rel="noopener noreferrer">
              <GavelIcon name={l.icon} size={42} />
              <span className="min-w-0">{'help' in l ? questions[l.help] : l.label}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

export default function ContactSection({ questions }: { questions: Record<string, string> }) {
  const formId = useId();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const canSend = !!(form.name.trim() && form.email.trim() && form.message.trim()) && !sending;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          message: form.message.trim(),
          // No topic picked is a general enquiry, as before.
          subject: topic?.subject ?? 'General enquiry',
        }),
      });
      if (!res.ok) throw new Error(`contact ${res.status}`);
      setSent(true);
      setForm({ name: '', email: '', message: '' });
    } catch {
      setError(`Your message didn't send. Check your connection and try again, or email ${TEAM_EMAIL}.`);
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-center text-center" style={{ padding: '20px 0' }}>
        <style>{CONTACT_CSS}</style>
        <GavelIcon name="envelope" size={150} />
        <p style={{ margin: '10px 0 0', color: INK, fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15 }}>Message sent</p>
        <p style={{ margin: '10px 0 14px', color: INK, fontSize: 17, lineHeight: 1.5 }}>We will reply to your email within 48 hours, usually much sooner.</p>
        <button type="button" className="gv-again" onClick={() => setSent(false)}>Send another message</button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }} aria-label="Message">
      <style>{CONTACT_CSS}</style>
      <h2 className="gv-h2" id={`${formId}-subject`}>What is it about?</h2>
      <div role="group" aria-labelledby={`${formId}-subject`} className="gv-topics">
        {TOPICS.map((t) => (
          <button key={t.id} type="button" className="gv-topic" aria-pressed={topic?.id === t.id} onClick={() => setTopic(t)}>{t.label}</button>
        ))}
      </div>
      <div className="gv-info" data-open={!!topic} aria-live="polite">
        <div>{topic && <TopicInfo topic={topic} questions={questions} />}</div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2" style={{ marginTop: 18 }}>
        <div>
          <label className="gv-label" htmlFor={`${formId}-name`}>Name</label>
          <input id={`${formId}-name`} className="gv-field" autoComplete="name" placeholder="Your name" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <label className="gv-label" htmlFor={`${formId}-email`}>Email</label>
          <input id={`${formId}-email`} className="gv-field" type="email" autoComplete="email" placeholder="you@example.com" value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
      </div>
      <div style={{ marginTop: 16 }}>
        <label className="gv-label" htmlFor={`${formId}-message`}>Message</label>
        <textarea id={`${formId}-message`} className="gv-field" rows={4} style={{ resize: 'none', lineHeight: 1.5 }}
          placeholder="What can we help with?" value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })} />
      </div>
      {error && <p role="alert" style={{ margin: '14px 0 0', color: '#8B2020', fontSize: 15, fontWeight: 600, lineHeight: 1.45 }}>{error}</p>}
      <CrispButton type="submit" size={56} disabled={!canSend} className="w-full sm:w-auto" style={{ marginTop: 18 }}>
        {sending ? 'Sending' : 'Send message'}
      </CrispButton>
    </form>
  );
}
