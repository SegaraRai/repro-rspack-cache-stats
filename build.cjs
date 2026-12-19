const { rspack } = require("@rspack/core");
const path = require("node:path");

const mode = process.argv[2] ?? "on";
const compiler = rspack({
  mode: "production",
  entry: "./entry.js",
  experiments: mode === "default" ? {} : { newCache: mode === "on" },
  cache: {
    type: "persistent",
    storage: { type: "filesystem", directory: path.resolve("cache-" + mode) },
  },
  module: {
    rules: [{ test: /entry\.js$/, loader: path.resolve("loader.cjs") }],
  },
});

compiler.run((error, stats) => {
  if (error || stats.hasErrors()) throw error || Error(stats.toString());
  const { modules, cacheInfo } = stats.toJson({
    all: false,
    modules: true,
    cachedModules: true,
    groupModulesByCacheStatus: false,
    cacheInfo: true,
  });
  console.log(modules.map(({ name, built, codeGenerated, cached }) => ({ name, built, codeGenerated, cached })));
  console.log(cacheInfo?.["|Compilation/modules"], cacheInfo?.["|Compilation/codeGeneration"]);
  compiler.close((error) => {
    if (error) throw error;
  });
});
