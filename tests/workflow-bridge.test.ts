import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");

function script(name: string, args: string[], env: Record<string, string> = {}) {
  return execFileSync("bash", [`scripts/agent/${name}.sh`, ...args], {
    cwd: root,
    encoding: "utf8",
    env: { PATH: process.env.PATH, NODE_ENV: "test", DRY_RUN: "1", ...env },
  });
}

test("a reviewer can request iOS verification without asking the bot to change code", () => {
  const parsed = script("parse-bot-comment", ["@expo-bot review verify the retry", "pr"]);
  expect(parsed).toContain("mode=review\n");
  expect(parsed).toContain("instruction=verify the retry\n");
  expect(script("parse-bot-comment", ["@expo-bottle review", "pr"])).toContain("mode=none\n");
});

test.each([
  ["review", "expo-bot-verify", ""],
  ["preview", "pr-live-preview", "iPhone 16 Pro for 15"],
  ["issue", "expo-bot-issue", ""],
])("%s dispatch agrees with the inputs declared by its EAS workflow", async (mode, workflow, instruction) => {
  const output = script("dispatch", [], {
    MODE: mode, ISSUE_NUMBER: "17", ACTOR: "reviewer", BASE_BRANCH: "main", INSTRUCTION: instruction,
  });
  const file = `.eas/workflows/${workflow}.yml`;
  const command = output.split("\n").find(line => line.includes(`workflow:run ${file} `));
  expect(command).toBeDefined();
  const recipe = Bun.YAML.parse(await Bun.file(resolve(root, file)).text()) as {
    on: { workflow_dispatch: { inputs: Record<string, unknown> } };
  };
  const inputs = recipe.on.workflow_dispatch.inputs;
  const supplied = [...command!.matchAll(/--input (\w+)=/g)].map(match => match[1]);
  for (const name of supplied) expect(Object.hasOwn(inputs, name)).toBe(true);
  if (mode === "preview") {
    expect(command).toContain("platform=ios");
    expect(command).toContain("duration_minutes=15");
  } else {
    expect(command).toContain(mode === "issue" ? "issue_number=17" : "pr_number=17");
  }
});
