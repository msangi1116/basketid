import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Box score upload, server side: the native canvas (draws PDF pages) and Tesseract (free text
  // recognition, runs its own worker thread) are loaded by Node, not bundled
  serverExternalPackages: ["@napi-rs/canvas", "tesseract.js"],
  // Files Tesseract reads from disk at run time, so they ship with the parse function:
  // the English model (no download at run time) and the WebAssembly engine
  outputFileTracingIncludes: {
    "/api/box-scores/parse": [
      "./node_modules/@tesseract.js-data/eng/4.0.0_best_int/**/*",
      "./node_modules/tesseract.js-core/**/*",
      "./node_modules/tesseract.js/src/worker-script/**/*",
    ],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
