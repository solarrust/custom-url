import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { surl: "src/surl.ts" },
  format: "esm",
  platform: "node",
  target: "node20",
  clean: true,
  dts: false,
});
