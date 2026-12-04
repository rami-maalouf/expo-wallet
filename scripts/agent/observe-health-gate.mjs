import { readFileSync } from "node:fs";
const { versions } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const pair = versions
  .filter(
    (row) => row.platform === "IOS" && /^\d+\.\d+\.\d+$/.test(row.appVersion),
  )
  .sort((a, b) =>
    b.appVersion.localeCompare(a.appVersion, "en", { numeric: true }),
  )
  .slice(0, 2);
const [latest, previous] = pair.map(
  (row) => row.metrics["expo.app_startup.tti"],
);
const comparable =
  pair.length === 2 &&
  [latest, previous].every(
    (metric) =>
      Number.isFinite(metric?.median) &&
      metric.median > 0 &&
      metric.eventCount >= 30,
  );
const decision = !comparable
  ? "insufficient"
  : latest.median > previous.median * 1.2
    ? "regressed"
    : "pass";
console.log(
  JSON.stringify(
    { decision, versions: pair.map((row) => row.appVersion), latest, previous },
    null,
    2,
  ),
);
