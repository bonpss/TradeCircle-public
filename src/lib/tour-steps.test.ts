import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { TOUR_STEPS } from "@/lib/tour-steps";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry) && !entry.endsWith(".test.ts") ? [path] : [];
  });
}

const sources = sourceFiles(join(process.cwd(), "src"))
  .filter((path) => !path.endsWith("tour-steps.ts"))
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");

test("every tour step targets a data-tour attribute that still exists", () => {
  for (const step of TOUR_STEPS) {
    if (step.target == null) continue;
    assert.ok(
      sources.includes(`data-tour="${step.target}"`),
      `step "${step.title}" targets data-tour="${step.target}", which no component renders anymore`,
    );
  }
});

test("the tour stays short", () => {
  assert.ok(TOUR_STEPS.length <= 20, `${TOUR_STEPS.length} steps`);
});
