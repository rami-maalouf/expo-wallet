// builds OTLP JSON payloads in the same shape expo-observe sends, and posts them to Expo Observe.
// shapes come from expo-observe 58.0.19 (OpenTelemetry.kt / OpenTelemetry.swift) and
// expo/universe server/www/src/middleware/easObserveRoutes.ts.

import { createHash } from "node:crypto";

import appConfig from "../../../app.json";

export const PROJECT_ID = process.env.EXPO_WALLET_PROJECT_ID;
if (process.argv.includes("--send") && PROJECT_ID !== appConfig.expo.extra.eas.projectId) throw new Error("sending requires the Expo Wallet demo project id");
const BASE = `https://o.expo.dev/${PROJECT_ID}`;

type AnyValue =
  | { stringValue: string }
  | { boolValue: boolean }
  | { intValue: number }
  | { doubleValue: number };
export type Attr = { key: string; value: AnyValue };

export function attr(key: string, v: string | number | boolean): Attr {
  if (typeof v === "boolean") return { key, value: { boolValue: v } };
  if (typeof v === "number") return Number.isInteger(v) ? { key, value: { intValue: v } } : { key, value: { doubleValue: v } };
  return { key, value: { stringValue: v } };
}
export const attrs = (o: Record<string, string | number | boolean | undefined | null>): Attr[] =>
  Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => attr(k, v as string | number | boolean));

export const nanos = (d: Date | number): string => (BigInt(typeof d === "number" ? Math.round(d) : d.getTime()) * 1_000_000n).toString();

// one install on one release. maps to the OTLP resource.
export type Install = {
  easClientId: string;
  platform: "ios" | "android";
  osName: "iOS" | "iPadOS" | "Android";
  osVersion: string;
  deviceModel: string; // identifier, for example iPhone17,1 or SM-A146U
  deviceName: string; // marketing name
  language: string;
};
export type Release = {
  appVersion: string;
  buildNumber: string;
  easBuildId?: string;
  updateId?: string;
  channel?: string;
};

export const APP = { name: appConfig.expo.name, identifier: appConfig.expo.ios.bundleIdentifier, sdk: "58.0.0", rn: "0.88.1", client: "58.0.19" };

export function resource(i: Install, r: Release): { attributes: Attr[] } {
  return {
    attributes: attrs({
      "service.name": APP.identifier,
      "os.type": i.platform === "ios" ? "darwin" : "linux",
      "telemetry.sdk.name": "expo-observe",
      "telemetry.sdk.language": i.platform === "ios" ? "swift" : "kotlin",
      "telemetry.sdk.version": APP.client,
      "expo.sdk.version": APP.sdk,
      "expo.react_native.version": APP.rn,
      "expo.eas_client.id": i.easClientId,
      "service.version": r.appVersion,
      "os.name": i.osName,
      "os.version": i.osVersion,
      "device.model.name": i.deviceName,
      "device.model.identifier": i.deviceModel,
      "browser.language": i.language,
      "expo.app.name": APP.name,
      "expo.app.build_number": r.buildNumber,
      "expo.app.update_id": r.updateId,
      "expo.app.updates.id": r.updateId,
      "expo.app.updates.channel": r.updateId ? r.channel ?? "production" : undefined,
      "expo.app.updates.runtime_version": r.updateId ? r.appVersion : undefined,
      "expo.environment": "simulated",
      "demo.description": "demo project, simulated users",
      "expo.eas_build.id": r.easBuildId,
    }),
  };
}

// ---- metrics

export type MetricPoint = {
  name: string; // expo.app_startup.tti, expo.navigation.tti, expo.updates.download_time, ...
  seconds: number;
  at: Date | number;
  sessionId: string;
  route?: string;
  customParams?: Record<string, unknown>;
};
export function metricsPayload(i: Install, r: Release, points: MetricPoint[]) {
  return {
    resourceMetrics: [
      {
        resource: resource(i, r),
        scopeMetrics: [
          {
            scope: { name: "expo-observe", version: APP.client },
            metrics: points.map((p) => ({
              name: p.name,
              unit: "s",
              gauge: {
                dataPoints: [
                  {
                    timeUnixNano: nanos(p.at),
                    asDouble: Math.round(p.seconds * 1000) / 1000,
                    attributes: attrs({
                      "session.id": p.sessionId,
                      "expo.route_name": p.route,
                      "expo.custom_params": p.customParams ? JSON.stringify(p.customParams) : undefined,
                    }),
                  },
                ],
              },
            })),
          },
        ],
        schemaUrl: "https://opentelemetry.io/schemas/1.27.0",
      },
    ],
  };
}

// ---- logs (custom events, errors, crashes)

export type LogPoint = {
  name: string; // event name, "js.exception" or "native.exception"
  at: Date | number;
  sessionId: string;
  severity: "INFO" | "WARN" | "ERROR" | "FATAL";
  attributes?: Record<string, string | number | boolean | undefined>;
  body?: string;
};
function eventId(log: LogPoint) {
  const hash = createHash("sha256").update(JSON.stringify([log.sessionId, log.name, log.at])).digest("hex");
  return [hash.slice(0,8), hash.slice(8,12), "4"+hash.slice(13,16), "8"+hash.slice(17,20), hash.slice(20,32)].join("-");
}

const SEVERITY = { INFO: 9, WARN: 13, ERROR: 17, FATAL: 21 } as const;
export function logsPayload(i: Install, r: Release, logs: LogPoint[]) {
  return {
    resourceLogs: [
      {
        resource: resource(i, r),
        scopeLogs: [
          {
            scope: { name: "expo-observe", version: APP.client },
            logRecords: logs.map((l) => ({
              timeUnixNano: nanos(l.at),
              observedTimeUnixNano: nanos(l.at),
              severityNumber: SEVERITY[l.severity],
              severityText: l.severity,
              body: { stringValue: l.body ?? "" },
              attributes: attrs({
                "event.name": l.name,
                "session.id": l.sessionId,
                "log.record.uid": eventId(l),
                ...(l.attributes ?? {}),
              }),
            })),
          },
        ],
        schemaUrl: "https://opentelemetry.io/schemas/1.27.0",
      },
    ],
  };
}

// ---- traces (custom spans and network spans)

export type SpanPoint = {
  traceId: string; // 32 hex
  spanId: string; // 16 hex
  parentSpanId?: string;
  name: string;
  kind: 1 | 3; // 1 internal, 3 client
  start: Date | number;
  end: Date | number;
  sessionId: string;
  status?: { code: 0 | 1 | 2; message?: string };
  attributes?: Record<string, string | number | boolean | undefined>;
};
export const hex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
export function tracesPayload(i: Install, r: Release, spans: SpanPoint[]) {
  return {
    resourceSpans: [
      {
        resource: resource(i, r),
        scopeSpans: [
          {
            scope: { name: "expo-observe", version: APP.client },
            spans: spans.map((s) => ({
              traceId: s.traceId,
              spanId: s.spanId,
              ...(s.parentSpanId ? { parentSpanId: s.parentSpanId } : {}),
              name: s.name,
              kind: s.kind,
              startTimeUnixNano: nanos(s.start),
              endTimeUnixNano: nanos(s.end),
              status: s.status ?? { code: 0 },
              attributes: attrs({ "session.id": s.sessionId, ...(s.attributes ?? {}) }),
            })),
          },
        ],
        schemaUrl: "https://opentelemetry.io/schemas/1.27.0",
      },
    ],
  };
}

// ---- send

export type Kind = "metrics" | "logs" | "traces";
export async function send(kind: Kind, payload: unknown, tries = 4): Promise<{ status: number; body: string }> {
  const url = `${BASE}/v1/${kind}`;
  let last = { status: 0, body: "" };
  for (let t = 0; t < tries; t++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "observe-demo-generator" },
        body: JSON.stringify(payload),
      });
      last = { status: res.status, body: await res.text() };
      if (res.status < 500 && res.status !== 429) return last;
    } catch (e) {
      last = { status: 0, body: String(e) };
    }
    await new Promise((ok) => setTimeout(ok, 500 * 2 ** t));
  }
  return last;
}
