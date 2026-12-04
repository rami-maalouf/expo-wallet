import { parseArgs } from 'node:util';
import { environmentFor, publish, readConfig, saveIndex } from './update-tools.mjs';

const { values } = parseArgs({ options: {
  channel: { type: 'string', default: 'preview' }, environment: { type: 'string' },
  message: { type: 'string', default: 'Critical update' },
} });
const previous = readConfig().expo.extra.criticalIndex;
if (!Number.isSafeInteger(previous) || previous < 0) throw new Error('Expected a nonnegative criticalIndex.');
saveIndex(previous + 1);
try {
  publish(values.channel, values.environment ?? environmentFor(values.channel), values.message);
} catch (error) {
  if (readConfig().expo.extra.criticalIndex === previous + 1) saveIndex(previous);
  throw error;
}
console.log(`Published critical index ${previous + 1}. Commit app.json to keep this release baseline.`);
