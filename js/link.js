// Personal links. Everything lives after the #, so names and notes never reach a server.
//   #Rahul                                  just a name
//   #Rahul & Priya                          a couple
//   #to=Rahul&from=Nakshatra&note=...       name, sender and a personal note
export const LIMITS = { to: 32, from: 32, note: 180 };

export const clean = (s, max) => Array.from(
  String(s || '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()
).slice(0, max).join('').trim();

export function readLink(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  if (/^(to|from|note)=/.test(raw)) {
    const q = new URLSearchParams(raw);
    return { to: clean(q.get('to'), LIMITS.to), from: clean(q.get('from'), LIMITS.from), note: clean(q.get('note'), LIMITS.note) };
  }
  let name = raw;
  try { name = decodeURIComponent(raw); } catch { /* keep the raw text */ }
  return { to: clean(name, LIMITS.to), from: '', note: '' };
}

export function makeLink(base, { to, from, note }) {
  to = clean(to, LIMITS.to); from = clean(from, LIMITS.from); note = clean(note, LIMITS.note);
  // Also escape the characters WhatsApp tends to cut off at the end of a link.
  const enc = s => encodeURIComponent(s).replace(/[!'()*.]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  if (!from && !note) return `${base}#${enc(to)}`;
  return `${base}#to=${enc(to)}${from ? `&from=${enc(from)}` : ''}${note ? `&note=${enc(note)}` : ''}`;
}

export function baseUrl(publicUrl) {
  const real = /^https?:$/.test(location.protocol) && window.top === window && !/claude/i.test(location.hostname);
  return real ? new URL('./', location.href).href.split(/[?#]/)[0] : publicUrl;
}

export const whatsapp = (link, to) =>
  'https://wa.me/?text=' + encodeURIComponent(`${to ? to + ', t' : 'T'}here is a kite waiting for you at the edge of 2027. Fly it through midnight: ${link}`);

export async function copyText(text, field) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { if (field) { field.focus(); field.select(); } return false; }
}
