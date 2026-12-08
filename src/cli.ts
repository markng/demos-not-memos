#!/usr/bin/env node
import { Command } from 'commander';
import { spawn } from 'child_process';
import { dirname, resolve } from 'path';
import ts from 'typescript';

const program = new Command();

program
  .name('demos-not-memos')
  .description('TypeScript DSL for narrated demo videos')
  .version('0.1.0');

program
  .command('narrate')
  .description('Run a demo script to generate a narrated video')
  .requiredOption('--script <path>', 'Path to the demo script (.ts file)')
  .option(
    '--ignore-https-errors',
    'Skip HTTPS/TLS certificate validation (e.g. for self-signed dev/staging certs)'
  )
  .action((options: { script: string; ignoreHttpsErrors?: boolean }) => {
    const scriptPath = resolve(options.script);

    console.log(`Running demo script: ${scriptPath}`);

    // ts-node searches from the entrypoint (following symlinks), not the CLI's cwd.
    // Leave project selection and compiler options to ts-node whenever a consumer
    // project exists, including explicit TS_NODE_PROJECT settings.
    const searchPath = ts.sys.fileExists(scriptPath)
      ? (ts.sys.realpath?.(scriptPath) ?? scriptPath)
      : scriptPath;
    const hasProject = (process.env.TS_NODE_PROJECT ?? '') !== ''
      || ts.findConfigFile(dirname(searchPath), (path) => ts.sys.fileExists(path)) !== undefined;
    const defaultOptions = hasProject ? [] : [
      '--compiler-options',
      JSON.stringify({ module: 'CommonJS', moduleResolution: 'node', target: 'ES2022' }),
    ];

    // Resolve our runtime dependency, never npx (which may fetch from npm).
    const child = spawn(process.execPath, [
      require.resolve('ts-node/dist/bin.js'),
      ...defaultOptions,
      scriptPath,
    ], {
      stdio: 'inherit',
      env: {
        ...process.env,
        ...(options.ignoreHttpsErrors
          ? { DEMOS_IGNORE_HTTPS_ERRORS: '1' }
          : {}),
      },
    });

    child.on('error', (error) => {
      console.error(`Unable to run demo script: ${error.message}`);
      process.exit(1);
    });

    child.on('close', (code, signal) => {
      if (signal) {
        process.kill(process.pid, signal);
      } else {
        process.exit(code ?? 1);
      }
    });
  });

program.parse();
