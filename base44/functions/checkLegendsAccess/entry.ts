// checkLegendsAccess — tells the app whether the signed-in user may open the Legends database.
// The app itself stays public; only the database is members-only (Prompt 57 E).
// Access rules are kept in step with GitHub abc3rd/legendary-leads base44/shared/legendsAccess.ts.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const GRACE_DAYS = 3;
function normEmail(e) { return String(e || '').trim().toLowerCase(); }
function asRows(res) { return Array.isArray(res) ? res : (res && Array.isArray(res.items) ? res.items : []); }
function decideAccess(record, now = new Date()) {
  if (!record) return { open: false, reason: 'no_membership' };
  const status = String(record.status || '').toLowerCase();
  if (record.source === 'founder') {
    return status === 'active' ? { open: true, reason: 'founder' } : { open: false, reason: 'founder_inactive' };
  }
  if (['refunded', 'chargeback', 'revoked'].includes(status)) return { open: false, reason: status };
  if (status !== 'active' && status !== 'cancelled') return { open: false, reason: status || 'inactive' };
  const until = record.paid_through ? new Date(record.paid_through) : null;
  if (!until || isNaN(until)) return { open: false, reason: 'no_paid_through' };
  const graceEnd = new Date(until.getTime() + GRACE_DAYS * 86400000);
  if (now > graceEnd) return { open: false, reason: 'lapsed' };
  return { open: true, reason: status === 'cancelled' ? 'cancelled_paid_period' : 'active' };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ open: false, reason: 'not_signed_in' }, { status: 401 });
    if (user.role === 'admin') return Response.json({ open: true, reason: 'admin' });
    const email = normEmail(user.email);
    const rows = await base44.asServiceRole.entities.LegendsMember.filter({ email }, '-updated_date', 5);
    const decisions = asRows(rows).map((r) => decideAccess(r));
    const open = decisions.find((d) => d.open);
    return Response.json(open || decisions[0] || { open: false, reason: 'no_membership' });
  } catch (error) {
    // Fail closed: an error never opens the database.
    return Response.json({ open: false, reason: 'error', error: error.message }, { status: 500 });
  }
}
