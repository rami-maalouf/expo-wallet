#!/usr/bin/env node
// the proof page for an observe fix: one static page that lets a person decide
// whether the fix is good to go. every statement on it says where it comes from:
// the simulator recording, expo observe, git, or an agent's own words.
//
//   node scripts/agent/observe-proof.mjs gather <dir>     collect sessions, observe data and the diff into <dir>/bundle.json
//   node scripts/agent/observe-proof.mjs build <dir>      write <dir>/site/index.html from bundle.json
//   node scripts/agent/observe-proof.mjs describe <dir> <url>   print the pull request block
//
// gather needs gh, ffmpeg and the eas cli. build and describe are pure.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ARTIFACT = /^https:\/\/expo\.dev\/device-run-sessions\/artifacts\/[A-Za-z0-9_-]+$/;
const MAX_CHECKS = 4;

// ---------- small helpers ----------

const text = (value, max = 400) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const list = (value, max = 8, each = 300) => (Array.isArray(value) ? value.map(v => text(v, each)).filter(Boolean).slice(0, max) : []);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const short = sha => String(sha ?? '').slice(0, 7);
const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const utc = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC'; };
const span = (a, b) => { const s = Math.round((new Date(b) - new Date(a)) / 1000); return s < 90 ? `${s} s` : `${Math.round(s / 60)} min`; };

function run(cmd, args, options = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, ...options });
}
function tryJson(cmd, args) {
  try { return JSON.parse(run(cmd, args)); } catch { return null; }
}
const eas = args => tryJson('bunx', ['--package', `eas-cli@${process.env.EAS_CLI_VERSION || '27.11.0'}`, 'eas', ...args, '--json', '--non-interactive']);

// ---------- the agent's evidence: untrusted, so every field is checked and cut ----------

export const dataBlock = markdown => [...String(markdown).matchAll(/^```json\n([\s\S]*?)\n```\s*$/gm)].at(-1)?.[1] ?? '';
export const withoutData = markdown => String(markdown).replace(/\n*(^## Data\s*\n+)?^```json\n[\s\S]*?\n```\s*$/gm, '\n').trim();

export function readEvidence(markdown = '') {
  let data = {};
  try { data = JSON.parse(dataBlock(markdown) || '{}') ?? {}; } catch { data = {}; }
  if (typeof data !== 'object' || Array.isArray(data)) data = {};
  let checks = (Array.isArray(data.checks) ? data.checks : []).filter(c => UUID.test(c?.session ?? '')).slice(0, MAX_CHECKS).map(c => ({
    title: text(c.title, 80) || 'Check',
    session: c.session.toLowerCase(),
    expected: text(c.expected),
    actual: text(c.actual),
    result: c.result === 'PASS' ? 'PASS' : 'FAIL',
    repeatsFailure: c.repeats_failure === true,
    notes: list(c.notes, 20, 160),
  }));
  if (!checks.length) {
    // an older report has only "Simulator session: <id>" lines. a check without a result counts as not proved.
    const ids = [...markdown.matchAll(/^Simulator session: ([0-9a-f-]{36})\s*$/gim)].map(m => m[1].toLowerCase());
    checks = [...new Set(ids)].slice(0, MAX_CHECKS).map((session, i) => ({
      title: `Simulator session ${i + 1}`, session, expected: '', actual: '', result: 'UNKNOWN', repeatsFailure: i === 0, notes: [],
    }));
  }
  if (checks.length && !checks.some(c => c.repeatsFailure)) checks[0].repeatsFailure = true;
  return { claim: text(data.claim, 240), failReason: text(data.fail_reason, 300), checks, decisions: list(data.decisions), notChecked: list(data.not_checked) };
}

// ---------- one session: the recorded steps, a frame for each, and a short clip ----------

// each action after the app opens becomes one step. its frame is taken just before
// the next action, so it shows the screen that the action produced.
export function stepsOf(session, notes = []) {
  const all = Array.isArray(session.timeline) ? session.timeline : [];
  const open = all.findIndex(t => t.kind === 'open');
  // only an action that can change the screen is a step. a wait or a screen read is not.
  const acts = new Set(['open', 'tap', 'type', 'swipe', 'scroll', 'longpress', 'key', 'back']);
  const actions = all.slice(Math.max(0, open)).filter(t => acts.has(t.kind) && t.outcome !== 'failure');
  const shots = all.filter(t => t.kind === 'screenshot' && t.outcome === 'success');
  const points = (session.recording?.width || 1206) / 3;
  const ratio = (session.recording?.height || 2622) / (session.recording?.width || 1206);
  // the agent writes one note for each action, and sometimes one for the open too.
  // a note goes on a frame only when the counts agree. a note on the wrong frame reads as a false statement.
  const shift = notes.length === actions.length ? 0 : notes.length === actions.length - 1 ? 1 : null;
  return actions.map((action, i) => {
    const next = actions[i + 1];
    const lastShot = shots.filter(s => s.offsetMs > action.offsetMs).at(-1);
    const at = next ? next.offsetMs - 150 : lastShot ? lastShot.offsetMs + 100 : action.offsetMs + (action.durationMs || 0) + 1500;
    const raw = text(action.targetLabel, 80);
    // coordinates and element refs such as @e7 are not names a person can read.
    const named = raw && !/^\(\s*\d+\s*,\s*\d+\s*\)$/.test(raw) && !raw.startsWith('@');
    const label = raw.replace(/^[a-z]+~?=/i, '').replace(/^["']|["']$/g, '').slice(0, 60);
    const recorded = action.kind === 'open' ? 'Open the app'
      : action.kind === 'tap' ? (named ? `Tap "${label}"` : Number.isFinite(action.x) ? `Tap at (${action.x}, ${action.y})` : 'Tap')
      : action.kind === 'type' ? 'Type text' : text(action.label, 60) || action.kind;
    const tap = next?.kind === 'tap' && Number.isFinite(next.x) && Number.isFinite(next.y)
      ? { x: next.x / points, y: next.y / (points * ratio) } : null;
    return { at, startMs: action.offsetMs, recorded, named: Boolean(named) || action.kind === 'open', note: shift === null ? '' : text(notes[i - shift], 160), nextTap: tap };
  });
}

function collectSession(id, dir, tag, notes) {
  mkdirSync(dir, { recursive: true });
  try { run('./node_modules/.bin/eas-simulator-evidence', ['collect', dir, '--session', id]); }
  catch (error) { console.error(`no session data for ${id}: ${String(error.stderr || error.message).slice(0, 200)}`); return null; }
  const session = JSON.parse(readFileSync(join(dir, 'session', 'session.json'), 'utf8'));
  const out = {
    id, name: text(session.name, 80), device: text(session.device?.name, 40), runtime: text(session.device?.runtime, 40),
    startedAt: session.startedAt, durationMs: session.durationMs, url: /^https:\/\/expo\.dev\//.test(session.dashboardUrl || '') ? session.dashboardUrl : '',
    steps: [], clip: '', ratio: (session.recording?.height || 2622) / (session.recording?.width || 1206),
  };
  const url = session.recording?.url || '';
  if (!ARTIFACT.test(url)) return out;
  const video = join(dir, 'recording.mp4');
  try {
    if (!existsSync(video)) run('curl', ['-fsSL', '--max-time', '180', url, '-o', video]);
    const length = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).trim()) * 1000;
    const site = join(dir, '..', '..', 'site');
    mkdirSync(site, { recursive: true });
    out.steps = stepsOf(session, notes).map((step, i) => {
      const file = `${tag}-${i + 1}.jpg`;
      const at = Math.min(Math.max(step.at, 0), length - 200) / 1000;
      run('ffmpeg', ['-v', 'error', '-y', '-ss', at.toFixed(2), '-i', video, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '5', join(site, file)]);
      return { ...step, at: Math.round(at * 1000), image: file };
    });
    // notes that match no frame are still shown, as a plain list under the frames.
    if (!out.steps.some(step => step.note)) out.looseNotes = list(notes, 12, 160);
    // the clip starts just before the first action after launch, so nobody watches a boot screen.
    const first = out.steps[1]?.startMs ?? out.steps[0]?.at ?? 0;
    const from = Math.max(0, first - 2000) / 1000;
    run('ffmpeg', ['-v', 'error', '-y', '-ss', from.toFixed(2), '-i', video, '-an', '-vf', 'scale=480:-2,fps=24',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(site, `${tag}.mp4`)]);
    out.clip = `${tag}.mp4`;
    try {
      run('ffmpeg', ['-v', 'error', '-y', '-i', join(site, `${tag}.mp4`), '-vf',
        'setpts=PTS/2,fps=8,scale=240:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', join(site, `${tag}.gif`)]);
      out.gif = `${tag}.gif`;
    } catch { out.gif = ''; }
    out.clipFromMs = Math.round(from * 1000);
  } catch (error) { console.error(`no frames for ${id}: ${String(error.stderr || error.message).slice(0, 200)}`); }
  return out;
}

// ---------- expo observe: the error, and what the fixed build reported ----------

function observeError(eventId) {
  const event = eas(['observe:event', eventId])?.event;
  if (!event?.fingerprint) return null;
  const groups = eas(['observe:errors', '--environment', event.environment, '--days', '30'])?.errors ?? [];
  const group = groups.find(g => g.fingerprint === event.fingerprint) ?? {};
  const occurrence = eas(['observe:errors', '--environment', event.environment, '--fingerprint', event.fingerprint, '--days', '30', '--limit', '1'])?.occurrences?.[0];
  const frames = text(occurrence?.stacktrace, 4000).split('\n').slice(1, 4).map(line => /at (\S+)/.exec(line)?.[1]).filter(Boolean);
  return {
    id: event.id, type: text(event.type, 80), message: text(event.message, 200), source: text(event.source, 40), fingerprint: event.fingerprint,
    environment: text(event.environment, 40), appVersion: text(event.appVersion, 20), os: `${text(event.deviceOs, 20)} ${text(event.deviceOsVersion, 20)}`.trim(),
    timestamp: event.timestamp, events: group.eventCount ?? null, people: group.uniqueUserCount ?? null, firstSeenAt: group.firstSeenAt ?? null, frames,
  };
}

// the fixed build reports to its own environment. the page counts this error there,
// and also counts any other event from the same window: with no other event,
// zero errors proves nothing, so the result is "not confirmed".
async function observeAfter(fingerprint, from, environment) {
  const wait = Number(process.env.OBSERVE_WAIT_SECONDS ?? 150);
  const started = Date.now();
  let result;
  do {
    const errors = eas(['observe:errors', '--environment', environment, '--fingerprint', fingerprint, '--start', from, '--limit', '100'])?.occurrences;
    const names = eas(['observe:events', '--environment', environment, '--start', from, '--limit', '100'])?.names;
    const other = (Array.isArray(names) ? names : []).map(n => ({ name: text(n.name ?? n.eventName ?? n, 60), count: Number(n.count ?? n.eventCount ?? 1) })).filter(n => n.name);
    result = { environment, from, queriedAt: new Date().toISOString(), errors: Array.isArray(errors) ? errors.length : null, other };
    result.status = result.errors === null ? 'unconfirmed' : result.errors > 0 ? 'seen' : other.length ? 'clear' : 'unconfirmed';
    if (result.status !== 'unconfirmed' || Date.now() - started > wait * 1000) break;
    await new Promise(resolve => setTimeout(resolve, 20000));
  } while (true);
  return result;
}

// ---------- gather ----------

function section(body, name) {
  const parts = String(body || '').split(/^## /m).map(part => part.split('\n'));
  const found = parts.find(lines => lines[0].trim().toLowerCase().startsWith(name.toLowerCase()));
  return text(found?.slice(1).join('\n'), 900);
}

async function gather(dir) {
  const env = process.env;
  const repo = env.GH_REPO;
  const sha = env.CANDIDATE_SHA;
  if (!UUID.test(env.EVENT_ID || '') || !/^[0-9a-f]{40}$/.test(sha || '') || !repo) throw Error('EVENT_ID, CANDIDATE_SHA and GH_REPO are required');
  const markdown = env.EVIDENCE_PATH && existsSync(env.EVIDENCE_PATH) ? readFileSync(env.EVIDENCE_PATH, 'utf8') : '';
  const evidence = readEvidence(markdown);
  const stated = /^PASS\s*$/.test(env.VERDICT_PATH && existsSync(env.VERDICT_PATH) ? readFileSync(env.VERDICT_PATH, 'utf8') : '') ? 'PASS' : 'FAIL';

  const pr = (tryJson('gh', ['pr', 'list', '--repo', repo, '--head', `observe/fix-${env.EVENT_ID}`, '--state', 'open', '--json', 'number,url,title,body']) ?? [])[0] ?? null;
  const body = (pr?.body || '').replace(/<!-- observe-verify:start -->[\s\S]*?<!-- observe-verify:end -->/, '');
  const beforeId = (env.BEFORE_SESSION_ID || /^Reproduction session: ([0-9a-f-]{36})\s*$/im.exec(body)?.[1] || '').toLowerCase();

  const before = beforeId && UUID.test(beforeId) ? collectSession(beforeId, join(dir, 'sessions', 'before'), 'before', []) : null;
  const checks = evidence.checks.map((check, i) => ({ ...check, session: collectSession(check.session, join(dir, 'sessions', `check${i + 1}`), `check${i + 1}`, check.notes) ?? { id: check.session, steps: [] } }));

  const error = observeError(env.EVENT_ID);
  const starts = checks.map(c => c.session.startedAt).filter(Boolean).sort();
  const after = error && starts.length ? await observeAfter(error.fingerprint, starts[0], env.OBSERVE_CANDIDATE_ENVIRONMENT || 'preview') : null;

  const compare = tryJson('gh', ['api', `repos/${repo}/compare/main...${sha}`]);
  const files = (compare?.files ?? []).slice(0, 20).map(f => ({ name: text(f.filename, 200), additions: f.additions | 0, deletions: f.deletions | 0, patch: text(f.patch, 12000) }));
  const app = JSON.parse(readFileSync('app.json', 'utf8')).expo;

  // the agent states a verdict. the recorded facts can only make it worse, never better.
  const failed = checks.some(c => c.result !== 'PASS') || !checks.length || after?.status === 'seen';
  const bundle = {
    generatedAt: new Date().toISOString(), verdict: stated === 'PASS' && !failed ? 'PASS' : 'FAIL', statedVerdict: stated,
    app: { name: app.name, owner: app.owner, slug: app.slug }, repo,
    commit: { sha, base: text(compare?.merge_base_commit?.sha, 40) }, build: UUID.test(env.CANDIDATE_BUILD_ID || '') ? env.CANDIDATE_BUILD_ID : '',
    runUrl: UUID.test(env.RUN_ID || '') ? `https://expo.dev/accounts/${app.owner}/projects/${app.slug}/workflows/${env.RUN_ID}` : '',
    pr: pr ? { number: pr.number, url: pr.url, title: text(pr.title, 160), cause: section(body, 'Cause'), change: section(body, 'Change') } : null,
    claim: evidence.claim, failReason: evidence.failReason, error, before, checks, after, files, decisions: evidence.decisions, notChecked: evidence.notChecked, report: withoutData(markdown).slice(0, 20000),
  };
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'bundle.json'), JSON.stringify(bundle, null, 2));
  console.log(bundle.verdict);
}

// ---------- the page ----------

const SOURCES = {
  rec: ['Recording', 'Taken from the simulator recording. No agent wrote it.'],
  obs: ['Observe', 'Read from Expo Observe when this page was built.'],
  git: ['Git', 'Read from the repository.'],
  agent: ['Agent', 'Written by an agent. Compare it with the recording.'],
};
const src = key => `<span class="src src-${key}" title="${esc(SOURCES[key][1])}">${SOURCES[key][0]}</span>`;
const stepName = step => (step.named ? step.recorded : step.note || step.recorded);
const mark = state => `<span class="mark mark-${state}" aria-label="${state}">${state === 'ok' ? '✓' : state === 'bad' ? '✕' : '?'}</span>`;

function phone(image, ratio, tap, alt) {
  const ring = tap ? `<i class="ring" style="left:${(tap.x * 100).toFixed(2)}%;top:${(tap.y * 100).toFixed(2)}%"></i>` : '';
  return `<span class="phone" style="aspect-ratio:1/${(ratio || 2.174).toFixed(3)}"><img src="${esc(image)}" alt="${esc(alt)}">${ring}</span>`;
}

function clip(session, poster, label) {
  if (!session?.clip) return poster ? phone(poster, session?.ratio, null, label) : '<span class="phone phone-empty">No recording</span>';
  return `<span class="phone" style="aspect-ratio:1/${(session.ratio || 2.174).toFixed(3)}"><video controls muted playsinline preload="none" poster="${esc(poster)}" aria-label="${esc(label)}"><source src="${esc(session.clip)}" type="video/mp4"></video></span>`;
}

function filmstrip(session) {
  if (!session.steps?.length) return '<p class="quiet">No recorded steps for this session.</p>';
  return `<ol class="strip">${session.steps.map((step, i) => `<li>
    ${phone(step.image, session.ratio, step.nextTap, `Screen after step ${i + 1}`)}
    <span class="step-n">${i + 1}<time>${clock(step.at)}</time></span>
    <span class="step-rec">${esc(step.recorded)}</span>
    ${step.note ? `<span class="step-note">${esc(step.note)}</span>` : ''}
  </li>`).join('')}</ol>${session.looseNotes?.length ? `<div class="loose"><p>The agent's notes for this session ${src('agent')}. Their number does not match the recorded steps, so they are not put on the frames.</p><ol>${session.looseNotes.map(note => `<li>${esc(note)}</li>`).join('')}</ol></div>` : ''}`;
}

function patch(file) {
  const rows = file.patch.split('\n').map(line => {
    const kind = line.startsWith('@@') ? 'hunk' : line.startsWith('+') ? 'add' : line.startsWith('-') ? 'del' : 'ctx';
    return `<span class="d-${kind}">${esc(line) || ' '}</span>`;
  }).join('');
  return `<details class="file"${/^tests?\//.test(file.name) ? '' : ' open'}><summary><code>${esc(file.name)}</code><span class="plus">+${file.additions}</span><span class="minus">−${file.deletions}</span></summary><pre>${rows}</pre></details>`;
}

// what no run of this workflow checks. the page adds these to the agent's own list.
const ALWAYS_UNCHECKED = ['A physical device. Every check ran on a simulator.', 'The unit tests. The first agent ran them. This page did not run them again.'];

export function render(b) {
  const unchecked = b.notChecked.length + ALWAYS_UNCHECKED.length;
  const pass = b.verdict === 'PASS';
  const main = b.checks.find(c => c.repeatsFailure) ?? b.checks[0];
  const others = b.checks.filter(c => c !== main);
  const passed = b.checks.filter(c => c.result === 'PASS').length;
  const before = b.before?.steps?.length ? b.before : null;
  // the screen to compare: the one after the same number of actions as the failure.
  const failStep = before?.steps.at(-1);
  const sameStep = main?.session.steps?.[Math.min((before?.steps.length ?? 2) - 1, (main?.session.steps?.length ?? 1) - 1)];
  const a = b.after;
  const afterState = !a ? 'unknown' : a.status === 'clear' ? 'ok' : a.status === 'seen' ? 'bad' : 'unknown';
  const otherEvents = a?.other?.reduce((sum, e) => sum + e.count, 0) ?? 0;

  const ledger = [
    before
      ? ['ok', `The error was reproduced on <code>main</code> before the fix.`, 'rec', '#compare']
      : ['unknown', 'This page has no recording of the failure before the fix.', 'rec', '#compare'],
    main ? [main.result === 'PASS' ? 'ok' : 'bad', `The same steps on the fixed build ${main.result === 'PASS' ? 'give the correct result' : 'do not give the correct result'}. Compare the two screens.`, 'agent', '#compare'] : null,
    others.length ? [others.every(c => c.result === 'PASS') ? 'ok' : 'bad', `${others.filter(c => c.result === 'PASS').length} of ${others.length} other ${others.length === 1 ? 'path still works' : 'paths still work'}. Each step has a frame.`, 'agent', '#checks'] : null,
    a ? [afterState, afterState === 'ok' ? `Expo Observe got ${otherEvents} ${otherEvents === 1 ? 'event' : 'events'} from the fixed build, and 0 of this error.`
        : afterState === 'bad' ? `Expo Observe got this error ${a.errors} ${a.errors === 1 ? 'time' : 'times'} from the fixed build.`
        : 'Expo Observe did not confirm it: no data from the fixed build arrived in time.', 'obs', '#observe'] : null,
    ['unknown', `${unchecked} things were not checked. Read them before you approve.`, 'agent', '#limits'],
  ].filter(Boolean);

  // a failure always says why: the recorded facts first, then the agent's own reason.
  const whyFailed = pass ? '' : afterState === 'bad' ? `Expo Observe got this error from the fixed build. ${src('obs')}`
    : !b.checks.length ? 'The second agent gave no check that this page can show.'
    : b.checks.some(c => c.result !== 'PASS') ? `${b.checks.length - passed} of ${b.checks.length} checks did not pass. ${src('agent')}`
    : b.failReason ? `${esc(b.failReason)} ${src('agent')}`
    : 'Every check passed, but the second agent wrote FAIL and gave no reason. Read its full report below.';
  const e = b.error;
  const title = `${pass ? 'PASS' : 'FAIL'} · ${b.pr ? `PR #${b.pr.number}` : short(b.commit.sha)} · ${b.app.name}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body class="${pass ? 'is-pass' : 'is-fail'}">
<header class="bar">
  <span class="bar-name">Simulator proof <b>${esc(b.app.name)}</b></span>
  <span class="bar-meta">${b.pr ? `<a href="${esc(b.pr.url)}">Pull request #${b.pr.number}</a>` : ''}<code>${esc(short(b.commit.sha))}</code><span>${esc(utc(b.generatedAt))}</span></span>
</header>
<main>
<section class="hero">
  <div class="stamp" aria-hidden="true"><span>${pass ? 'Pass' : 'Fail'}</span><small>${passed} of ${b.checks.length} passed</small></div>
  <div>
    <p class="kicker">${e ? `${esc(e.type)} in ${esc(e.environment)} · version ${esc(e.appVersion)}` : 'Observe error'}</p>
    <h1>${pass ? 'This fix passed every check.' : 'This fix did not pass.'}</h1>
    ${b.claim ? `<p class="lede">${esc(b.claim)} ${src('agent')}</p>` : ''}
    ${whyFailed ? `<p class="why"><b>Why:</b> ${whyFailed}</p>` : ''}
    <p class="who">A second agent ran the fixed build on Expo Simulators. It did not see the first agent's conclusion. ${b.verdict !== b.statedVerdict ? '<strong>The agent said PASS, but the recorded facts on this page do not support it.</strong>' : ''}</p>
  </div>
</section>

<ul class="ledger">${ledger.map(([state, line, source, href]) => `<li><a href="${href}">${mark(state)}<span>${line}</span>${src(source)}</a></li>`).join('')}</ul>

<section id="compare">
  <h2>Before and after</h2>
  <p class="sub">The same saved data and the same taps, on two builds.</p>
  <div class="compare">
    <figure class="side side-before">
      <figcaption><b>Before</b><span><code>main</code>${b.commit.base ? ` at <code>${esc(short(b.commit.base))}</code>` : ''}</span></figcaption>
      ${before ? clip(before, failStep.image, 'The failure on main') : '<span class="phone phone-empty">No recording of the failure</span>'}
      ${before ? `<p>${before.steps.map(s => esc(stepName(s))).join(' → ')}</p>${before.url ? `<a class="more" href="${esc(before.url)}">Session on expo.dev</a>` : ''}` : '<p>The first agent did not give its simulator session.</p>'}
    </figure>
    <div class="versus" aria-hidden="true"><span>same data</span><i></i><span>same taps</span></div>
    <figure class="side side-after">
      <figcaption><b>After</b><span>this fix at <code>${esc(short(b.commit.sha))}</code></span></figcaption>
      ${main ? clip(main.session, sameStep?.image ?? '', 'The same steps on the fixed build') : '<span class="phone phone-empty">No check</span>'}
      ${main ? `<p>${(main.session.steps ?? []).slice(0, before?.steps.length ?? 2).map(s => esc(stepName(s))).join(' → ')}</p>${main.session.url ? `<a class="more" href="${esc(main.session.url)}">Session on expo.dev</a>` : ''}` : ''}
    </figure>
  </div>
</section>

${e ? `<section id="observe">
  <h2>What Expo Observe says</h2>
  <p class="sub">Observe found this error. So Observe is also asked if the fixed build still reports it.</p>
  <div class="observe">
    <article class="card card-error">
      <header><span class="tag">The error</span>${src('obs')}</header>
      <h3>${esc(e.type)}</h3>
      <p class="msg">${esc(e.message)}</p>
      ${e.frames.length ? `<p class="frames">${e.frames.map(f => `<code>${esc(f)}</code>`).join('<i>←</i>')}</p>` : ''}
      <dl>
        <div><dt>Events</dt><dd>${e.events ?? '–'}</dd></div>
        <div><dt>People</dt><dd>${e.people ?? '–'}</dd></div>
        <div><dt>Version</dt><dd>${esc(e.appVersion)}</dd></div>
        <div><dt>First seen</dt><dd>${esc(utc(e.firstSeenAt || e.timestamp))}</dd></div>
      </dl>
      <p class="quiet">${esc(e.environment)} · ${esc(e.os)} · group <code>${esc(e.fingerprint.slice(0, 8))}</code></p>
    </article>
    <article class="card card-after card-${afterState}">
      <header><span class="tag">The fixed build</span>${src('obs')}</header>
      ${a ? `<p class="big">${afterState === 'unknown' ? '?' : a.errors}</p>
      <h3>${afterState === 'ok' ? 'events of this error' : afterState === 'bad' ? 'events of this error. The fix did not stop it.' : 'Not confirmed'}</h3>
      <p class="msg">${afterState === 'unknown' ? 'No event from the fixed build reached Observe before this page was built. So zero errors proves nothing here.'
        : `In the same time, Observe got ${otherEvents} other ${otherEvents === 1 ? 'event' : 'events'} from this build${a.other.length ? ` (${a.other.slice(0, 4).map(o => `<code>${esc(o.name)}</code>`).join(', ')})` : ''}. So the build was reporting.`}</p>
      <p class="quiet">${esc(a.environment)} environment · from ${esc(utc(a.from))} to ${esc(utc(a.queriedAt))}</p>` : '<h3>Not asked</h3><p class="msg">This run has no session start time, so Observe was not asked.</p>'}
    </article>
  </div>
</section>` : ''}

<section id="checks">
  <h2>Every check, step by step</h2>
  <p class="sub">Each picture is a frame of the recording, taken after the step. A ring shows where the next tap lands. The grey line is what the device tool recorded. The line below it is the agent's note.</p>
  ${b.checks.map((c, i) => `<article class="check check-${c.result === 'PASS' ? 'ok' : 'bad'}">
    <header>
      ${mark(c.result === 'PASS' ? 'ok' : c.result === 'FAIL' ? 'bad' : 'unknown')}
      <h3>${esc(c.title)}</h3>
      <span class="meta">${esc([c.session.device, c.session.runtime, c.session.durationMs ? `${Math.round(c.session.durationMs / 1000)} s` : ''].filter(Boolean).join(' · '))}</span>
    </header>
    ${c.expected || c.actual ? `<dl class="claim"><div><dt>Expected</dt><dd>${esc(c.expected)}</dd></div><div><dt>Seen ${src('agent')}</dt><dd>${esc(c.actual)}</dd></div></dl>` : ''}
    ${filmstrip(c.session)}
    <p class="links">${c.session.clip ? `<a href="${esc(c.session.clip)}">Play the recording</a>` : ''}${c.session.url ? `<a href="${esc(c.session.url)}">Session on expo.dev</a>` : ''}</p>
  </article>`).join('')}
</section>

<section id="change">
  <h2>What the fix changes</h2>
  <p class="sub">${b.files.length} ${b.files.length === 1 ? 'file' : 'files'}, <span class="plus">+${b.files.reduce((s, f) => s + f.additions, 0)}</span> <span class="minus">−${b.files.reduce((s, f) => s + f.deletions, 0)}</span> against <code>main</code>. ${src('git')}</p>
  ${b.pr?.cause ? `<div class="said"><h3>The cause, in the first agent's words ${src('agent')}</h3><p>${esc(b.pr.cause)}</p></div>` : ''}
  ${b.files.map(patch).join('')}
</section>

<section id="limits" class="limits">
  ${b.decisions.length ? `<div><h2>Decisions this fix makes for you</h2><p class="sub">These are choices, not facts. Accept them or change them. ${src('agent')}</p><ul>${b.decisions.map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>` : ''}
  <div><h2>Not checked</h2><p class="sub">A pass says nothing about these.</p><ul>
    ${b.notChecked.map(n => `<li>${esc(n)}</li>`).join('')}
    ${ALWAYS_UNCHECKED.map(n => `<li>${esc(n)}</li>`).join('')}
  </ul></div>
</section>

<section id="yourself">
  <h2>Check it yourself</h2>
  <p class="links">
    ${b.build ? `<a href="https://expo.dev/accounts/${esc(b.app.owner)}/projects/${esc(b.app.slug)}/builds/${esc(b.build)}">The fixed build</a>` : ''}
    ${b.pr ? `<a href="${esc(b.pr.url)}/files">The diff on GitHub</a>` : ''}
    ${b.runUrl ? `<a href="${esc(b.runUrl)}">The workflow run</a>` : ''}
  </p>
  ${b.report ? `<details class="report"><summary>The second agent's full report</summary><pre>${esc(b.report)}</pre></details>` : ''}
</section>
</main>
<footer>
  <span>Built ${esc(utc(b.generatedAt))} from the simulator sessions, Expo Observe and git.</span>
  <span class="key">${Object.keys(SOURCES).map(k => `${src(k)} ${esc(SOURCES[k][1])}`).join(' ')}</span>
</footer>
</body>
</html>
`;
}

const CSS = `
:root{--paper:#f4f1ea;--card:#fbfaf6;--ink:#17160f;--soft:#5d5a4e;--line:#d9d4c5;--ok:#0e6b3c;--ok-wash:#dcebdf;--bad:#a8281c;--bad-wash:#f3dcd6;--unk:#8a5a00;--unk-wash:#f1e5c8;--accent:var(--ok);
  --serif:"Newsreader",Georgia,serif;--sans:"IBM Plex Sans",system-ui,sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,monospace}
@media (prefers-color-scheme:dark){:root{--paper:#14140f;--card:#1c1b15;--ink:#efece1;--soft:#a5a190;--line:#34322a;--ok:#6fcf97;--ok-wash:#17301f;--bad:#f08a7c;--bad-wash:#3a1c17;--unk:#e0b354;--unk-wash:#33290f}}
.is-fail{--accent:var(--bad)}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--paper);color:var(--ink);font:400 16px/1.55 var(--sans);-webkit-font-smoothing:antialiased}
a{color:inherit;text-underline-offset:3px;text-decoration-color:var(--line)}
a:hover{text-decoration-color:currentColor}
code,pre,time{font-family:var(--mono);font-size:.86em}
main,.bar,footer{max-width:1060px;margin:0 auto;padding-inline:28px}
.bar{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-block:18px;border-bottom:1px solid var(--line);font-size:13px;color:var(--soft);letter-spacing:.02em}
.bar-name{text-transform:uppercase;letter-spacing:.14em;font-size:11.5px}
.bar-name b{color:var(--ink);font-weight:600;margin-left:10px}
.bar-meta{display:flex;gap:16px;align-items:baseline;flex-wrap:wrap}
section{padding-block:44px 8px}
h1{font:400 clamp(38px,6.2vw,68px)/1.02 var(--serif);letter-spacing:-.025em;margin:6px 0 18px}
h2{font:500 30px/1.15 var(--serif);letter-spacing:-.015em;margin:0 0 6px}
h3{font:600 16px/1.3 var(--sans);margin:0}
.sub{color:var(--soft);margin:0 0 22px;max-width:68ch}
.quiet{color:var(--soft);font-size:13px;margin:0}
.hero{display:grid;grid-template-columns:auto 1fr;gap:34px;align-items:start;padding-top:52px}
.kicker{margin:10px 0 6px;font:500 12px var(--mono);text-transform:uppercase;letter-spacing:.1em;color:var(--soft)}
.lede{font:400 21px/1.4 var(--serif);margin:0 0 12px;max-width:44ch}
.who{color:var(--soft);margin:0;max-width:62ch}
.why{margin:0 0 12px;padding:12px 16px;border-left:3px solid var(--bad);background:var(--bad-wash);max-width:62ch;border-radius:0 8px 8px 0}
.who strong{color:var(--bad);font-weight:600}
.stamp{width:132px;height:132px;border:3px solid var(--accent);border-radius:50%;color:var(--accent);display:grid;place-content:center;text-align:center;transform:rotate(-8deg);margin-top:6px;outline:1px solid var(--accent);outline-offset:5px}
.stamp span{font:500 34px/1 var(--serif);text-transform:uppercase;letter-spacing:.06em}
.stamp small{font:500 10.5px var(--mono);letter-spacing:.06em;text-transform:uppercase;margin-top:6px}
.src{display:inline-block;font:500 10px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;padding:4px 6px 3px;border:1px solid var(--line);border-radius:4px;color:var(--soft);vertical-align:middle;white-space:nowrap;cursor:help}
.src-agent{border-style:dashed}
.mark{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-content:center;font:600 13px/1 var(--sans)}
.mark-ok{background:var(--ok-wash);color:var(--ok)}
.mark-bad{background:var(--bad-wash);color:var(--bad)}
.mark-unknown{background:var(--unk-wash);color:var(--unk)}
.ledger{list-style:none;margin:40px 0 0;padding:0;border-top:1px solid var(--ink)}
.ledger a{display:grid;grid-template-columns:24px 1fr auto;gap:16px;align-items:center;padding:15px 4px;border-bottom:1px solid var(--line);text-decoration:none;font-size:17px}
.ledger a:hover{background:var(--card)}
.compare{display:grid;grid-template-columns:1fr auto 1fr;gap:28px;align-items:center}
.side{margin:0;padding:22px;border-radius:22px;background:var(--card);border:1px solid var(--line);display:grid;gap:14px;justify-items:center;text-align:center}
.side figcaption{display:flex;gap:12px;align-items:baseline;justify-content:center;flex-wrap:wrap}
.side b{font:500 26px/1 var(--serif)}
.side-before b{color:var(--bad)}
.side-after b{color:var(--ok)}
.side figcaption span,.side p{color:var(--soft);font-size:13.5px;margin:0}
.more{font-size:13px;color:var(--soft)}
.versus{display:grid;justify-items:center;gap:10px;font:500 10.5px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--soft)}
.versus i{width:1px;height:90px;background:var(--line)}
.phone{position:relative;display:block;width:100%;max-width:280px;border-radius:30px;overflow:hidden;border:6px solid #1b1a14;background:#000;box-shadow:0 0 0 1px var(--line)}
.phone img,.phone video{display:block;width:100%;height:100%;object-fit:cover}
.phone-empty{aspect-ratio:1/2.174;display:grid;place-content:center;color:var(--soft);background:var(--paper);border-style:dashed;border-width:2px;font-size:13px;padding:20px}
.ring{position:absolute;width:15%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);border:2.5px solid #ff4d2e;background:#ff4d2e2e;box-shadow:0 0 0 2px #ffffffb0}
.observe{display:grid;grid-template-columns:1.25fr 1fr;gap:20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px;display:grid;gap:10px;align-content:start}
.card header{display:flex;justify-content:space-between;align-items:center}
.tag{font:500 11px var(--mono);text-transform:uppercase;letter-spacing:.1em;color:var(--soft)}
.card h3{font:500 22px/1.2 var(--serif)}
.msg{margin:0}
.card-error .msg{font-family:var(--mono);font-size:14px}
.frames{margin:0;display:flex;gap:8px;flex-wrap:wrap;align-items:center;color:var(--soft);font-size:13px}
.frames i{font-style:normal}
.card dl{display:grid;grid-template-columns:repeat(4,auto);gap:6px 20px;margin:6px 0 4px;justify-content:start}
dt{font:500 10.5px var(--mono);text-transform:uppercase;letter-spacing:.08em;color:var(--soft)}
dd{margin:0;font-weight:500}
.big{font:400 92px/.85 var(--serif);margin:6px 0 0;letter-spacing:-.04em}
.card-ok{border-color:var(--ok)}.card-ok .big{color:var(--ok)}
.card-bad{border-color:var(--bad)}.card-bad .big{color:var(--bad)}
.card-unknown .big{color:var(--unk)}
.check{border-top:1px solid var(--ink);padding:22px 0 30px}
.check header{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.check h3{font:500 22px/1.2 var(--serif)}
.meta{margin-left:auto;font:400 12px var(--mono);color:var(--soft)}
.claim{display:grid;grid-template-columns:1fr 1fr;gap:10px 28px;margin:14px 0 4px}
.claim dd{font-weight:400}
.strip{list-style:none;margin:20px 0 0;padding:0 0 10px;display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x proximity}
.strip li{flex:none;width:160px;display:grid;gap:6px;align-content:start;scroll-snap-align:start}
.strip .phone{border-width:4px;border-radius:20px}
.step-n{display:flex;justify-content:space-between;font:500 12px var(--mono);margin-top:4px}
.step-n time{color:var(--soft)}
.step-rec{font:400 12px/1.35 var(--mono);color:var(--soft)}
.step-note{font-size:13.5px;line-height:1.35}
.loose{border-left:2px solid var(--line);padding:2px 0 2px 16px;margin:14px 0 0;max-width:74ch}
.loose p{margin:0 0 6px;color:var(--soft);font-size:14px}
.loose ol{margin:0;padding-left:20px;font-size:14px;line-height:1.5}
.links{display:flex;gap:10px 22px;flex-wrap:wrap;margin:14px 0 0;font-size:14px}
.said{border-left:2px solid var(--line);padding:2px 0 2px 16px;margin:0 0 20px;max-width:74ch}
.said h3{margin-bottom:6px}.said p{margin:0;color:var(--soft)}
.file{border:1px solid var(--line);border-radius:12px;background:var(--card);margin-top:10px;overflow:hidden}
.file summary,.report summary{cursor:pointer;padding:12px 16px;display:flex;gap:12px;align-items:center;font-size:14px}
.plus{color:var(--ok);font-family:var(--mono);font-size:13px}.minus{color:var(--bad);font-family:var(--mono);font-size:13px}
.file summary .plus{margin-left:auto}
pre{margin:0;padding:14px 16px;overflow-x:auto;font-size:12.5px;line-height:1.55;border-top:1px solid var(--line);white-space:pre}
pre span{display:block}
.d-add{background:var(--ok-wash)}.d-del{background:var(--bad-wash)}.d-hunk{color:var(--soft)}
.limits{display:grid;grid-template-columns:1fr 1fr;gap:40px}
.limits div:only-child{grid-column:1/-1}
.limits ul{margin:0;padding-left:20px;display:grid;gap:8px}
.report{border:1px solid var(--line);border-radius:12px;margin-top:20px;background:var(--card)}
.report pre{white-space:pre-wrap}
footer{margin-top:60px;padding-block:22px 46px;border-top:1px solid var(--line);color:var(--soft);font-size:12.5px;display:grid;gap:12px}
.key{display:flex;gap:8px 18px;flex-wrap:wrap;line-height:2}
@media (max-width:760px){
  main,.bar,footer{padding-inline:18px}
  .hero{grid-template-columns:1fr;gap:16px;padding-top:30px}
  .stamp{width:104px;height:104px}.stamp span{font-size:27px}.stamp small{font-size:8.5px;letter-spacing:.04em}
  .ledger a{grid-template-columns:24px 1fr;font-size:16px}.ledger .src{grid-column:2;justify-self:start}
  .compare{grid-template-columns:1fr 1fr;gap:12px}.versus{display:none}.side{padding:12px;border-radius:16px}.side b{font-size:21px}
  .phone{border-width:4px;border-radius:20px}
  .observe,.limits,.claim{grid-template-columns:1fr}.card dl{grid-template-columns:repeat(2,auto)}
  .meta{margin-left:0;width:100%}
}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;

// ---------- the pull request block ----------

export function describe(b, url) {
  const pass = b.verdict === 'PASS';
  const main = b.checks.find(c => c.repeatsFailure) ?? b.checks[0];
  const before = b.before?.steps?.length ? b.before : null;
  const same = main?.session.steps?.[Math.min((before?.steps.length ?? 2) - 1, (main?.session.steps?.length ?? 1) - 1)];
  const cell = (image, label) => image ? `<img src="${url}/${image}" width="240" alt="${label}">` : '_no recording_';
  const beforeImage = before?.gif || before?.steps.at(-1)?.image;
  const afterImage = main?.session.gif || same?.image;
  const a = b.after;
  const observe = !a ? '' : a.status === 'clear' ? `Expo Observe got ${a.other.reduce((s, o) => s + o.count, 0)} events from the fixed build, and 0 of this error.`
    : a.status === 'seen' ? `Expo Observe still got this error ${a.errors} times from the fixed build.` : 'Expo Observe did not confirm it: no data from the fixed build arrived in time.';
  return [
    `## Proof from the simulator: ${b.verdict}`,
    '',
    `**[Open the proof page](${url})**: before and after, every step, what Observe says, and what was not checked.`,
    '',
    '| Before, on `main` | After, with this fix |',
    '|---|---|',
    `| ${cell(beforeImage, 'the failure on main')} | ${cell(afterImage, 'the same steps on the fixed build')} |`,
    '',
    ...b.checks.map(c => `- ${c.result === 'PASS' ? '✅' : '❌'} **${c.title.replace(/[|*_`<>\[\]]/g, '')}**`),
    ...(observe ? ['', observe] : []),
    '', `Not checked: ${b.notChecked.length + ALWAYS_UNCHECKED.length} things. The page lists them.`,
    '',
    pass ? 'A second agent ran this on Expo Simulators. It did not see the first agent\'s conclusion.'
      : `Do not merge this fix as it is.${b.failReason && b.checks.every(c => c.result === 'PASS') && b.after?.status !== 'seen' ? ` Why: ${b.failReason.replace(/[|*_`<>\[\]]/g, '')}` : ' The page says why.'}`,
  ].join('\n');
}

// ---------- command line ----------

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [command, dir, url] = process.argv.slice(2);
  if (!dir || !['gather', 'build', 'describe'].includes(command)) { console.error('usage: observe-proof.mjs gather|build|describe <dir> [url]'); process.exit(2); }
  if (command === 'gather') await gather(dir);
  else {
    const bundle = JSON.parse(readFileSync(join(dir, 'bundle.json'), 'utf8'));
    if (command === 'build') { mkdirSync(join(dir, 'site'), { recursive: true }); writeFileSync(join(dir, 'site', 'index.html'), render(bundle)); console.log(join(dir, 'site', 'index.html')); }
    else { if (!/^https:\/\/[a-z0-9.-]+\.expo\.app$/.test(url || '')) { console.error('describe needs the page url'); process.exit(2); } console.log(describe(bundle, url)); }
  }
}
