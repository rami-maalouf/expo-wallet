// run with an ios simulator build installed in an eas appium session:
// eas simulator:exec node scripts/appium-smoke.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { remote } from 'webdriverio';

const { ios, scheme } = createRequire(import.meta.url)('../app.json').expo;
const { APPIUM_URL, APPIUM_CAPS } = process.env;
if (!APPIUM_URL || !APPIUM_CAPS) {
  throw new Error('Run through eas simulator:exec to load APPIUM_URL and APPIUM_CAPS.');
}
const endpoint = new URL(APPIUM_URL);
const directory = process.env.APPIUM_OUT_DIR || 'appium-artifacts';
mkdirSync(directory, { recursive: true });
const driver = await remote({
  protocol: endpoint.protocol.slice(0, -1),
  hostname: endpoint.hostname,
  port: Number(endpoint.port) || (endpoint.protocol === 'https:' ? 443 : 80),
  path: endpoint.pathname,
  logLevel: 'warn',
  connectionRetryTimeout: 180_000,
  capabilities: { ...JSON.parse(APPIUM_CAPS), 'appium:bundleId': ios.bundleIdentifier, 'appium:noReset': true },
});

const navigate = (path) => driver.execute('mobile: deepLink', { url: `${scheme}:///${path}`, bundleId: ios.bundleIdentifier });
const steps = [
  { screen: 'account', enter: () => navigate(''), selector: '~open-card' },
  { screen: 'card', enter: async () => (await driver.$('~open-card')).click(), selector: '~card-action' },
  { screen: 'admin', enter: () => navigate('admin'), selector: '~Installation' },
];
const report = { session: process.env.EAS_SIMULATOR_SESSION_ID, bundleId: ios.bundleIdentifier, steps: [] };

try {
  for (const step of steps) {
    const screenshot = `${step.screen}.png`;
    const started = Date.now();
    try {
      await step.enter();
      await (await driver.$(step.selector)).waitForDisplayed({ timeout: 30_000 });
      await driver.saveScreenshot(join(directory, screenshot));
      report.steps.push({ screen: step.screen, status: 'PASS', screenshot, ms: Date.now() - started });
    } catch (error) {
      await driver.saveScreenshot(join(directory, screenshot)).catch(() => {});
      report.steps.push({ screen: step.screen, status: 'FAIL', screenshot, error: String(error), ms: Date.now() - started });
      throw error;
    }
  }
} finally {
  await driver.deleteSession().catch(() => {});
  writeFileSync(join(directory, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  writeFileSync(join(directory, 'report.md'), ['# iOS smoke test', '',
    ...report.steps.map((step) => `- ${step.screen}: ${step.status} (${step.ms} ms). [Screenshot](${step.screenshot})`), ''].join('\n'));
}
