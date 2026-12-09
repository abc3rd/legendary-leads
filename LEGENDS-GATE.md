# Legends database gate (Prompt 57 E, 2026-12-09)

The Legendary Leads app stays public. The Legends database (the LegenDatabase page, the Dashboard's leads database query, and the `queryLegendaryLeads` function) opens only for a member with an ACTIVE record.

## How it decides
- `LegendsMember` entity: one record per member email. `source` is `warriorplus` or `founder`.
- `base44/functions/checkLegendsAccess/access.js` holds the rules:
  - WarriorPlus: open while `status` is active (or cancelled) and `paid_through` plus 3 days has not passed. Each paid sale or rebill adds 31 days.
  - Refund, chargeback or revoked: locked at once.
  - Founder: open while the founder record is active.
  - No record, or any error: locked (fails closed). Admins are always let in.
- `checkLegendsAccess` (function) answers the app; `queryLegendaryLeads` checks again on every database read, so hiding the page is not the only lock.
- `warriorplusIpn` (function) receives WarriorPlus notices and keeps the record current.

## Before it can go live (needs Brad's hand or a live account)
1. Create the `LegendsMember` entity and deploy the three functions in Base44 (this branch is not merged or published).
2. In Base44 function secrets: `WARRIORPLUS_IPN_KEY` (the product's IPN security key) and `WARRIORPLUS_ITEM` (the Glytch subscription's item id).
3. In the WarriorPlus product settings: point the IPN URL at the deployed `warriorplusIpn` function.
4. Confirm the WarriorPlus IPN field names and action values (`WP_ACTION`, `WP_BUYER_EMAIL`, `WP_SALE`, `WP_ITEM_NUMBER`, `WP_SECURITYKEY`) against a real test sale; adjust `applyIpn` if they differ.
5. Founder records: add a `founder` row per founder (by hand for now, or a sync from `join_founders`).
6. Members must sign in to Legendary Leads with the same email they bought with.

Tests: `node --test tests/legends-access.test.mjs` (test records only, no network).
