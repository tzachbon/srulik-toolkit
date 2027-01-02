const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");

const hint = "Srulik Toolkit skills: can-you-help, to-project, review-pro-max, ui-ux-review, define-goal, project-goals, design-principles, create-plan, implement-plan, create-pr, execute-task-end-to-end, stay-in-scope, agent-swarm, tdd, make-it-verifiable, keep-it-simple, research, tour, show-me, stop-slop, no-prose, principle-encode-lessons-in-structure, pr-babysit, resolving-merge-conflicts, fix-ci, retro, recap, handoff, refresh, skill-creator. Read relevant skills and stay within the requested scope. Never build a generalized filter, blanket rule or classification, or other generic mechanism until the user has seen and explicitly approved its technical design (what it matches and omits, examples, failure modes, acceptance criteria); approving the scope is not approving the design. Specific tasks that name their cases run as usual.";
const versionPattern = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const ttl = Number(process.env.SRULIK_TOOLKIT_VERSION_TTL_MS) || 86_400_000;
const timeout = Number(process.env.SRULIK_TOOLKIT_VERSION_TIMEOUT_MS) || 2_000;
const cursor = Boolean(process.env.CURSOR_PLUGIN_ROOT);
const pluginRoot = process.env.CURSOR_PLUGIN_ROOT || process.env.PLUGIN_ROOT || process.env.CLAUDE_PLUGIN_ROOT || path.resolve(__dirname, "..");
const dataRoot = process.env.PLUGIN_DATA || process.env.CLAUDE_PLUGIN_DATA || path.join(os.tmpdir(), "srulik-toolkit");
const cache = path.join(dataRoot, "upstream-version");
const url = process.env.SRULIK_TOOLKIT_VERSION_URL || "https://raw.githubusercontent.com/tzachbon/srulik-toolkit/main/plugins/srulik-toolkit/VERSION";

function valid(value) {
  return versionPattern.test(value);
}

// SemVer precedence. Build metadata does not count, and a prerelease comes before its release.
function newer(left, right) {
  const [a, b] = [left, right].map((version) => {
    const [, core, prerelease] = /^([\d.]+)(?:-([^+]+))?/.exec(version);
    return [...core.split("."), ...(prerelease ? prerelease.split(".") : [])];
  });
  const at = [...a, ...b].findIndex((_, index) => a[index] !== b[index]);
  const [x, y] = [a[at], b[at]];
  if (x === undefined || y === undefined) return at === 3 ? y !== undefined : x !== undefined;
  const [xNumber, yNumber] = [x, y].map((part) => /^\d+$/.test(part));
  return xNumber && yNumber ? Number(x) > Number(y) : xNumber === yNumber ? x > y : yNumber;
}

async function upstreamVersion() {
  try {
    const cached = fs.readFileSync(cache, "utf8").trim();
    if (valid(cached) && Date.now() - fs.statSync(cache).mtimeMs < ttl) return cached;
  } catch {}

  try {
    const version = await new Promise((resolve) => {
      const request = (url.startsWith("https:") ? https : http).get(url, (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
          if (body.length > 64) request.destroy();
        });
        response.on("end", () => resolve(response.statusCode === 200 && valid(body.trim()) ? body.trim() : null));
      });
      request.setTimeout(timeout, () => request.destroy());
      request.on("error", () => resolve(null));
    });
    if (!version) return null;
    fs.mkdirSync(dataRoot, { recursive: true });
    const temporary = `${cache}.${process.pid}`;
    fs.writeFileSync(temporary, `${version}\n`);
    fs.renameSync(temporary, cache);
    return version;
  } catch {
    return null;
  }
}

(async () => {
  // Cursor reads sessionStart context from a single JSON object on stdout.
  const context = [];
  const emit = cursor ? (line) => context.push(line) : (line) => console.log(line);
  emit(hint);
  try {
    const installed = fs.readFileSync(path.join(pluginRoot, "VERSION"), "utf8").trim();
    const upstream = valid(installed) && await upstreamVersion();
    if (upstream && newer(upstream, installed)) {
      emit(`Srulik Toolkit ${installed} is installed; ${upstream} is available. Upgrade the plugin, then restart your coding agent.`);
    }
  } catch {}
  if (cursor) console.log(JSON.stringify({ additional_context: context.join("\n") }));
})();
