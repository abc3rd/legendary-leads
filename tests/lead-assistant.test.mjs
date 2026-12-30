// The AI helper never invents leads. Run: node --test tests/lead-assistant.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTurnedOff, enrichPrompt } from '../base44/shared/leadAssistantRules.ts';

test('generate and suggest are turned off; real search and enrich stay', () => {
  assert.equal(isTurnedOff('generate'), true);
  assert.equal(isTurnedOff('suggest'), true);
  assert.equal(isTurnedOff('enrich'), false);
  assert.equal(isTurnedOff('smart_search'), false);
  assert.equal(isTurnedOff(undefined), false);
});

test('enrich asks for public sources and forbids made-up details', () => {
  const p = enrichPrompt({ username: 'test_bakery_fm', name: 'Test Bakery' });
  assert.match(p, /test_bakery_fm/);
  assert.match(p, /Never guess or make up/);
  assert.doesNotMatch(p, /realistic data/);
});
