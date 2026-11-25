import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { eas, environmentFor, publish, readConfig, root, saveIndex } from './update-tools.mjs';

const { values } = parseArgs({ options: {
  channel: { type: 'string' }, all: { type: 'boolean' }, publish: { type: 'boolean' },
  environment: { type: 'string' }, message: { type: 'string' }, 'runtime-version': { type: 'string' },
} });
if (values.all && values.channel) throw new Error('Choose --channel or --all.');
const channels = values.all ? ['preview', 'production'] : [values.channel ?? 'preview'];
const committed = JSON.parse(execFileSync('git', ['show', 'HEAD:app.json'], { cwd: root, encoding: 'utf8' }));
const baseline = committed.expo.extra?.criticalIndex ?? 0;
const previous = readConfig().expo.extra.criticalIndex;
const config = JSON.parse(execFileSync('bun', ['run', 'expo', 'config', '--json'], { cwd: root, encoding: 'utf8' }));
const runtime = values['runtime-version'] ?? config.runtimeVersion;
if (!values.publish && typeof runtime !== 'string') throw new Error('Pass --runtime-version for this build.');

if (values.publish && previous !== baseline) saveIndex(baseline);
try {
  for (const channel of channels) {
    if (values.publish) {
      publish(channel, values.environment ?? environmentFor(channel), values.message ?? 'Demo baseline');
    } else {
      eas(['update:roll-back-to-embedded', '--channel', channel, '--runtime-version', runtime,
        '--message', values.message ?? 'Demo reset']);
    }
    console.log(`Reset requested for iOS channel ${channel}.`);
  }
} catch (error) {
  if (values.publish && readConfig().expo.extra.criticalIndex === baseline) saveIndex(previous);
  throw error;
}
if (!values.publish && previous !== baseline) saveIndex(baseline);
