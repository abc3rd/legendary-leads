// Finds a person's own leads from plain words, with fixed rules and no AI:
// follower counts, area code, contact details, status, grade and keywords.
const STATUS = {
  'cold outreach': 'cold_outreach', 'in negotiation': 'in_negotiation', negotiating: 'in_negotiation',
  contacted: 'contacted', qualified: 'qualified', converted: 'converted', unresponsive: 'unresponsive',
};
const SKIP = new Set(('a an all and any are area as at be between by can code codes contact database do find follower followers following for from get give grade great have has high '
  + 'i in info is it lead leads list look looking me more most my near need number numbers of on only or over people please profile profiles search show some than that the their them there these to '
  + 'top under up us want we what where which who whose with without you account accounts address addresses least below above less new').split(' '));
const amount = (n, unit) => Math.round(parseFloat(n.replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[unit?.toLowerCase()] || 1));

export function readQuestion(text) {
  let q = ` ${String(text || '').toLowerCase()} `;
  const found = { words: [] };
  const take = (re, fn) => { q = q.replace(re, (...m) => { fn(m); return ' '; }); };
  const N = '([\\d][\\d.,]*)\\s*([km])?\\b\\+?';
  take(new RegExp(`between ${N} (?:and|to) ${N}(?: followers?)?`), (m) => { found.minFollowers = amount(m[1], m[2]); found.maxFollowers = amount(m[3], m[4]); });
  take(new RegExp(`(?:under|below|less than|fewer than|<) ?${N}(?: followers?)?`), (m) => { found.maxFollowers = amount(m[1], m[2]); });
  take(/(?:the )?(\d{3}) area codes?|area codes? (?:of )?(\d{3})/, (m) => { found.areaCode = m[1] || m[2]; });
  take(new RegExp(`(?:over|above|more than|at least|>) ?${N}(?: followers?)?|${N} followers?`), (m) => { found.minFollowers = amount(m[1] || m[3], m[1] ? m[2] : m[4]); });
  take(/\be-?mails?\b/g, () => { found.hasEmail = true; });
  take(/\bphones?\b/g, () => { found.hasPhone = true; });
  take(/\bweb ?sites?\b/g, () => { found.hasWebsite = true; });
  take(/\bgrade ([a-df])\b|\b([a-df])[- ]grade\b/, (m) => { found.grade = (m[1] || m[2]).toUpperCase(); });
  for (const [words, status] of Object.entries(STATUS)) take(new RegExp(`\\b${words}\\b`), () => { found.status = status; });
  for (const w of q.match(/[\p{L}\d][\p{L}\d&'-]*/gu) || []) {
    if (w.length < 2 || SKIP.has(w)) continue;
    // "coaches" also finds "coach" and "coaching".
    found.words.push(w.length > 4 ? w.replace(/(?:es|s)$/, '') : w);
  }
  return found;
}

export async function findLeads(text, { supabase, unwrap }, limit = 50) {
  const understood = readQuestion(text);
  const f = understood;
  if (!f.words.length && Object.keys(f).length === 1) return { leads: [], total: 0, understood };
  let q = supabase.from('legendary_lead').select('*', { count: 'exact' });
  if (f.minFollowers) q = q.gte('followerCount', f.minFollowers);
  if (f.maxFollowers) q = q.lte('followerCount', f.maxFollowers);
  if (f.hasEmail) q = q.gt('email', '');
  if (f.hasPhone || f.areaCode) q = q.gt('phone', '');
  if (f.areaCode) q = q.filter('phone', 'imatch', `^[^0-9]*1?[^0-9]*${f.areaCode}`);
  if (f.hasWebsite) q = q.gt('website', '');
  if (f.grade) q = q.eq('lead_grade', f.grade);
  if (f.status) q = q.eq('status', f.status);
  for (const w of f.words.slice(0, 6)) q = q.or(['bio', 'name', 'username', 'category', 'tag'].map((c) => `${c}.ilike."*${w}*"`).join(','));
  const res = await q.order('followerCount', { ascending: false, nullsFirst: false }).order('id').limit(limit);
  return { leads: unwrap(res), total: res.count ?? 0, understood };
}

const short = (s, n) => { const t = String(s).replace(/[\s|*_`]+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}...` : t; };

export async function answerChat(chat, tools) {
  const question = chat.messages[chat.messages.length - 1].content;
  const { leads, total, understood: f } = await findLeads(question, tools);
  const looked = [
    f.words.length && `the words "${f.words.join(', ')}"`, f.minFollowers && `${f.minFollowers.toLocaleString()} or more followers`,
    f.maxFollowers && `up to ${f.maxFollowers.toLocaleString()} followers`, f.areaCode && `area code ${f.areaCode}`,
    f.hasEmail && 'an email', f.hasPhone && 'a phone number', f.hasWebsite && 'a website', f.grade && `grade ${f.grade}`, f.status && `status ${f.status.replace(/_/g, ' ')}`,
  ].filter(Boolean).join(', ');
  if (!looked) return 'Tell me what kind of leads you want, like "fitness coaches over 10k followers with an email".';
  if (!leads.length) return `No leads in your list match ${looked}. Try fewer words or a lower follower count.`;
  const lines = leads.slice(0, 10).map((l) => `- **${short(l.name || l.username || 'No name', 60)}**${l.username ? ` (@${short(l.username, 40)})` : ''}`
    + `${l.followerCount ? `, ${l.followerCount.toLocaleString()} followers` : ''}${l.email ? `, ${l.email}` : ''}${l.phone ? `, ${l.phone}` : ''}`);
  return `**${total.toLocaleString()} lead${total === 1 ? '' : 's'}** in your list match ${looked}.${total > 10 ? ' The ten with the most followers:' : ''}\n\n${lines.join('\n')}`;
}
