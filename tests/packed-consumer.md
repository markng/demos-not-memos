# Installed offline script regression — Pith 0920ea18-9057-4f1c-809b-cee436853ee5

Scope: public `markng/demos-not-memos`, not Demo Recorder or HUUB.

## Baseline

Canonical `origin/main` was fetched and independently checked with `git ls-remote`:
`9cb026c6a22c1cb96af161b8227393d7dae189f0` (0.2.0).
Building and packing that main, installing the tarball with `--omit=dev` into
an isolated `/tmp` consumer, then running the installed binary with
`npm_config_offline=true` and an empty npm cache failed with exit 1:

```text
npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/ts-node failed:
cache mode is 'only-if-cached' but no cached response is available.
```

The consumer must be outside the checkout: an ancestor `node_modules/ts-node`
can otherwise hide this defect.

## Fix and repeatable proof

`npm run test:package` builds and runs `scripts/test-packed.cjs`. This packs the
actual distributable, installs it in an isolated temporary consumer, removes
`node_modules`, and does a clean `npm ci --omit=dev` using the consumer lockfile.
It checks that Jest and ESLint are absent and the packaged TypeScript runner
is present. No repository dependency versions or tarball integrities were
changed: the existing ts-node/TypeScript dependency graphs became production
instead of development-only in the lockfile.

The real installed bin runs a synthetic `.ts` script (including a typed local
import and public package API import) with an explicit JSON output path containing
spaces. Runtime npm settings are offline, an initially absent cache directory,
and an unreachable loopback registry. The npm cache remains absent afterwards.
Assertions cover unchanged default voice/model, CLI TLS flag and inherited TLS
environment, missing-script failure, and propagation of exit status 23.
The script creates a `NarratedDemo` but never starts it; the output is a JSON
smoke artifact, not a narrated video. No model, browser, or paid API is used.

Local validation:

- Node 22.16.0 / npm 10.9.2: clean repo `npm ci`, build, typecheck, package test pass.
- Node 18.20.8: build and packed-consumer test pass.
- `npm test -- --runInBand`: 5 suites, 302 tests pass (also after clean repo install).
- `npm run test:coverage -- --runInBand`: 100% in all measured categories;
  the existing coverage configuration excludes the CLI, which the package test exercises.
- `npm run lint`: zero errors, 31 warnings.
- `git diff --check`: pass.

The package test is added to the existing Node 18/20/22 CI matrix. It requires
network access for dependency installation only; the installed CLI run is offline.
No version bump, publish, release, or private evidence is involved.

## Consumer tsconfig follow-up (from de5b84a)

Removed unconditional `--skip-project` and compiler overrides. The CLI uses
TypeScript's `findConfigFile` from the script directory (following file symlinks)
to decide whether no-project defaults are needed. With a discovered config or
`TS_NODE_PROJECT`, it passes neither project-selection flags nor compiler
options, leaving regular ts-node discovery, config loading, and precedence intact.

The fresh packed offline regression retains the no-config typed-import case and
adds a nested consumer project, launched from outside that project directory:

- JSON imports require its `resolveJsonModule: true` setting.
- An arrow function must be downleveled by its `target: ES5` setting, detecting
  injected compiler options even if project discovery itself still works.
- The same script runs with `TS_NODE_PROJECT` pointing at a custom config, both
  without a discovered config and with an incompatible discovered config.
- Inherited `TS_NODE_*` variables are cleared for deterministic test setup.

Negative controls using fresh packs on Node 22.16.0 / npm 10.9.2:

- Restoring `de5b84a` CLI code fails with TS2732 (JSON import config ignored).
- Forcing fallback compiler options while leaving discovery enabled fails with
  `Error: Consumer target ignored`.
- Restoring the original pre-fix close handler (`process.exit(code ?? 0)`) loses
  SIGTERM and fails the new signal assertion. Keep the existing exit handling:
  status 23, missing-script failure, and SIGTERM propagation are demonstrated.
  The signal assertion is skipped on Windows.

The corrected implementation passes `npm run test:package`, all 302 ordinary
unit tests (5 suites), typecheck, and lint (zero errors, existing 31 warnings).
No publish, public push, browser, real model, or narration service is involved.
