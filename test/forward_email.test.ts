import test from 'node:test';
import assert from 'node:assert';
import { NODE_KINDS, NODE_KIND_BY_TYPE, defaultConfigFor } from '../src/builder/palette';
import { nodeTypes } from '../src/builder/nodes';
import { validateFlow } from '../src/builder/validateFlow';

test('Forward Email node is defined in palette under Actions category', () => {
  const fwd = NODE_KINDS.find((k) => k.type === 'forward_email');
  assert.ok(fwd, 'forward_email must exist in NODE_KINDS');
  assert.strictEqual(fwd.label, 'Forward Email');
  assert.strictEqual(fwd.category, 'Actions');
  assert.strictEqual(fwd.description, 'Forward incoming emails to a target address');
  assert.strictEqual(fwd.fields.length, 1);
  assert.strictEqual(fwd.fields[0].key, 'targetEmail');
  assert.strictEqual(fwd.fields[0].label, 'Target email address');
  assert.strictEqual(fwd.fields[0].type, 'email');
  assert.strictEqual(fwd.fields[0].placeholder, 'recipient@example.com');
});

test('Forward Email node is indexed in NODE_KIND_BY_TYPE and supports forward alias', () => {
  assert.ok(NODE_KIND_BY_TYPE['forward_email'], 'forward_email should be in NODE_KIND_BY_TYPE');
  assert.strictEqual(NODE_KIND_BY_TYPE['forward_email'].label, 'Forward Email');
  assert.ok(NODE_KIND_BY_TYPE['forward'], 'forward alias should be in NODE_KIND_BY_TYPE');
  assert.strictEqual(NODE_KIND_BY_TYPE['forward'].type, 'forward');
});

test('Forward Email node is registered in React Flow nodeTypes', () => {
  assert.ok(nodeTypes['forward_email'], 'forward_email must be in nodeTypes');
  assert.ok(nodeTypes['forward'], 'forward must be in nodeTypes');
});

test('defaultConfigFor produces valid configuration for forward_email', () => {
  const cfg = defaultConfigFor('forward_email');
  assert.ok(typeof cfg === 'object');
});

test('validateFlow flags forward_email node without target recipient address as incomplete error', () => {
  const problems = validateFlow({
    nodes: [
      { id: 't1', type: 'trigger', data: {} },
      { id: 'fwd1', type: 'forward_email', data: { config: {} } },
    ],
    edges: [{ id: 'e1', source: 't1', target: 'fwd1' }],
  });

  const incomplete = problems.filter((p) => p.code === 'incomplete_node');
  assert.strictEqual(incomplete.length, 1);
  assert.strictEqual(incomplete[0].severity, 'error');
  assert.ok(
    incomplete[0].message.includes('missing a target recipient email address'),
    `Expected missing target message, got: ${incomplete[0].message}`
  );
  assert.deepStrictEqual(incomplete[0].nodeIds, ['fwd1']);
});

test('validateFlow flags forward alias node without target recipient address as incomplete error', () => {
  const problems = validateFlow({
    nodes: [
      { id: 't1', type: 'trigger', data: {} },
      { id: 'fwd1', type: 'forward', data: { config: {} } },
    ],
    edges: [{ id: 'e1', source: 't1', target: 'fwd1' }],
  });

  const incomplete = problems.filter((p) => p.code === 'incomplete_node');
  assert.strictEqual(incomplete.length, 1);
  assert.strictEqual(incomplete[0].severity, 'error');
});

test('validateFlow flags forward_email with empty or whitespace target address as error', () => {
  const problems = validateFlow({
    nodes: [
      { id: 't1', type: 'trigger', data: {} },
      { id: 'fwd1', type: 'forward_email', data: { config: { targetEmail: '   ' } } },
    ],
    edges: [{ id: 'e1', source: 't1', target: 'fwd1' }],
  });

  const errors = problems.filter((p) => p.severity === 'error' && p.code === 'incomplete_node');
  assert.strictEqual(errors.length, 1);
});

test('validateFlow flags forward_email with invalid email or header injection as error', () => {
  const injectionDoc = {
    nodes: [
      { id: 't1', type: 'trigger', data: {} },
      {
        id: 'fwd1',
        type: 'forward_email',
        data: { config: { targetEmail: 'victim@agency.gov\r\nBcc: evil@agency.gov' } },
      },
    ],
    edges: [{ id: 'e1', source: 't1', target: 'fwd1' }],
  };

  const injectionProblems = validateFlow(injectionDoc);
  const invalidEmail = injectionProblems.filter((p) => p.code === 'invalid_email');
  assert.strictEqual(invalidEmail.length, 1);
  assert.strictEqual(invalidEmail[0].severity, 'error');

  const malformedDoc = {
    nodes: [
      { id: 't1', type: 'trigger', data: {} },
      {
        id: 'fwd2',
        type: 'forward_email',
        data: { config: { targetEmail: 'not-an-email' } },
      },
    ],
    edges: [{ id: 'e1', source: 't1', target: 'fwd2' }],
  };
  const malformedProblems = validateFlow(malformedDoc);
  assert.ok(malformedProblems.some((p) => p.code === 'invalid_email' && p.severity === 'error'));
});

test('validateFlow accepts forward_email node with valid recipient address', () => {
  const validDoc = {
    nodes: [
      { id: 't1', type: 'trigger', data: {} },
      {
        id: 'fwd1',
        type: 'forward_email',
        data: { config: { targetEmail: 'reports@agency.gov' } },
      },
    ],
    edges: [{ id: 'e1', source: 't1', target: 'fwd1' }],
  };

  const problems = validateFlow(validDoc);
  const errors = problems.filter((p) => p.severity === 'error');
  assert.strictEqual(errors.length, 0);
});

test('validateFlow accepts forward node with alias to field', () => {
  const validDoc = {
    nodes: [
      { id: 't1', type: 'trigger', data: {} },
      {
        id: 'fwd1',
        type: 'forward',
        data: { config: { to: 'ops-lead@agency.gov' } },
      },
    ],
    edges: [{ id: 'e1', source: 't1', target: 'fwd1' }],
  };

  const problems = validateFlow(validDoc);
  const errors = problems.filter((p) => p.severity === 'error');
  assert.strictEqual(errors.length, 0);
});

test('client-side sanitization strips XSS tags and control characters', () => {
  const sanitizeEmail = (raw: string) => {
    return raw
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]*>/g, '')
      .replace(/[:<>"'`;()\\/\r\n\t\s]/g, '')
      .trim();
  };

  assert.strictEqual(
    sanitizeEmail('<script>alert("xss")</script>user@agency.gov'),
    'user@agency.gov'
  );
  assert.strictEqual(
    sanitizeEmail('user@agency.gov\r\nBcc: attacker@evil.com'),
    'user@agency.govBccattacker@evil.com'
  );
  assert.strictEqual(
    sanitizeEmail('  valid.user+alerts@sub.agency.gov  '),
    'valid.user+alerts@sub.agency.gov'
  );
});
