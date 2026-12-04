import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

export const root = new URL('../', import.meta.url);
const appFile = new URL('app.json', root);
export const readConfig = () => JSON.parse(readFileSync(appFile, 'utf8'));
export function saveIndex(index) {
  const config = readConfig();
  config.expo.extra.criticalIndex = index;
  writeFileSync(appFile, JSON.stringify(config, null, 2) + '\n');
}

export function eas(args) {
  execFileSync('eas', [...args, '--platform', 'ios', '--non-interactive'], { cwd: root, stdio: 'inherit' });
}

export function publish(channel, environment, message) {
  eas(['update', '--channel', channel, '--environment', environment, '--message', message]);
}

export function environmentFor(channel) {
  return ['development', 'production'].includes(channel) ? channel : 'preview';
}
