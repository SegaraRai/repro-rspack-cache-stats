# Rspack reports a fresh build for a module restored from disk

The persistent cache works. On the second build, Rspack reuses the only module and its generated code. Yet the entry's `built`, `codeGenerated` and `cached` flags are identical to those on the first build. Tools that read these flags cannot tell which modules Rspack actually rebuilt.

## What the example measures

Both modes use persistent storage. `on` sets `experiments.newCache: true`. `off` selects the legacy cache. Each mode has its own directory, and each build runs in a new process with unchanged source.

The only loader prints a message and returns the source unchanged.

```js
module.exports = function (source) {
  console.log("LOADER RAN");
  return source;
};
```

## Observed results

Rspack 2.3.7 reports these values for `./entry.js` on Windows x64.

| Cache | Run | Printed LOADER RAN | built | codeGenerated | cached |
| --- | --- | --- | --- | --- | --- |
| New | First | Yes | true | true | false |
| New | Second | No | true | true | false |
| Legacy | First | Yes | true | true | false |
| Legacy | Second | No | false | true | false |

With the new cache, `cacheInfo` reports the same counts for `Compilation/modules` and `Compilation/codeGeneration`.

| Run | hits | misses | reused | stores |
| --- | --- | --- | --- | --- |
| First | 0 | 1 | 0 | 1 |
| Second | 1 | 0 | 1 | 0 |

There is only one module, so both reuse counts apply to this entry. The legacy cache does not expose these counters. Its `built` flag changes to `false` when the loader stops running.

## Expected results

Based on the [Stats JSON module fields](https://rspack.rs/api/javascript-api/stats-json#module-object), I expected the following values on the second build with the new cache.

- `built: false` because the loader did not run and Rspack reused the module.
- `codeGenerated: false` because Rspack reused the generated code.
- `cached: true` because both stages reused their results.

Rspack 2.4.0-beta.0 shows the same discrepancy with its default cache settings.

## Reproduce

Tested with Node.js 26.15.1 and pnpm 12.30.1. Start with a fresh clone so both cache directories are empty.

```sh
git clone https://github.com/SegaraRai/repro-rspack-cache-stats.git
cd repro-rspack-cache-stats
pnpm install --frozen-lockfile --ignore-scripts
node build.cjs on
node build.cjs on
node build.cjs off
node build.cjs off
```

Compare the loader message, entry flags and counters between the two runs of each mode.

## Check the beta

In a fresh checkout, run the following commands to use the default
cache implementation without setting `experiments.newCache`.

```sh
pnpm add --ignore-scripts @rspack/core@2.4.0-beta.0
node build.cjs default
node build.cjs default
```

## Possible explanation

- [Restored modules](https://github.com/web-infra-dev/rspack/blob/23aaab9fddad1a473a957a087737fe6dda252471/crates/rspack_core/src/compilation/build_module_graph/graph_updater/repair/build.rs#L102-L115) also reach [mark_as_add](https://github.com/web-infra-dev/rspack/blob/23aaab9fddad1a473a957a087737fe6dda252471/crates/rspack_core/src/compilation/build_module_graph/graph_updater/repair/build.rs#L202-L206), which [stats uses to set built](https://github.com/web-infra-dev/rspack/blob/23aaab9fddad1a473a957a087737fe6dda252471/crates/rspack_binding_api/src/stats/modules.rs#L215-L217).
- [Code generation](https://github.com/web-infra-dev/rspack/blob/23aaab9fddad1a473a957a087737fe6dda252471/crates/rspack_core/src/compilation/code_generation/mod.rs#L256-L297) likewise records the module after a cache hit.
- The [snapshot code](https://github.com/web-infra-dev/rspack/blob/23aaab9fddad1a473a957a087737fe6dda252471/crates/rspack_binding_api/src/stats/module_snapshot.rs#L115) sets `cached` only when both flags are false.
