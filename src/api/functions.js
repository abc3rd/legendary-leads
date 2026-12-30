import { decideAccess, normEmail } from '../../base44/shared/legendsAccess.ts';
import { findLeads } from './leadFinder';

const STAGES = ['new', 'cold_outreach', 'contacted', 'qualified', 'in_negotiation', 'converted'];
const DAY = 24 * 60 * 60 * 1000;

// The app's published scoring weights, worked out directly: pipeline 30, contact
// details 20, sentiment 15, audience 15, activity 12, less a churn penalty.
export function scoreLead(lead, logs, notes) {
  const followers = lead.followerCount || 0;
  const w = {
    pipeline: Math.round((Math.max(0, STAGES.indexOf(lead.status || 'new')) / (STAGES.length - 1)) * 30),
    contact: (lead.email ? 10 : 0) + (lead.phone ? 6 : 0) + (lead.website ? 4 : 0),
    sentiment: { Positive: 15, Neutral: 8, Negative: 2 }[lead.sentiment] ?? 0,
    authority: followers > 100000 ? 15 : followers > 10000 ? 11 : followers > 1000 ? 7 : 3,
    engagement: Math.min(12, logs.filter((l) => l.status === 'sent').length * 2 + notes.filter((n) => n.activity_type !== 'score_update').length * 2),
    risk_penalty: { high: -15, medium: -8 }[lead.churn_risk] || 0,
  };
  const score = Math.max(0, Math.min(100, Object.values(w).reduce((a, b) => a + b, 0)));
  const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : score >= 30 ? 'D' : 'F';
  const strengths = [
    w.contact >= 16 && 'Email and phone on file', w.authority >= 11 && `${followers.toLocaleString()} followers`,
    w.pipeline >= 18 && `Already ${String(lead.status).replace(/_/g, ' ')}`, w.sentiment === 15 && 'Positive replies',
  ].filter(Boolean).slice(0, 3);
  const risks = [
    !lead.email && !lead.phone && 'No email or phone on file', w.risk_penalty < 0 && `${lead.churn_risk} churn risk`,
    w.engagement === 0 && 'Not contacted yet', lead.sentiment === 'Negative' && 'Negative replies',
  ].filter(Boolean).slice(0, 2);
  const summary = `${strengths[0] || 'Few details on file'}${risks[0] ? `; ${risks[0].toLowerCase()}` : ''}.`;
  return { score, grade, summary, strengths, risks, feature_weights: w };
}

export const functions = {
  async deleteMyAccount({ confirm }, { supabase, unwrap, fail }) {
    if (confirm !== 'DELETE') throw fail('Type DELETE to confirm.', 400);
    const done = unwrap(await supabase.rpc('legendary_delete_my_account'));
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    return done;
  },
  async checkLegendsAccess(_, { base44, me }) {
    const user = await me().catch((e) => { if (e.status === 401) return null; throw e; });
    if (!user) return { open: false, reason: 'not_signed_in' };
    if (user.role === 'admin') return { open: true, reason: 'admin' };
    const rows = await base44.entities.LegendsMember.filter({ email: normEmail(user.email) }, '-updated_date', 5);
    const decisions = rows.map((r) => decideAccess(r));
    return decisions.find((d) => d.open) || decisions[0] || { open: false, reason: 'no_membership' };
  },
  async calculateLeadScore({ lead_id, bulk_ids }, { base44, fail }) {
    const { Lead, FollowUpLog, LeadNote } = base44.entities;
    const ids = bulk_ids?.length ? bulk_ids : lead_id ? [lead_id] : [];
    if (!ids.length) throw fail('lead_id or bulk_ids required', 400);
    const results = [];
    for (const id of ids) {
      const lead = await Lead.get(id);
      const r = scoreLead(lead, await FollowUpLog.filter({ lead_id: id }), await LeadNote.filter({ lead_id: id }));
      await Lead.update(id, { lead_score: r.score, lead_grade: r.grade, lead_score_summary: r.summary, lead_score_at: new Date().toISOString() });
      await LeadNote.create({
        lead_id: id, lead_name: lead.name || lead.username, lead_username: lead.username, activity_type: 'score_update',
        body: `Score updated: ${r.score}/100 (${r.grade}). ${r.summary}`,
        activity_meta: JSON.stringify({ score: r.score, grade: r.grade, feature_weights: r.feature_weights }),
      });
      results.push({ id, success: true, ...r });
    }
    return ids.length === 1 ? results[0] : { success: true, results, total: results.length };
  },
  async detectChurnRisk({ lead_id }, { base44 }) {
    const { Lead, FollowUpLog } = base44.entities;
    const lead = await Lead.get(lead_id);
    const [last] = await FollowUpLog.filter({ lead_id }, '-created_date', 1);
    const days = Math.floor((Date.now() - new Date((last || lead).created_date)) / DAY);
    let [churn_risk, churn_reason] = ['none', ''];
    if (lead.status === 'converted') churn_reason = 'Already converted';
    else if (lead.status === 'unresponsive' || days >= 30) [churn_risk, churn_reason] = ['high', `No contact in ${days} days and status is ${lead.status}`];
    else if (days >= 14) [churn_risk, churn_reason] = ['medium', `No contact in ${days} days`];
    else if (lead.sentiment === 'Negative') [churn_risk, churn_reason] = ['medium', 'Negative replies'];
    else if (days >= 7 && lead.status === 'new') [churn_risk, churn_reason] = ['low', 'New lead with no follow-up after 7 days'];
    await Lead.update(lead_id, { churn_risk, churn_reason, churn_risk_at: new Date().toISOString(), days_since_contact: days });
    return { churn_risk, churn_reason, reason: churn_reason, days_since_contact: days };
  },
  async analyzeSentiment({ lead_id }, { base44 }) {
    const { Lead, FollowUpLog } = base44.entities;
    const lead = await Lead.get(lead_id);
    const logs = await FollowUpLog.filter({ lead_id }, '-created_date', 30);
    const r = await base44.integrations.Core.InvokeLLM({
      prompt: `Judge how this lead feels about our outreach, only from the text below. Say Neutral when there is no clear sign.\nBio: ${lead.bio || 'none'}\nStatus: ${lead.status}\nMessages:\n${logs.map((l) => `${l.subject || ''} ${l.body || ''} (${l.status})`).join('\n') || 'none'}`,
      response_json_schema: { type: 'object', properties: { sentiment: { type: 'string', enum: ['Positive', 'Neutral', 'Negative'] }, sentiment_score: { type: 'number' }, sentiment_summary: { type: 'string' } } },
    });
    const update = { sentiment: r.sentiment || 'Neutral', sentiment_score: Math.max(0, Math.min(100, Math.round(r.sentiment_score ?? 50))), sentiment_summary: r.sentiment_summary || '', sentiment_analyzed_at: new Date().toISOString() };
    await Lead.update(lead_id, update);
    return { success: true, ...update };
  },
  async roundRobinAssign({ lead_id, category }, { supabase, unwrap }) {
    return unwrap(await supabase.rpc('legendary_round_robin', { p_lead_id: lead_id, p_category: category || '' }));
  },
  // Files the call, books the follow-up task and adds a note. The mood comes from the outcome picked.
  async processCallOutcome({ callLogId, outcome, callNotes, durationSeconds }, { base44, me }) {
    const { CallLog, Task, Lead, LeadNote } = base44.entities;
    const user = await me();
    const call = await CallLog.get(callLogId);
    const about = { lead_id: call.lead_id, lead_name: call.lead_name, lead_username: call.lead_username };
    const [sentiment, sentimentScore] = { interested: ['Positive', 80], converted: ['Positive', 95], not_interested: ['Negative', 20] }[outcome] || ['Neutral', 50];
    const sentimentSummary = `Call outcome: ${String(outcome).replace(/_/g, ' ')}.`;
    const wait = { interested: 1, callback: 1, voicemail: 2, not_interested: 14, no_answer: 3, converted: null }[outcome];
    let followUpDate = null;
    let followUpTaskId = null;
    if (wait !== null) {
      followUpDate = new Date(Date.now() + (wait ?? 3) * DAY).toISOString().slice(0, 10);
      const task = await Task.create({
        ...about, title: `Follow up: ${call.lead_name || call.lead_username} (${outcome})`, description: `Post-call follow-up. Notes: ${callNotes || 'none'}`,
        task_type: { interested: 'Schedule Meeting', not_interested: 'Send Direct Message', unknown: 'Follow Up' }[outcome] || 'Make Phone Call',
        status: 'Pending', priority: ['interested', 'callback'].includes(outcome) ? 'High' : 'Medium', assigned_to: call.assigned_to || user.email, due_date: followUpDate,
      });
      followUpTaskId = task.id;
    }
    const now = new Date().toISOString();
    await CallLog.update(callLogId, {
      status: 'completed', outcome, call_notes: callNotes, duration_seconds: durationSeconds || 0, sentiment, sentiment_score: sentimentScore,
      sentiment_summary: sentimentSummary, follow_up_scheduled: !!followUpDate, follow_up_date: followUpDate, follow_up_task_id: followUpTaskId, called_at: now,
    });
    if (call.lead_id) await Lead.update(call.lead_id, { sentiment, sentiment_score: sentimentScore, sentiment_summary: sentimentSummary, sentiment_analyzed_at: now });
    await LeadNote.create({ ...about, author_email: user.email, author_name: user.full_name, body: `Call completed. Outcome: ${outcome}.${callNotes ? ` Notes: ${callNotes}` : ''}`, activity_type: 'note' });
    return { success: true, sentiment, sentimentScore, sentimentSummary, followUpDate, followUpTaskId };
  },
  async aiLeadAssistant({ action, criteria }, tools) {
    if (action === 'smart_search') {
      const { leads, understood } = await findLeads(criteria?.query, tools);
      return { leads, filter_used: understood };
    }
    if (action === 'enrich') throw tools.notOn('Looking up lead details');
    throw tools.fail('Made-up lead profiles are turned off.', 400);
  },
  ...Object.fromEntries(Object.entries({
    discoverLeads: 'Finding new leads on the web',
    runNicheWatch: 'Finding new leads on the web',
    refreshLeadProfile: 'Refreshing a profile from the web',
    queryLegendaryLeads: 'The separate lead database',
    syncLeadsToSheet: 'Google Sheets sync',
    analyticsData: 'Google Analytics',
  }).map(([name, label]) => [name, async (_, { notOn }) => { throw notOn(label); }])),
};
