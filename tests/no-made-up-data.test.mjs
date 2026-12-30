// Prompts that save lead details must not ask the AI to make them up.
// Run: node --test tests/no-made-up-data.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('profile scraper never asks for estimated or made-up details', () => {
  const src = read('src/components/leads/ProfileScraper.jsx');
  assert.doesNotMatch(src, /generate realistic estimated data/);
  assert.match(src, /Never guess or make up/);
});

test('refresh does not save the AI-written bio to the lead', () => {
  const src = read('base44/functions/refreshLeadProfile/entry.ts');
  assert.doesNotMatch(src, /updates\.bio\s*=/);
});
