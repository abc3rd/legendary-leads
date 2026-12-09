# Legends database gate (Prompt 57 E, 2026-12-09)

The Legendary Leads app stays public. The Legends database (the LegenDatabase page, the Dashboard's leads database query, and the `queryLegendaryLeads` function) opens only for a member with an ACTIVE record. Admins are always let in.

Live in Base44 since 2026-12-09.

## How it decides
- `LegendsMember` entity: one record per member email. `source` is `warriorplus` or `founder`.
- `base44/shared/legendsAccess.ts` holds the rules:
  - WarriorPlus: open while `status` is active (or cancelled) and `paid_through` plus 3 days has not passed. Each paid sale or rebill adds 31 days.
  - Refund, chargeback or revoked: locked at once.
  - Founder: open while the founder record is active.
  - No record, or any error: locked (fails closed).
- `checkLegendsAccess` answers the app; `queryLegendaryLeads` checks again on every database read, so hiding the page is not the only lock.
- `warriorplusIpn` receives WarriorPlus notices and keeps the record current.

## Still to do before paying members can get in
1. Dashboard -> Secrets: `WARRIORPLUS_IPN_KEY` (the product's IPN security key) and `WARRIORPLUS_ITEM` (the Glytch subscription's item id). Until then the IPN function answers 503 and changes nothing.
2. WarriorPlus product settings: point the IPN URL at the deployed `warriorplusIpn` function.
3. Confirm the WarriorPlus IPN field names and action values against a real test sale; adjust `applyIpn` if they differ.
4. Founder records: add a `founder` row per founder (by hand for now).
5. Members sign in with the same email they bought with.

Source of truth: GitHub abc3rd/legendary-leads (PR 7). Tests there: `node --test tests/legends-access.test.mjs`.
