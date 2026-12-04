import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const MAX_FAILURE_OUTPUT_BYTES = 24 * 1024;

const CHECKS = {
  diff: {
    label: "Git whitespace check",
    command: "git",
    args: ["diff", "--check", "HEAD", "--"],
  },
  typecheck: {
    label: "TypeScript",
    command: "pnpm",
    args: ["typecheck"],
  },
  lint: {
    label: "ESLint",
    command: "pnpm",
    args: ["lint"],
  },
  graph: {
    label: "Module graph budget",
    command: "pnpm",
    args: ["-s", "audit:graph", "--check"],
  },
  testedWith: {
    label: "package.json#phis.testedWith against node_modules",
    command: "node",
    args: ["scripts/validate-tested-with.mjs"],
  },
  todos: {
    label: "TODOS.md wants against the catalog",
    command: "pnpm",
    args: ["-s", "todos:check"],
  },
  runtime: {
    label: "Runtime module contracts",
    command: "pnpm",
    args: ["runtime-modules:check"],
  },
  antd: {
    label: "Ant Design doctor",
    command: "pnpm",
    args: ["exec", "antd", "doctor"],
    /*
     * The antd CLI keeps a config and a cache under the user's home, and refuses to start without one.
     * The account verification runs as has none on purpose (its home is `/nonexistent`), so both live in
     * the repository's own cache instead. Only for this step: pnpm keeps reading its store from where it
     * always does, which a moved home would not.
     */
    env: {
      XDG_CONFIG_HOME: path.join(repositoryRoot, "node_modules/.cache/antd-cli/config"),
      XDG_CACHE_HOME: path.join(repositoryRoot, "node_modules/.cache/antd-cli/cache"),
    },
  },
  antdCss: {
    label: "Ant Design static structure (every style hook reached)",
    command: "pnpm",
    args: ["antd-css:check"],
  },
  package: {
    label: "Distribution package",
    command: "pnpm",
    args: ["build"],
  },
};

/*
 * `testedWith` is in every profile, the changed one included: what it compares can go stale without a
 * file of this repository changing -- an install in the workspace moves node_modules -- and it reads nine
 * manifests.
 */
const EXPLICIT_PROFILES = {
  docs: ["diff", "testedWith", "todos"],
  code: ["diff", "testedWith", "typecheck", "lint", "graph"],
  runtime: ["diff", "testedWith", "typecheck", "lint", "graph", "runtime"],
  antd: ["diff", "testedWith", "typecheck", "lint", "antd", "antdCss"],
  package: ["diff", "testedWith", "lint", "graph", "package"],
  all: ["diff", "testedWith", "lint", "graph", "runtime", "antd", "antdCss", "package"],
};

const requestedProfile = process.argv[2] ?? "changed";

if (requestedProfile === "--help" || requestedProfile === "help") {
  console.log(`Usage: pnpm verify [profile]

Profiles:
  changed  Select the smallest relevant check set from Git changes (default)
  docs     Whitespace check and TODOS.md wants against the catalog
  code     TypeScript, ESLint and the module graph budget
  runtime  Code checks plus Runtime module contract validation
  antd     Code checks plus Ant Design doctor and the static structure
  package  ESLint, the module graph budget and compiled distribution validation
  all      All checks

Every profile also checks package.json#phis.testedWith against what node_modules holds.

Successful verification stays silent. A failing tool prints only the captured output tail.`);
  process.exit(0);
}

let checkKeys;
if (requestedProfile === "changed") {
  checkKeys = await resolveChangedChecks();
} else {
  checkKeys = EXPLICIT_PROFILES[requestedProfile];
  if (!checkKeys) {
    console.error(
      `Unknown verification profile "${requestedProfile}". Run "pnpm verify help" for available profiles.`,
    );
    process.exit(2);
  }
}

for (const checkKey of checkKeys) {
  const check = CHECKS[checkKey];
  const result = await runCaptured(check.command, check.args, check.env);
  if (result.exitCode !== 0) {
    console.error(`Verification failed: ${check.label}`);
    console.error(`$ ${formatCommand(check.command, check.args)}`);
    if (result.output.trim()) {
      console.error(result.output.trimEnd());
    }
    process.exit(result.exitCode || 1);
  }
}

async function resolveChangedChecks() {
  const changedFiles = await readChangedFiles();
  const selectedChecks = new Set(["diff", "testedWith"]);

  if (changedFiles.length === 0) {
    return [...selectedChecks];
  }

  const hasCodeChange = changedFiles.some(isCodeRelevant);
  const hasPackageChange = changedFiles.some(isPackageRelevant);
  const hasRuntimeChange = changedFiles.some(isRuntimeRelevant);
  const hasAntdChange = await containsAntdRelevantChange(changedFiles);

  if (hasCodeChange) {
    selectedChecks.add("lint");
    // A source graph walk of ~3 s: any code change can pull a file into a package entry's graph.
    selectedChecks.add("graph");
    selectedChecks.add(hasPackageChange ? "package" : "typecheck");
  }
  if (hasRuntimeChange) {
    selectedChecks.add("runtime");
  } else if (changedFiles.includes("TODOS.md")) {
    // Runtime contracts run it too; alone, a TODOS.md edit still has its wants checked.
    selectedChecks.add("todos");
  }
  if (hasAntdChange) {
    selectedChecks.add("antd");
    selectedChecks.add("antdCss");
  }

  return [...selectedChecks];
}

async function readChangedFiles() {
  const tracked = await runCaptured("git", [
    "diff",
    "--name-only",
    "--diff-filter=ACMR",
    "HEAD",
    "--",
  ]);
  assertDiscoverySucceeded("tracked Git changes", tracked);

  const untracked = await runCaptured("git", [
    "ls-files",
    "--others",
    "--exclude-standard",
  ]);
  assertDiscoverySucceeded("untracked Git changes", untracked);

  return [...new Set([
    ...tracked.output.split("\n"),
    ...untracked.output.split("\n"),
  ].map((entry) => entry.trim()).filter(Boolean))];
}

function assertDiscoverySucceeded(label, result) {
  if (result.exitCode === 0) {
    return;
  }
  console.error(`Unable to inspect ${label}.`);
  if (result.output.trim()) {
    console.error(result.output.trimEnd());
  }
  process.exit(result.exitCode || 1);
}

function isCodeRelevant(file) {
  return (
    /\.(?:[cm]?[jt]sx?)$/u.test(file) ||
    file === "package.json" ||
    file.startsWith("tsconfig") ||
    file.startsWith("eslint.config.")
  );
}

function isPackageRelevant(file) {
  return (
    file === "package.json" ||
    file === "tsconfig.build.json" ||
    file === "index.js" ||
    file === "index.d.ts" ||
    /^scripts\/(?:clean|prepare|validate)-package-dist\.mjs$/u.test(file)
  );
}

function isRuntimeRelevant(file) {
  return (
    file.startsWith("plugins/runtime-modules/") ||
    file.startsWith("components/runtime/") ||
    file.startsWith("components/widgets/config/") ||
    file.startsWith("components/layouts/") ||
    file.startsWith("types/") ||
    file === "constants/cms-widget-types.ts"
  );
}

async function containsAntdRelevantChange(files) {
  if (
    files.some((file) =>
      file === "package.json" ||
      file === "next/config.mjs" ||
      file.startsWith("theme/") ||
      file.startsWith("components/root/"))
  ) {
    return true;
  }

  const sourceFiles = files.filter((file) => /\.(?:[cm]?[jt]sx?)$/u.test(file));
  const contents = await Promise.all(sourceFiles.map(async (file) => {
    try {
      return await readFile(path.join(repositoryRoot, file), "utf8");
    } catch {
      return "";
    }
  }));
  return contents.some((content) =>
    /(?:from\s+|import\s*\()["'](?:antd|@ant-design\/)/u.test(content));
}

/*
 * On Windows pnpm is `pnpm.cmd`, which Node starts only through a shell. The arguments are then read by
 * cmd.exe, so one that it interprets is refused here instead of being run as something else. Everywhere
 * else, and for every other command, nothing changes: no shell.
 */
const CMD_SPECIAL_CHARACTERS = /[\s^&|<>%"!()]/u;

function needsWindowsShell(command, args) {
  if (process.platform !== "win32" || command !== "pnpm") {
    return false;
  }
  const unsafe = args.find((argument) => CMD_SPECIAL_CHARACTERS.test(argument));
  if (unsafe !== undefined) {
    throw new Error(`Argument ${JSON.stringify(unsafe)} of "${command}" holds a character cmd.exe interprets.`);
  }
  return true;
}

function runCaptured(command, args, env = {}) {
  return new Promise((resolve, reject) => {
    const viaShell = needsWindowsShell(command, args);
    // Arguments were checked above, so the line holds nothing cmd.exe reads; passing args with a shell is deprecated.
    const child = spawn(viaShell ? [command, ...args].join(" ") : command, viaShell ? [] : args, {
      shell: viaShell,
      cwd: repositoryRoot,
      env: {
        ...process.env,
        ...env,
        FORCE_COLOR: "0",
        NO_COLOR: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const output = [];
    child.stdout.on("data", (chunk) => output.push(chunk));
    child.stderr.on("data", (chunk) => output.push(chunk));
    child.on("error", reject);
    child.on("close", (exitCode) => {
      const captured = Buffer.concat(output);
      const truncated = captured.length > MAX_FAILURE_OUTPUT_BYTES;
      const visible = truncated
        ? captured.subarray(captured.length - MAX_FAILURE_OUTPUT_BYTES)
        : captured;
      resolve({
        exitCode: exitCode ?? 1,
        output: `${truncated ? "[Earlier verification output omitted.]\n" : ""}${visible.toString("utf8")}`,
      });
    });
  });
}

function formatCommand(command, args) {
  return [command, ...args].map((part) =>
    /^[A-Za-z0-9_./:@=-]+$/u.test(part)
      ? part
      : JSON.stringify(part)).join(" ");
}
