# Rspack reports a fresh build for a module restored from disk

With the new persistent cache, Rspack reports a restored module as freshly built. Tools that rely on per-module stats cannot tell whether Rspack rebuilt the module or reused it.

On the second build, Rspack skips the loader and reuses the generated code. The entry still shows `built: true`, `codeGenerated: true` and `cached: false`.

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

Both cache implementations skip the loader on the second build. With the legacy cache, `built` changes from `true` to `false`. With the new cache, it stays `true`.

The new cache also reports reuse counts in `cacheInfo`. The table below shows the counts for each of the two stages, `Compilation/modules` and `Compilation/codeGeneration`.

| Run | hits | misses | reused | stores |
| --- | --- | --- | --- | --- |
| First | 0 | 1 | 0 | 1 |
| Second | 1 | 0 | 1 | 0 |

On the second build, each stage reports `reused: 1`. Since `./entry.js` is the only module in this build, those counts confirm that Rspack reused both the module and its generated code. The legacy cache does not expose these counters.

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
