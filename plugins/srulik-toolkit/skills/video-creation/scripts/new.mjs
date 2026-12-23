// Starts a film project and installs its tools inside that folder. Nothing goes system-wide.
//   node new.mjs <folder> [--no-install]
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = resolve(process.argv[2] ?? '');
if (!process.argv[2]) { console.error('Usage: node new.mjs <folder>'); process.exit(1); }
mkdirSync(project, { recursive: true });
if (!existsSync(join(project, 'film.json')) && readdirSync(project).length) { console.error(`${project} holds other files. Name a new folder for the film.`); process.exit(1); }
const starter = fileURLToPath(new URL('../assets/starter/', import.meta.url));
if (!existsSync(join(project, 'film.json'))) for (const name of readdirSync(starter)) copyFileSync(join(starter, name), join(project, name));
if (!existsSync(join(project, 'package.json'))) writeFileSync(join(project, 'package.json'), '{ "private": true, "type": "module" }\n');
if (!existsSync(join(project, '.gitignore'))) writeFileSync(join(project, '.gitignore'), 'node_modules/\n.venv/\nbuild/\nfootage/\n');

const run = (command, args) => spawnSync(command, args, { cwd: project, stdio: 'inherit' }).status === 0;
// npm is a script on Windows, so it needs a shell.
const npm = (line) => spawnSync(`npm ${line}`, { cwd: project, stdio: 'inherit', shell: true }).status === 0;
const missing = ['ffmpeg', 'ffprobe'].filter((tool) => spawnSync(tool, ['-version']).status !== 0);
if (!process.argv.includes('--no-install')) {
  if (['three', 'playwright-core'].some((name) => !existsSync(join(project, 'node_modules', name))) && !npm('install --no-audit --no-fund three@0.188 playwright-core@1')) missing.push('three and playwright-core');
  const python = () => [join(project, '.venv', 'Scripts', 'python.exe'), join(project, '.venv', 'bin', 'python')].find(existsSync);
  const speech = ['ptts==0.10.0', 'faster-whisper>=1.1,<2', 'whisper-normalizer>=0.1,<2'];
  const uv = spawnSync('uv', ['--version']).status === 0;
  // An environment without pip is what Debian leaves behind until its venv package is installed, so that one is made again.
  if (!python() || (!uv && spawnSync(python(), ['-m', 'pip', '--version']).status !== 0)) uv ? run('uv', ['venv', '-q', '--python', '3.12', '.venv']) : run('python3', ['-m', 'venv', '.venv']) || run('python', ['-m', 'venv', '.venv']);
  const ready = python() && (uv ? run('uv', ['pip', 'install', '-q', '--python', python(), ...speech]) : run(python(), ['-m', 'pip', 'install', '-q', ...speech]));
  if (!ready) missing.push('the speech tools (Python 3.9 or newer with venv and pip is needed)');
}
if (missing.length) { console.error(`MISSING: ${missing.join(', ')}`); process.exit(2); }
console.log(`Ready: ${project}\nThe first voice run downloads the voice (65 MB) and the listener (480 MB) to the Hugging Face cache.`);
