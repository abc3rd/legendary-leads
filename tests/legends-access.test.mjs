// Prompt 57 E — Legends database gate, proven with test records (no live WarriorPlus account).
// Run: node --test tests/legends-access.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideAccess, applyIpn, normEmail } from '../base44/functions/checkLegendsAccess/access.js';

const NOW = new Date('2026-12-09T22:00:00Z');
const day = n => new Date(NOW.getTime() + n * 86400000).toISOString();

test('active WarriorPlus member inside the paid period: open', () => {
  assert.deepEqual(decideAccess({ source: 'warriorplus', status: 'active', paid_through: day(20) }, NOW), { open: true, reason: 'active' });
});
test('founder record: open; inactive founder: locked', () => {
  assert.equal(decideAccess({ source: 'founder', status: 'active' }, NOW).open, true);
  assert.equal(decideAccess({ source: 'founder', status: 'revoked' }, NOW).open, false);
});
test('no record (public app user who never bought): locked', () => {
  assert.deepEqual(decideAccess(null, NOW), { open: false, reason: 'no_membership' });
});
test('lapsed monthly: open through the 3-day grace, locked after', () => {
  assert.equal(decideAccess({ source: 'warriorplus', status: 'active', paid_through: day(-2) }, NOW).open, true);
  assert.deepEqual(decideAccess({ source: 'warriorplus', status: 'active', paid_through: day(-4) }, NOW), { open: false, reason: 'lapsed' });
});
test('cancelled keeps access only until the paid period ends', () => {
  assert.equal(decideAccess({ source: 'warriorplus', status: 'cancelled', paid_through: day(5) }, NOW).open, true);
  assert.equal(decideAccess({ source: 'warriorplus', status: 'cancelled', paid_through: day(-10) }, NOW).open, false);
});
test('refund and chargeback lock at once, even inside a paid period', () => {
  for (const s of ['refunded', 'chargeback', 'revoked'])
    assert.equal(decideAccess({ source: 'warriorplus', status: s, paid_through: day(20) }, NOW).open, false, s);
});
test('missing or broken paid_through locks', () => {
  assert.equal(decideAccess({ source: 'warriorplus', status: 'active' }, NOW).open, false);
  assert.equal(decideAccess({ source: 'warriorplus', status: 'active', paid_through: 'soon' }, NOW).open, false);
});
test('emails match regardless of case and spaces', () => {
  assert.equal(normEmail('  Buyer@Example.COM '), 'buyer@example.com');
});

test('IPN lifecycle on a test buyer: sale -> rebill -> cancel -> period ends', () => {
  const ipn = a => ({ WP_ACTION: a, WP_BUYER_EMAIL: 'Test.Buyer@Example.com', WP_SALE: 'S1', WP_ITEM_NUMBER: 'wso_test' });
  let rec = applyIpn(null, ipn('sale'), NOW);
  assert.equal(rec.email, 'test.buyer@example.com');
  assert.equal(rec.status, 'active');
  assert.equal(decideAccess(rec, NOW).open, true);
  const t2 = new Date(NOW.getTime() + 30 * 86400000);
  rec = applyIpn(rec, ipn('subscr_payment'), t2);           // rebill extends from the old end date
  assert.equal(rec.paid_through, new Date(NOW.getTime() + 62 * 86400000).toISOString());
  rec = applyIpn(rec, ipn('subscr_cancelled'), t2);
  assert.equal(rec.status, 'cancelled');
  assert.equal(decideAccess(rec, t2).open, true);                                     // still paid
  assert.equal(decideAccess(rec, new Date(NOW.getTime() + 70 * 86400000)).open, false); // period over
});
test('IPN refund locks immediately; unknown action changes nothing', () => {
  const sale = applyIpn(null, { WP_ACTION: 'sale', WP_BUYER_EMAIL: 'a@b.co' }, NOW);
  const ref = applyIpn(sale, { WP_ACTION: 'refund', WP_BUYER_EMAIL: 'a@b.co' }, NOW);
  assert.equal(decideAccess(ref, NOW).open, false);
  assert.equal(applyIpn(sale, { WP_ACTION: 'something_new' }, NOW), null);
});
