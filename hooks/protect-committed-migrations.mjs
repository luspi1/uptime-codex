import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repository = fileURLToPath(new URL("../", import.meta.url));

function git(root, args) {
  const result = spawnSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 5_000,
  });
  if (result.status !== 0) {
    throw new Error(result.error?.message ?? result.stderr.trim());
  }
  return result.stdout;
}

function canonical(file) {
  // Resolve existing ancestors too: deleted files and new destinations may not exist.
  try {
    return realpathSync(file);
  } catch {
    const parent = path.dirname(file);
    return parent === file ? file : path.join(canonical(parent), path.basename(file));
  }
}

function comparable(file) {
  const normalized = canonical(file).replaceAll("\\", "/");
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

export function checkMigrationUse(event, root = repository) {
  if (event.hook_event_name !== "PreToolUse") return;
  const input = event.tool_input ?? {};
  const cwd = input.workdir ?? event.cwd ?? root;
  // HEAD, rather than the index, keeps staged deletions protected and new files editable.
  const migrations = git(root, ["ls-tree", "-r", "--name-only", "-z", "HEAD"])
    .split("\0")
    .filter((file) => /(^|\/)migrations\//i.test(file));
  if (migrations.length === 0) return;

  const protectedPaths = migrations.map((file) => comparable(path.resolve(root, file)));
  const blocked = new Set();
  function inspect(file, directory = false) {
    const target = comparable(path.resolve(cwd, file.replaceAll("\\", "/")));
    protectedPaths.forEach((protectedPath, index) => {
      if (target === protectedPath || (directory && protectedPath.startsWith(`${target}/`))) {
        blocked.add(migrations[index]);
      }
    });
  }

  if (["apply_patch", "Edit", "Write", "MultiEdit"].includes(event.tool_name)) {
    if (input.file_path) inspect(input.file_path);
    if (input.path) inspect(input.path);
    const patch = typeof input === "string" ? input : input.command ?? input.patch ?? "";
    for (const match of patch.matchAll(/^\*\*\* (?:Update File|Delete File|Add File|Move to): (.+)\r?$/gm)) {
      inspect(match[1].trim());
    }
  } else if (["Bash", "exec_command"].includes(event.tool_name)) {
    const command = input.command ?? input.cmd ?? "";
    // Shell code is not a structured file operation. Check common mutations conservatively;
    // scripts and dynamically computed paths cannot be reliably inferred from command text.
    const mutation = /(?:\b(?:rm|rmdir|unlink|mv|cp|tee|sed|perl|python\d*|node|truncate|touch|install|dd|del|erase|rd|move|copy|ren|rename|remove-item|set-content|add-content|out-file|clear-content|move-item|copy-item|rename-item)\b|\bgit\s+(?:rm|mv|restore|checkout|reset|clean|apply)\b|>{1,2})/i;
    if (!mutation.test(command)) return;

    const tokens = command.match(/"[^"]*"|'[^']*'|[^\s;|&<>]+/g) ?? [];
    for (const token of tokens) {
      const value = token.replace(/^["']|["']$/g, "");
      // Check the ancestor of a glob, e.g. rm -r backend/migrations/*.sql.
      const wildcard = value.search(/[*?\[]/);
      const prefix = wildcard === -1 ? value : value.slice(0, wildcard);
      const candidate = wildcard === -1 || prefix.endsWith("/") || prefix.endsWith("\\")
        ? prefix
        : path.dirname(prefix);
      if (candidate) inspect(candidate, true);
    }
    const normalized = command.replaceAll("\\", "/");
    migrations.forEach((file) => {
      if (normalized.includes(file) || normalized.includes(path.posix.basename(file))) {
        blocked.add(file);
      }
    });
  }

  if (blocked.size > 0) {
    throw new Error(`Committed migrations cannot be edited, deleted, or renamed: ${[...blocked].join(", ")}. Create a new migration instead.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    checkMigrationUse(JSON.parse(readFileSync(0, "utf8")));
  } catch (error) {
    console.error(`Migration protection blocked the tool: ${error.message}`);
    process.exitCode = 2;
  }
}
