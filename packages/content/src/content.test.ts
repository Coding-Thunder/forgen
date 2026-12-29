import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCopy, getDictionary, SUPPORTED_LOCALES } from './index';

test('exposes all required content namespaces', () => {
  const dict = getDictionary('en');
  const requiredNamespaces = [
    'customer',
    'business',
    'admin',
    'auth',
    'validation',
    'notifications',
    'errors',
    'emptyStates',
    'onboarding',
    'common',
  ];

  for (const ns of requiredNamespaces) {
    assert.ok(ns in dict, `Missing namespace: ${ns}`);
  }
  assert.ok(SUPPORTED_LOCALES.includes('en'));
});

test('formats template tokens safely without mutating unknown placeholders', () => {
  const template = 'Signed in as {email} ({unknown})';
  assert.equal(
    formatCopy(template, { email: 'user@example.com' }),
    'Signed in as user@example.com ({unknown})',
  );
});

test('contains no empty leaf strings in English dictionary', () => {
  const dict = getDictionary('en');
  const walk = (node: Record<string, unknown>, path: string) => {
    for (const [k, v] of Object.entries(node)) {
      const next = path ? `${path}.${k}` : k;
      if (typeof v === 'string') {
        assert.ok(v.trim().length > 0, `Empty copy string at ${next}`);
      } else if (v && typeof v === 'object') {
        walk(v as Record<string, unknown>, next);
      }
    }
  };
  walk(dict as unknown as Record<string, unknown>, '');
});
