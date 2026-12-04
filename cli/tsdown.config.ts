import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { surl: "src/surl.ts" },
  format: "esm",
  platform: "node",
  target: "node22",
  clean: true,
  dts: false,
});
