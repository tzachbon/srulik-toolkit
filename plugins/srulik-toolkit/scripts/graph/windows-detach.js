// WMI starts the short-lived launcher outside the caller's Windows job. It can then use the
// normal spawn path, including stderr, exit handling and generating the secret locally.
'use strict';
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const launch = String.raw`
$ErrorActionPreference = 'Stop'
$startup = ([wmiclass]'Win32_ProcessStartup').CreateInstance()
$startup.ShowWindow = 0
# Keep unrelated provider credentials out of WMI and the long-lived view.
$names = 'SystemRoot','Path','TEMP','TMP','USERPROFILE','HOME','PLUGIN_DATA','CLAUDE_PLUGIN_DATA','NODE_OPTIONS','NODE_PATH','GRAPH_LAUNCH'
$startup.EnvironmentVariables = [string[]](Get-ChildItem Env: | Where-Object { $names -contains $_.Name } | ForEach-Object { $_.Name + '=' + $_.Value })
$result = ([wmiclass]'Win32_Process').Create($env:GRAPH_COMMAND, $env:GRAPH_CWD, $startup)
if ($result.ReturnValue) { throw "WMI launch failed ($($result.ReturnValue))" }
$p = Get-Process -Id $result.ProcessId -ErrorAction SilentlyContinue
if ($p) { $p.WaitForExit() }
`;

function detach({ dir, host, port, env }) {
  // WMI passes no stdio handles. Only the URL or a startup error comes back through this file.
  const temp = mkdtempSync(join(tmpdir(), 'graph-view-')), reply = join(temp, 'result.json');
  try {
    const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const result = spawnSync(ps, ['-NoProfile', '-NonInteractive', '-Command', launch], {
      windowsHide: true, encoding: 'utf8', timeout: 15000,
      env: { ...env, GRAPH_COMMAND: '"' + process.execPath + '" "' + __filename + '"',
        GRAPH_CWD: process.cwd(), GRAPH_LAUNCH: JSON.stringify({ dir, host, port, reply, deadline: Date.now() + 10000 }) }
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr.trim() || 'WMI launch failed');
    const { url, error } = JSON.parse(readFileSync(reply, 'utf8'));
    if (error) throw new Error(error);
    return url;
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

if (require.main === module) {
  const { dir, host, port, reply, deadline } = JSON.parse(process.env.GRAPH_LAUNCH);
  delete process.env.GRAPH_LAUNCH;
  const send = result => writeFileSync(reply, JSON.stringify(result));
  // The helper owns the deadline so detach can clean up before the outer PowerShell timeout.
  const timeoutMs = Math.min(5000, deadline - Date.now());
  if (timeoutMs <= 0) send({ error: 'view launcher timed out' });
  else require('./detach.js').detach({ dir, host, port, env: process.env, timeoutMs, onReady: url => send({ url }) })
    .catch(error => send({ error: error.message }));
}

module.exports = { detach };
