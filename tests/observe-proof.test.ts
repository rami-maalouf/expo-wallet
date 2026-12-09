import { expect, test } from 'bun:test';

// the page builder is a plain node module with no types.
const file = '../scripts/agent/observe-proof.mjs';
const { describe, judge, launchesOf, memoryAfterLaunch, performanceOf, readEvidence, render, stepsOf, usageOf, withoutData } = await import(file);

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

const side = (tti: number[], memory = [72.5, 72.6]) => ({ launches: tti.length, metrics: { tti, ttr: tti.map(v => v - 20), bundle_load: [28, 30], memory }, slowFrames: [1, 1], frozenFrames: [0, 0] });
const device = { id: session, url: '', device: 'iPhone 17' };

test('a launch counts as slower only when the change is large', () => {
  expect(judge([268, 270, 272], [300, 310, 305], 50)).toBe('same');
  expect(judge([268, 270, 272], [420, 430, 410], 50)).toBe('slower');
  expect(judge([400, 410, 420], [250, 255, 260], 50)).toBe('faster');
  expect(judge([28, 30], [70, 72], 50)).toBe('same');
  expect(judge([], [270], 50)).toBe('none');
});

test('two builds on one device are kept apart by the recorded launch times', () => {
  const start = Date.parse('2026-12-09T05:17:40Z');
  const at = (seconds: number) => new Date(start + seconds * 1000).toISOString();
  const row = (seconds: number, value: number, easClientId: string, extra = {}) => ({ timestamp: at(seconds), value, easClientId, ...extra });
  // before at 0 s and 18 s, a new install with a launch that is not counted at 40 s, after at 58 s and 76 s.
  const found = launchesOf({
    tti: [row(-17, 0.325, 'mine'), row(5, 0.269, 'mine', { customParams: { 'expo.frameRate.slowFrames': 1, 'expo.frameRate.frozenFrames': 0 } }), row(9, 0.6, 'other'),
      row(23, 0.277, 'mine'), row(46, 0.433, 'mine'), row(63, 0.345, 'mine'), row(82, 0.351, 'mine')],
    ttr: [row(-18, 0.296, 'mine'), row(5, 0.251, 'mine'), row(23, 0.258, 'mine'), row(63, 0.32, 'mine')],
    bundle_load: [row(5, 0.028, 'mine')],
  }, [start, start + 18000], [start + 58000, start + 76000], [start + 40000]);
  expect(found.before.metrics.tti).toEqual([269, 277]);
  expect(found.after.metrics.tti).toEqual([345, 351]);
  expect(found.before.metrics.ttr).toEqual([251, 258]);
  expect(found.after.metrics.ttr).toEqual([320]);
  expect(found.before.slowFrames).toEqual([1]);
  expect(launchesOf({ tti: [] }, [start], [start + 18000]).after.metrics.tti).toEqual([]);
});

test('memory after launch is the peak while the app runs, not the stopped app', () => {
  const t0 = Date.parse('2026-12-09T14:28:47Z');
  // real samples: the app stops about 2 s before the next launch and reports almost no memory.
  const samples = [[0, 68], [2, 72], [9, 72], [14, 54], [16, 68], [20, 73], [24, 73], [29, 24], [30, 64], [35, 72]].map(([t, memMB]) => ({ t: t * 1000, memMB }));
  const marks = [t0 + 1000, t0 + 15000, t0 + 30000];
  expect(memoryAfterLaunch(samples, t0, [t0 + 1000, t0 + 15000], marks)).toEqual([72, 73]);
  expect(memoryAfterLaunch(samples, t0, [t0 + 30000], marks)).toEqual([72]);
  expect(memoryAfterLaunch(samples, t0, [t0 + 90000], marks)).toEqual([]);
});

test('cpu and memory are counted from the app open', () => {
  const usage = usageOf({ timeline: [{ kind: 'open', offsetMs: 5000 }, { kind: 'tap', offsetMs: 30000, outcome: 'success' }], metrics: { samples: [{ t: 4000, cpu: 1, memMB: 1 }, { t: 7500, cpu: 0, memMB: 52 }, { t: 9200, cpu: 54, memMB: 72 }] } });
  expect(usage.tapAt).toBe(25);
  expect(usage.points).toEqual([[2.5, 0, 52], [4.2, 54, 72]]);
});

test('the page shows the launch numbers and says when the fix is slower', () => {
  const same = bundle({ performance: { base: 'b'.repeat(40), session: device, before: side([268, 270, 272]), after: side([266, 271, 269]) } });
  expect(performanceOf(same).state).toBe('fine');
  expect(render(same)).toContain('No large change in launch performance: time to interactive 270 ms before, 269 ms after, 3 launches each.');
  expect(render(same)).toContain('3 launches before, 3 after, on one iPhone 17.');
  expect(describe(same, 'https://example--observe.expo.app')).toContain('No large change in launch performance');
  const slow = bundle({ performance: { base: '', session: device, before: side([268, 270, 272]), after: side([420, 430, 410], [95, 96]) } });
  expect(performanceOf(slow).line).toBe('Worse with the fix: time to interactive 270 ms before, 420 ms after; time to first render 250 ms before, 400 ms after; peak memory after launch 72.5 MB before, 95.5 MB after. You decide if that is acceptable.');
  expect(render(slow)).toContain('chip-slower">higher</span> +32%');
  expect(render(slow)).toContain('This fix passed every check.');
  const fast = bundle({ performance: { base: '', session: device, before: side([420, 430, 410]), after: side([268, 270, 272]) } });
  expect(performanceOf(fast).line).toBe('Better with the fix: time to interactive 420 ms before, 270 ms after; time to first render 400 ms before, 250 ms after. No launch metric is worse, 3 launches each.');
  const none = bundle({ performance: { base: '', session: device, before: null, after: side([266, 271]) } });
  expect(render(none)).toContain('Launch performance was not compared: no build of the commit before the fix was found');
  expect(describe(none, 'https://example--observe.expo.app')).not.toContain('aunch');
  expect(render(bundle({ performance: { base: '', session: null, before: side([]), after: side([]) } }))).toContain('not compared: no simulator session ran the launches');
  expect(render(bundle())).not.toContain('id="performance"');
});
