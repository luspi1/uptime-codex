import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function isCommit(command) {
  const tokens = command.match(/"[^"]*"|'[^']*'|[^\s;&|()]+|[;&|()]/g) ?? [];
  const optionsWithValue = new Set([
    "-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env",
  ]);

  return tokens.some((token, index) => {
    const executable = token.replace(/^["']|["']$/g, "");
    if (!/(^|[/\\])git(?:\.exe)?$/i.test(executable)) return false;

    for (let i = index + 1; i < tokens.length; i++) {
      const argument = tokens[i].replace(/^["']|["']$/g, "");
      if (optionsWithValue.has(argument)) {
        i++;
      } else if (!argument.startsWith("-")) {
        return argument === "commit";
      }
    }
    return false;
  });
}

try {
  const event = JSON.parse(readFileSync(0, "utf8"));
  const command = event.tool_input?.command ?? event.tool_input?.cmd ?? "";
  if (event.hook_event_name !== "PreToolUse" || !isCommit(command)) {
    process.exit(0);
  }

  const frontend = fileURLToPath(new URL("../../frontend/", import.meta.url));
  // Invoke ESLint with Node so Windows does not need a shell to execute npm.cmd.
  const result = spawnSync(process.execPath, ["node_modules/eslint/bin/eslint.js", "."], {
    cwd: frontend,
    encoding: "utf8",
    timeout: 110_000,
    windowsHide: true,
  });

  if (result.status !== 0) {
    console.error("Commit blocked: ESLint must pass. Install frontend dependencies with npm install if needed.");
    console.error(result.stdout, result.stderr, result.error?.message ?? "");
    process.exit(2);
  }
} catch (error) {
  console.error(`Commit check failed: ${error.message}`);
  process.exit(2);
}
