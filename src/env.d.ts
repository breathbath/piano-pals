// Constants injected by scripts/build.mjs (esbuild `define`) and vitest.config.ts.
declare const __BUILD_ID__: string;
declare const __HAND_URL__: string;

// CSS files are imported for their side effect (esbuild bundles them into app-<hash>.css).
declare module "*.css";
