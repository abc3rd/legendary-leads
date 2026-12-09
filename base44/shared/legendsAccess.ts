// Legends database access rules (Prompt 57 E). Pure functions, no I/O.
// A member opens the Legends database only with an ACTIVE record:
//   - source "warriorplus": status active (or cancelled) and paid_through still in the future;
//   - source "founder": status active (a founder record; no end date);
//   - refunded / chargeback / expired / failed / missing = locked.
export const GRACE_DAYS = 3;          // payment-day slack before a lapsed monthly locks
export const PERIOD_DAYS = 31;        // one monthly period of access per paid rebill

export function normEmail(e) { return String(e || '').trim().toLowerCase(); }

export function decideAccess(record, now = new Date()) {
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

// WarriorPlus IPN -> change to the member record. Action names follow WarriorPlus's IPN
// WP_ACTION values; confirm the exact set against a live WarriorPlus account before go-live.
export function applyIpn(existing, ipn, now = new Date()) {
  const action = String(ipn.WP_ACTION || '').toLowerCase();
  const base = {
    email: normEmail(ipn.WP_BUYER_EMAIL || existing?.email),
    source: 'warriorplus',
    wp_sale_id: ipn.WP_SALE || existing?.wp_sale_id || null,
    wp_item: ipn.WP_ITEM_NUMBER || existing?.wp_item || null,
    last_event: action,
    last_event_at: now.toISOString(),
  };
  const extend = () => {
    const from = existing?.paid_through && new Date(existing.paid_through) > now ? new Date(existing.paid_through) : now;
    return new Date(from.getTime() + PERIOD_DAYS * 86400000).toISOString();
  };
  switch (action) {
    case 'sale':
    case 'subscr_created':
    case 'subscr_payment':
    case 'subscr_completed':
      return { ...base, status: 'active', paid_through: extend() };
    case 'subscr_cancelled':
      return { ...base, status: 'cancelled', paid_through: existing?.paid_through || now.toISOString() };
    case 'refund':
    case 'subscr_refunded':
      return { ...base, status: 'refunded', paid_through: now.toISOString() };
    case 'chargeback':
      return { ...base, status: 'chargeback', paid_through: now.toISOString() };
    case 'subscr_failed':
    case 'subscr_expired':
    case 'subscr_ended':
      return { ...base, status: 'expired', paid_through: existing?.paid_through || now.toISOString() };
    default:
      return null; // unknown action: change nothing
  }
}

// SDK list/filter results come back as an array or as { items } depending on SDK version.
export function asRows(res) { return Array.isArray(res) ? res : (res && Array.isArray(res.items) ? res.items : []); }
