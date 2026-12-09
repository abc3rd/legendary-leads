// checkLegendsAccess — tells the app whether the signed-in user may open the Legends database.
// The app itself stays public; only the database is members-only (Prompt 57 E).
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { decideAccess, normEmail, asRows } from '../../shared/legendsAccess.ts';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ open: false, reason: 'not_signed_in' }, { status: 401 });
    if (user.role === 'admin') return Response.json({ open: true, reason: 'admin' });
    const email = normEmail(user.email);
    const rows = await base44.asServiceRole.entities.LegendsMember.filter({ email }, '-updated_date', 5);
    // Any one open record (e.g. founder + lapsed WarriorPlus) is enough.
    const decisions = asRows(rows).map((r) => decideAccess(r));
    const open = decisions.find((d) => d.open);
    return Response.json(open || decisions[0] || { open: false, reason: 'no_membership' });
  } catch (error) {
    // Fail closed: an error never opens the database.
    return Response.json({ open: false, reason: 'error', error: error.message }, { status: 500 });
  }
}
