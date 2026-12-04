// expo wallet demo project, simulated users. each utc day can be reproduced independently.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { DEVICES, firstDay, releases } from './model';
import {
  logsPayload,
  metricsPayload,
  tracesPayload,
  send,
  type LogPoint,
  type SpanPoint,
} from './otlp';

const dayMs = 86400000;
const utcDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const yesterday = utcDate(Date.now() - dayMs);
const daily = process.argv.includes('--daily');
const live = process.argv.includes('--send');
const value = (name: string) =>
  process.argv.find((v) => v.startsWith(name + '='))?.split('=')[1];
const start = daily ? yesterday : (value('--from') ?? firstDay);
const end = daily ? yesterday : (value('--through') ?? yesterday);
const valid = (date: string) =>
  Number.isFinite(Date.parse(date)) &&
  /^\d{4}-\d\d-\d\d$/.test(date) &&
  utcDate(Date.parse(date)) === date;
if (
  !valid(start) ||
  !valid(end) ||
  start < firstDay ||
  end > yesterday ||
  start > end
) {
  throw Error('Choose completed UTC dates on or after ' + firstDay);
}
const id = (value: string) =>
  createHash('sha256')
    .update('expowallet:' + value)
    .digest('hex');
const uuid = (value: string) => {
  const h = id(value);
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    '4' + h.slice(13, 16),
    '8' + h.slice(17, 20),
    h.slice(20, 32),
  ].join('-');
};
const weights = DEVICES.reduce((n, d) => n + d.weight, 0);
if (live) mkdirSync('out', { recursive: true });
const counts = {
  sessions: 0,
  transfers: 0,
  completed: 0,
  timeouts: 0,
  rejected: 0,
  crashes: 0,
  outage: 0,
};
for (let day = Date.parse(start); day <= Date.parse(end); day += dayMs) {
  const date = utcDate(day);
  const checkpoint = 'out/' + date + '.sent';
  if (live && existsSync(checkpoint)) continue;
  const release = releases.filter((r) => r.date <= date).at(-1)!;
  for (let batch = 0; batch < 12; batch++) {
    const metrics = [],
      logs = [],
      traces = [];
    for (let index = batch * 12; index < (batch + 1) * 12; index++) {
      const sessionId = uuid(date + '/' + index);
      const rand = (key: string) =>
        parseInt(id(sessionId + key).slice(0, 8), 16) / 2 ** 32;
      let weight = rand('device') * weights;
      const device = DEVICES.find((d) => (weight -= d.weight) < 0)!;
      const install = {
        platform: device.platform,
        osName: device.osName,
        deviceModel: device.id,
        deviceName: device.name,
        osVersion: device.osVersions[0],
        language: 'en-CA',
        easClientId: uuid(index + device.id),
      };
      const at = day + index * 600000 + Math.floor(rand('jitter') * 120000);
      const regression = release.buildNumber === '11';
      const tti = (device.tti / 1000) * (0.8 + rand('tti') * 0.4);
      const route = ['/transfer', '/markets', '/card', '/goal', '/activity'][
        index % 5
      ];
      const points: LogPoint[] = [];
      const spans: SpanPoint[] = [];
      const log = (
        name: string,
        offset: number,
        severity: LogPoint['severity'] = 'INFO',
        attributes?: LogPoint['attributes'],
      ) =>
        points.push({ name, at: at + offset, sessionId, severity, attributes });
      const error = (message: string, fn: string, elapsed: number) =>
        log('js.exception', elapsed, 'ERROR', {
          'exception.type': 'Error',
          'exception.message': message,
          'exception.stacktrace':
            'Error: ' + message + '\n    at ' + fn + ' (main.jsbundle:1:2417)',
          'expo.error.source': 'reportError',
          'expo.error.is_fatal': false,
        });
      counts.sessions++;
      if (route === '/transfer') {
        counts.transfers++;
        log('transfer.started', 1000);
        if (regression && rand('slow') < 0.45) {
          error('Transfer authorization timed out', 'authorizeTransfer', 6000);
          counts.timeouts++;
        } else {
          log('transfer.completed', 1400);
          counts.completed++;
        }
      } else if (route === '/card') {
        log('card.freeze_requested', 1000);
        if (regression && device.platform === 'ios' && rand('crash') < 0.08) {
          log('native.exception', 1100, 'FATAL', {
            'exception.type': 'SIGABRT',
            'exception.message': 'Card renderer aborted',
            'exception.stacktrace':
              'Expo Wallet CardRenderer.draw\nUIKitCore UIView.drawRect',
            'expo.error.source': 'nativeCrash',
            'expo.error.is_fatal': true,
            'expo.crash.signal': 'SIGABRT',
          });
          counts.crashes++;
        } else if (rand('issuer') < 0.18) {
          error('Issuer rejected card freeze', 'change', 1720);
          counts.rejected++;
        }
      } else if (route === '/markets') {
        log('markets.viewed', 1000);
        const outage =
          date === '2026-11-23' && new Date(at).getUTCHours() >= 18;
        if (outage) counts.outage++;
        spans.push({
          sessionId,
          traceId: id(sessionId).slice(0, 32),
          spanId: id(sessionId + 'get').slice(0, 16),
          kind: 3,
          name: 'GET',
          start: at + 1100,
          end: at + (outage ? 4100 : 1330),
          status: { code: outage ? 2 : 1 },
          attributes: {
            'http.request.method': 'GET',
            'server.address': 'query1.finance.yahoo.com',
            'url.full':
              'https://query1.finance.yahoo.com/v8/finance/chart/AAPL',
            'http.response.status_code': outage ? 503 : 200,
          },
        });
      }
      metrics.push(
        ...metricsPayload(install, release, [
          {
            sessionId,
            at,
            seconds: tti,
            route: '/',
            name: 'expo.app_startup.tti',
          },
          {
            sessionId,
            at: at + 600,
            seconds: tti * 0.7,
            route,
            name: 'expo.navigation.tti',
          },
        ]).resourceMetrics,
      );
      if (points.length)
        logs.push(...logsPayload(install, release, points).resourceLogs);
      if (spans.length)
        traces.push(...tracesPayload(install, release, spans).resourceSpans);
    }
    if (live) {
      for (const [kind, body] of [
        ['metrics', { resourceMetrics: metrics }],
        ['logs', { resourceLogs: logs }],
        ['traces', { resourceSpans: traces }],
      ] as const) {
        const receipt = 'out/' + date + '-' + batch + '-' + kind + '.sent';
        if (existsSync(receipt) || Object.values(body)[0].length === 0)
          continue;
        const result = await send(kind, body);
        if (result.status !== 200 || result.body.includes('rejected'))
          throw Error(
            'Delivery incomplete: ' + date + ' ' + kind + ' ' + result.status,
          );
        writeFileSync(receipt, date);
      }
    }
  }
  if (live) writeFileSync(checkpoint, date);
}
console.log(
  JSON.stringify({
    label: 'demo project, simulated users',
    start,
    end,
    live,
    ...counts,
  }),
);
