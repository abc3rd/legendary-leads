// warriorplusIpn — WarriorPlus sends sale/rebill/cancel/refund notices here; we keep one
// LegendsMember record per buyer email. App secrets (Dashboard -> Secrets):
//   WARRIORPLUS_IPN_KEY  (the security key from the WarriorPlus product's IPN settings)
//   WARRIORPLUS_ITEM     (the Glytch subscription's WarriorPlus item/product id)
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { secrets } from 'base44:runtime';
import { applyIpn, normEmail, asRows } from '../../shared/legendsAccess.ts';

async function readForm(req) {
  const type = req.headers.get('content-type') || '';
  if (type.includes('application/json')) return await req.json().catch(() => ({}));
  const params = new URLSearchParams(await req.text());
  return Object.fromEntries(params.entries());
}

export default async function (req) {
  try {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    const key = secrets.get('WARRIORPLUS_IPN_KEY');
    const item = secrets.get('WARRIORPLUS_ITEM');
    if (!key || !item) return Response.json({ error: 'IPN not configured' }, { status: 503 });
    const ipn = await readForm(req);
    if (ipn.WP_SECURITYKEY !== key) return Response.json({ error: 'bad key' }, { status: 403 });
    if (String(ipn.WP_ITEM_NUMBER || '') !== item) return Response.json({ ignored: 'other product' });
    const email = normEmail(ipn.WP_BUYER_EMAIL);
    if (!email) return Response.json({ error: 'no buyer email' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities.LegendsMember;
    const existing = asRows(await db.filter({ email, source: 'warriorplus' }, '-updated_date', 1))[0] || null;
    const next = applyIpn(existing, ipn);
    if (!next) return Response.json({ ignored: 'unknown action' });
    if (existing) await db.update(existing.id, next); else await db.create(next);
    return Response.json({ ok: true, status: next.status });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
