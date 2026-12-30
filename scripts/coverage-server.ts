import { build } from "vite"

for (const dir of ["", "/tsume"]) {
  await build({
    root: `src/frontend${dir}`,
    base: dir ? "./" : "/",
    build: {
      outDir: `${process.cwd()}/dist${dir}`,
      emptyOutDir: true,
      sourcemap: "inline",
      minify: false,
    },
  })
}
await import("../src/backend/server.ts")
