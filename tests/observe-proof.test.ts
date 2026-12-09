import { expect, test } from 'bun:test';

// the page builder is a plain node module with no types.
const file = '../scripts/agent/observe-proof.mjs';
const { describe, readEvidence, render, stepsOf, withoutData } = await import(file);

const session = '01a258c1-7e5c-7219-abef-58e58e7f06e8';
const report = (data: unknown) => `# Evidence\n\nSimulator session: ${session}\n\n## Data\n\n\`\`\`json\n${JSON.stringify(data)}\n\`\`\`\n`;

function bundle(over: Record<string, unknown> = {}) {
  const evidence = readEvidence(report({
    claim: 'A person sees the target <b>again</b>.',
    checks: [{ title: 'Data from version 1.0', session, repeats_failure: true, result: 'PASS', expected: 'x', actual: '<script>alert(1)</script>', notes: ['Tap Savings.'] }],
    decisions: ['The fix invents a date.'], not_checked: ['Android.'],
  }));
  const steps = stepsOf({
    recording: { width: 1206, height: 2622 },
    timeline: [
      { kind: 'tap', offsetMs: 600, outcome: 'success', x: 1, y: 1 },
      { kind: 'open', offsetMs: 5000, durationMs: 19000, outcome: 'success' },
      { kind: 'screenshot', offsetMs: 24700, durationMs: 400, outcome: 'success' },
      { kind: 'tap', offsetMs: 26800, durationMs: 260, outcome: 'success', x: 201, y: 437, targetLabel: 'label="Savings"' },
      { kind: 'type', offsetMs: 27500, outcome: 'failure' },
      { kind: 'wait', offsetMs: 27900, outcome: 'success' },
      { kind: 'describe', offsetMs: 28000, outcome: 'success' },
      { kind: 'screenshot', offsetMs: 28800, durationMs: 300, outcome: 'success' },
    ],
  }, evidence.checks[0].notes).map((step: object, i: number) => ({ ...step, image: `check1-${i + 1}.jpg` }));
  return {
    generatedAt: '2026-12-09T03:10:00.000Z', verdict: 'PASS', statedVerdict: 'PASS', app: { name: 'Expo Wallet', owner: 'app-demos', slug: 'expo-wallet' },
    commit: { sha: 'a'.repeat(40), base: 'b'.repeat(40) }, build: '', runUrl: '', pr: null, claim: evidence.claim, error: null, before: null,
    checks: evidence.checks.map((check: object) => ({ ...check, session: { id: session, steps, clip: '', ratio: 2.174 } })),
    after: null, files: [{ name: 'lib/savings.ts', additions: 1, deletions: 1, patch: '-const a = "<old>";\n+const a = "<new>";' }],
    decisions: evidence.decisions, notChecked: evidence.notChecked, report: '', ...over,
  };
}

test('only well-formed checks are read from the agent report, and its data block stays out of the page', () => {
  const evidence = readEvidence(report({ checks: [{ session: 'not-an-id', result: 'PASS' }, { session, result: 'maybe', notes: 'x' }] }));
  expect(evidence.checks).toHaveLength(1);
  expect(evidence.checks[0].result).toBe('FAIL');
  expect(evidence.checks[0].repeatsFailure).toBe(true);
  expect(evidence.checks[0].notes).toEqual([]);
  expect(withoutData(report({ claim: 'x' }))).not.toContain('```json');
  // an older report has session lines only: the check exists, but it proves nothing.
  expect(readEvidence(`Simulator session: ${session}\n`).checks[0].result).toBe('UNKNOWN');
  expect(readEvidence('```json\n[1, 2]\n```\n').checks).toEqual([]);
});

test('steps start when the app opens, skip failed actions, and mark the next tap', () => {
  const [open, tap] = bundle().checks[0].session.steps;
  expect(bundle().checks[0].session.steps).toHaveLength(2);
  expect(open.recorded).toBe('Open the app');
  expect(open.at).toBe(26650);
  expect(open.nextTap.x).toBeCloseTo(0.5, 2);
  expect(open.nextTap.y).toBeCloseTo(0.5, 2);
  expect(tap.recorded).toBe('Tap "Savings"');
  expect(tap.note).toBe('Tap Savings.');
  expect(tap.at).toBe(28900);
  const ref = stepsOf({ timeline: [{ kind: 'open', offsetMs: 0, outcome: 'success' }, { kind: 'tap', offsetMs: 900, outcome: 'success', x: 173, y: 156, targetLabel: '@e7' }] }, ['Tap Savings.']);
  expect(ref[1].recorded).toBe('Tap at (173, 156)');
  expect(ref[1].named).toBe(false);
  const two = [{ kind: 'open', offsetMs: 0, outcome: 'success' }, { kind: 'tap', offsetMs: 900, outcome: 'success', x: 1, y: 1 }];
  expect(stepsOf({ timeline: two }, ['Opened the link.', 'Tapped Savings.']).map((step: { note: string }) => step.note)).toEqual(['Opened the link.', 'Tapped Savings.']);
  expect(stepsOf({ timeline: two }, ['a', 'b', 'c']).map((step: { note: string }) => step.note)).toEqual(['', '']);
});

test('the page escapes every text an agent wrote', () => {
  const html = render(bundle());
  expect(html).not.toContain('<script>alert(1)</script>');
  expect(html).not.toContain('<b>again</b>');
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  expect(html).toContain('This fix passed every check.');
  expect(html).toContain('&quot;&lt;new&gt;&quot;');
});

test('a verdict that the recorded facts do not support is shown as a failure', () => {
  const html = render(bundle({ verdict: 'FAIL', after: { status: 'seen', errors: 2, other: [], environment: 'preview', from: '2026-12-09T03:04:00Z', queriedAt: '2026-12-09T03:10:00Z' } }));
  expect(html).toContain('This fix did not pass.');
  expect(html).toContain('The agent said PASS, but the recorded facts on this page do not support it.');
  expect(html).toContain('is-fail');
  expect(html).toContain('Expo Observe got this error from the fixed build.');
  // every check passed, so the agent's own reason is the one to show.
  const stated = render(bundle({ verdict: 'FAIL', statedVerdict: 'FAIL', failReason: 'A step could not run <here>.' }));
  expect(stated).toContain('<b>Why:</b> A step could not run &lt;here&gt;.');
});

test('zero errors without any other event from the fixed build is not a confirmation', () => {
  const html = render(bundle({ error: { type: 'TypeError', message: 'm', environment: 'production', appVersion: '1.1.0', os: 'iOS', fingerprint: 'f'.repeat(64), frames: [], events: 1, people: 1, timestamp: '2026-12-09T02:48:00Z' },
    after: { status: 'unconfirmed', errors: 0, other: [], environment: 'preview', from: '2026-12-09T03:04:00Z', queriedAt: '2026-12-09T03:10:00Z' } }));
  expect(html).toContain('Not confirmed');
  expect(html).toContain('zero errors proves nothing');
});

test('the pull request block links the page and lists each check', () => {
  const block = describe(bundle(), 'https://example--observe.expo.app');
  expect(block).toContain('## Proof from the simulator: PASS');
  expect(block).toContain('(https://example--observe.expo.app)');
  expect(block).toContain('✅ **Data from version 1.0**');
  expect(block).toContain('Not checked: 3 things.');
  expect(render(bundle())).toContain('3 things were not checked');
});
