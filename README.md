# Rspack module stats report a build after persistent cache reuse

One entry uses a pass-through loader that prints `LOADER RAN`. The two builds
run in separate processes. Both the module and its generated code are reused
on the second run, yet the per-module stats say both stages ran.

## Reproduce

Run from a fresh clone with Node.js 26.15.1 and pnpm 12.30.1.

```sh
pnpm install --frozen-lockfile --ignore-scripts
node build.cjs on
node build.cjs on
node build.cjs off
node build.cjs off
```

Each mode has its own persistent cache. The last two commands provide a
control with the legacy cache in Rspack 2.3.7.

## Observed on Windows x64

| newCache | Run | Loader ran | built | codeGenerated | cached |
| --- | --- | --- | --- | --- | --- |
| on | First | Yes | true | true | false |
| on | Second | No | true | true | false |
| off | First | Yes | true | true | false |
| off | Second | No | false | true | false |

With the new cache, the second run reports
`{ hits: 1, misses: 0, reused: 1, stores: 0 }` for both
`Compilation/modules` and `Compilation/codeGeneration`.
The legacy cache does not expose these counters.

According to the [module fields in Stats JSON](https://rspack.rs/api/javascript-api/stats-json#module-object),
the second run with the new cache should report `built: false`,
`codeGenerated: false` and `cached: true` for the entry.

## Check the beta

In a fresh checkout, run the following commands to use the default
cache implementation without setting `experiments.newCache`.

```sh
pnpm add --ignore-scripts @rspack/core@2.4.0-beta.0
node build.cjs default
node build.cjs default
```
