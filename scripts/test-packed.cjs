// Run outside the checkout so ancestor dev dependencies cannot mask missing tools.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, mkdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const root = resolve(__dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'dnm-packed-'));
const consumer = join(temp, 'consumer');
mkdirSync(consumer);
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const installEnv = { ...process.env, PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1' };
function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: consumer, env: installEnv, encoding: 'utf8', timeout: 120000, ...options,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${command} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
try {
  const [pack] = JSON.parse(run(npm, ['pack', '--json', '--pack-destination', temp], { cwd: root }));
  assert(pack.files.some(file => file.path === 'dist/cli.js'));
  assert(!pack.files.some(file => file.path.startsWith('src/') || file.path.startsWith('tests/')));
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true }));
  run(npm, ['install', '--omit=dev', '--no-audit', '--no-fund', join(temp, pack.filename)]);
  rmSync(join(consumer, 'node_modules'), { recursive: true });
  run(npm, ['ci', '--omit=dev', '--no-audit', '--no-fund']);
  assert(!existsSync(join(consumer, 'node_modules/jest')));
  assert(!existsSync(join(consumer, 'node_modules/eslint')));
  assert(existsSync(join(consumer, 'node_modules/ts-node/dist/bin.js')));
  writeFileSync(join(consumer, 'helper.ts'), 'export const marker: string = "offline TypeScript";\n');
  writeFileSync(join(consumer, 'synthetic script.ts'), `
import { writeFileSync } from 'node:fs';
import { DEFAULT_CONFIG, NarratedDemo } from 'demos-not-memos';
import { marker } from './helper';
const output: string = process.env.SMOKE_OUTPUT!;
const demo = new NarratedDemo({ baseUrl: 'http://localhost', output });
writeFileSync(output, JSON.stringify({ marker, voice: DEFAULT_CONFIG.voice,
  model: DEFAULT_CONFIG.model, demo: demo.constructor.name,
  ignore: process.env.DEMOS_IGNORE_HTTPS_ERRORS ?? null }));
`);
  const bin = process.platform === 'win32'
    ? join(consumer, 'node_modules/demos-not-memos/dist/cli.js')
    : join(consumer, 'node_modules/.bin/demos-not-memos');
  const env = { ...installEnv, npm_config_offline: 'true', npm_config_cache: join(temp, 'empty-cache'),
    npm_config_registry: 'http://127.0.0.1:9', SMOKE_OUTPUT: join(consumer, 'explicit output.json') };
  delete env.NODE_PATH;
  for (const key of Object.keys(env)) {
    if (key.startsWith('TS_NODE_')) delete env[key];
  }
  delete env.DEMOS_IGNORE_HTTPS_ERRORS;
  function narrate(extra = []) {
    return run(process.execPath, [bin, 'narrate', '--script', 'synthetic script.ts', ...extra], { env });
  }
  narrate();
  assert.deepEqual(JSON.parse(readFileSync(env.SMOKE_OUTPUT, 'utf8')), {
    marker: 'offline TypeScript', voice: 'Elli', model: 'eleven_v3', demo: 'NarratedDemo', ignore: null,
  });
  narrate(['--ignore-https-errors']);
  assert.equal(JSON.parse(readFileSync(env.SMOKE_OUTPUT, 'utf8')).ignore, '1');
  env.DEMOS_IGNORE_HTTPS_ERRORS = '1';
  narrate();
  assert.equal(JSON.parse(readFileSync(env.SMOKE_OUTPUT, 'utf8')).ignore, '1');
  // JSON imports require the consumer config; ES5 arrow downleveling catches
  // injected compiler defaults even if project discovery is left enabled. cwd
  // is outside the script's project, proving discovery starts at the entrypoint.
  const project = join(consumer, 'nested project');
  mkdirSync(project);
  writeFileSync(join(project, 'data.json'), JSON.stringify({ marker: 'consumer config honored' }));
  writeFileSync(join(project, 'configured.ts'), `
import { writeFileSync } from 'node:fs';
import data from './data.json';
const arrow = () => data.marker;
if (!arrow.toString().startsWith('function')) throw new Error('Consumer target ignored');
writeFileSync(process.env.SMOKE_OUTPUT!, JSON.stringify(data));
`);
  const config = { compilerOptions: {
    module: 'Node16', moduleResolution: 'Node16', target: 'ES5',
    resolveJsonModule: true, esModuleInterop: true, strict: true,
  } };
  const explicitConfig = join(consumer, 'custom-config.json');
  writeFileSync(explicitConfig, JSON.stringify(config));
  function configured(extraEnv = {}) {
    rmSync(env.SMOKE_OUTPUT, { force: true });
    run(process.execPath, [bin, 'narrate', '--script', 'nested project/configured.ts'], {
      env: { ...env, ...extraEnv },
    });
    assert.deepEqual(JSON.parse(readFileSync(env.SMOKE_OUTPUT, 'utf8')), {
      marker: 'consumer config honored',
    });
  }
  writeFileSync(join(project, 'tsconfig.json'), JSON.stringify(config));
  configured();
  rmSync(join(project, 'tsconfig.json'));
  configured({ TS_NODE_PROJECT: explicitConfig });
  // An explicit project must also win over a discovered (incompatible) config.
  writeFileSync(join(project, 'tsconfig.json'), JSON.stringify({ compilerOptions: {
    module: 'CommonJS', resolveJsonModule: false,
  } }));
  configured({ TS_NODE_PROJECT: explicitConfig });
  writeFileSync(join(consumer, 'failure.ts'), 'process.exit(23);');
  const failure = spawnSync(process.execPath, [bin, 'narrate', '--script', 'failure.ts'], { cwd: consumer, env });
  assert.equal(failure.status, 23);
  const missing = spawnSync(process.execPath, [bin, 'narrate', '--script', 'missing.ts'], { cwd: consumer, env });
  assert.notEqual(missing.status, 0);
  if (process.platform !== 'win32') {
    writeFileSync(join(consumer, 'signal.ts'), "process.kill(process.pid, 'SIGTERM');");
    const signal = spawnSync(process.execPath, [bin, 'narrate', '--script', 'signal.ts'], { cwd: consumer, env });
    assert.ifError(signal.error);
    assert.equal(signal.signal, 'SIGTERM');
  }
  assert(!existsSync(env.npm_config_cache), 'CLI must not invoke npm or populate its cache');
  console.log('PASS: packed consumer, clean npm ci --omit=dev, real CLI offline, typed imports, explicit output, defaults, consumer project discovery/TS_NODE_PROJECT, TLS flag/environment, failure exits/signals');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
