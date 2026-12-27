// Which leads a signed-in person may use in a backend function.
// Admins: every lead, the same as the Lead access rule. Everyone else: only leads they created.
// Always pass the caller's own client (base44), never base44.asServiceRole, so the
// Lead access rule is applied by the server as well.

type Caller = { email?: string; role?: string } | null | undefined;

const isAdmin = (user: Caller) => user?.role === 'admin';

export async function listCallerLeads(base44: any, user: Caller, limit = 5000): Promise<any[]> {
  if (isAdmin(user)) return await base44.entities.Lead.list('-updated_date', limit);
  if (!user?.email) return [];
  const rows = await base44.entities.Lead.filter({ created_by: user.email }, '-updated_date', limit);
  return (rows || []).filter((l: any) => l.created_by === user.email);
}

export async function getCallerLead(base44: any, user: Caller, leadId: string): Promise<any | null> {
  if (!leadId || typeof leadId !== 'string' || !user?.email) return null;
  const rows = await base44.entities.Lead.filter({ id: leadId });
  const lead = (rows || [])[0];
  if (!lead) return null;
  return isAdmin(user) || lead.created_by === user.email ? lead : null;
}
