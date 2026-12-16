import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, unlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkMigrationUse } from "./protect-committed-migrations.mjs";

const root = mkdtempSync(path.join(os.tmpdir(), "migration-hook-"));
const migration = "backend/migrations/001_initial.sql";
const fresh = "backend/migrations/002_next.sql";
function git(...args) {
  const result = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
}
after(() => {
  assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep));
  rmSync(root, { recursive: true, force: true });
});
git("init");
mkdirSync(path.join(root, "backend/migrations"), { recursive: true });
writeFileSync(path.join(root, migration), "SELECT 1;\n");
git("add", ".");
git("-c", "user.name=Hook Test", "-c", "user.email=hook@example.invalid", "-c", "commit.gpgsign=false", "commit", "-m", "test fixture");
writeFileSync(path.join(root, fresh), "SELECT 2;\n");
git("add", fresh);
// Protection must survive deletion from both the working tree and the index.
unlinkSync(path.join(root, migration));
git("add", "-u");

function event(tool_name, tool_input, cwd = root) {
  return { hook_event_name: "PreToolUse", tool_name, tool_input, cwd };
}
const blocked = [
  ["patch update", event("apply_patch", { command: `*** Begin Patch\n*** Update File: ${migration}\n*** End Patch` })],
  ["patch delete", event("apply_patch", { command: `*** Delete File: ${migration}` })],
  ["patch rename source", event("apply_patch", { command: `*** Update File: ${migration}\n*** Move to: moved.sql` })],
  ["patch rename destination", event("apply_patch", { command: `*** Update File: ${fresh}\n*** Move to: ${migration}` })],
  ["absolute path", event("Write", { file_path: path.join(root, migration) })],
  ["normalized path", event("Edit", { file_path: "backend/../backend/migrations/001_initial.sql" })],
  ["subdirectory", event("MultiEdit", { file_path: "migrations/001_initial.sql" }, path.join(root, "backend"))],
  ["shell delete", event("Bash", { command: `rm '${migration}'` })],
  ["shell directory delete", event("Bash", { command: "rm -rf backend" })],
  ["shell glob", event("Bash", { command: "rm backend/migrations/001*.sql" })],
  ["shell redirect", event("Bash", { command: `echo changed > ${migration}` })],
  ["PowerShell delete", event("Bash", { command: "Remove-Item -LiteralPath 'backend\\migrations' -Recurse" })],
  ["PowerShell overwrite", event("Bash", { command: `Set-Content '${migration}' 'changed'` })],
  ["shell rename", event("Bash", { command: `mv ${migration} moved.sql` })],
  ["shell subdirectory", event("Bash", { cmd: "rm migrations/001_initial.sql", workdir: path.join(root, "backend") })],
];
for (const [name, input] of blocked) {
  test(`blocks ${name}`, () => assert.throws(() => checkMigrationUse(input, root), /Committed migrations/));
}
const allowed = [
  ["staged new migration", event("Edit", { file_path: fresh })],
  ["new patch", event("apply_patch", { command: `*** Add File: ${fresh}\n+SELECT 2;` })],
  ["unrelated edit", event("Write", { file_path: "backend/main.go" })],
  ["read migration", event("Bash", { command: `cat ${migration}` })],
  ["PowerShell read", event("Bash", { command: `Get-Content '${migration}'` })],
  ["git diff", event("Bash", { command: `git diff -- ${migration}` })],
  ["shell new migration", event("Bash", { command: `echo next > ${fresh}` })],
  ["other event", { ...event("Write", { file_path: migration }), hook_event_name: "PostToolUse" }],
];
for (const [name, input] of allowed) {
  test(`allows ${name}`, () => assert.doesNotThrow(() => checkMigrationUse(input, root)));
}
test("malformed stdin fails closed", () => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./protect-committed-migrations.mjs", import.meta.url))], {
    input: "not json", encoding: "utf8", windowsHide: true,
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Migration protection blocked/);
});
