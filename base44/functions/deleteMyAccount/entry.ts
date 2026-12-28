import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Deletes the signed-in person's own records, then their login.
// The person comes only from their sign-in, never from the request body, and
// every record is checked again before it goes, whatever the person's role is.
const PAGE = 200;
const OWNED = [
  'CallLog', 'ClientPortalAsset', 'EmailCampaign', 'FollowUpLog', 'FollowUpSequence', 'FollowUpTemplate',
  'LeadAssignment', 'LeadNote', 'Message', 'NicheWatch', 'Task', 'WebhookConfig', 'WorkflowRule',
];
// Records the app itself writes about a lead are found through the lead.
const ABOUT_A_LEAD = ['CallLog', 'ClientPortalAsset', 'FollowUpLog', 'LeadNote', 'Task'];

async function find(entity, query, isTheirs) {
  const out = [];
  for (let skip = 0; ; skip += PAGE) {
    const page = (await entity.filter(query, '-created_date', PAGE, skip)) || [];
    out.push(...page.filter(isTheirs));
    if (page.length < PAGE) return out;
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    if (body?.confirm !== 'DELETE') {
      return Response.json({ error: 'Type DELETE to confirm.' }, { status: 400 });
    }

    const all = base44.asServiceRole.entities;
    const done = new Set();
    const remove = async (name, rows) => {
      const ids = [...new Set(rows.map((r) => r.id))].filter((id) => !done.has(`${name}:${id}`));
      for (let i = 0; i < ids.length; i += 8) {
        await Promise.all(ids.slice(i, i + 8).map((id) => all[name].delete(id)));
      }
      ids.forEach((id) => done.add(`${name}:${id}`));
    };
    const mine = (r) => r.created_by_id === user.id;

    const leads = await find(all.Lead, { created_by_id: user.id }, mine);
    const leadIds = leads.map((l) => l.id);
    for (let i = 0; i < leadIds.length; i += 100) {
      const some = new Set(leadIds.slice(i, i + 100));
      for (const name of ABOUT_A_LEAD) {
        await remove(name, await find(all[name], { lead_id: { $in: [...some] } }, (r) => some.has(r.lead_id)));
      }
    }
    for (const name of OWNED) {
      await remove(name, await find(all[name], { created_by_id: user.id }, mine));
    }
    // Leads go after the records found through them, and the login goes last,
    // so a try that stops halfway can be repeated.
    await remove('Lead', leads);
    try {
      await base44.entities.User.delete(user.id);
    } catch {
      await all.User.delete(user.id);
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error('deleteMyAccount failed:', error?.message);
    return Response.json({ ok: false, error: 'Your account was not fully deleted.' }, { status: 500 });
  }
});
