# Gantt Calendar Pro
<!-- ruleset-version: 1.0 -->

## Language and scope

Communicate in Polish. Preserve existing translations and technical identifiers. This desktop/mobile Obsidian plugin has manifest ID `gantt-calendar-pro`. Keep its main and sidebar React roots owned by their `ItemView` and unmount them in `onClose()`.

## Changes

- Use `updateTaskProperties()` for task edits in Markdown. Keep unrelated note text and formatting intact.
- Define BEM blocks in `src/utils/bem.ts` and shared regexes in `src/utils/RegularExpressions.ts`. Reuse `src/utils/tooltipManager.ts` for task previews. Check obsolete classes before editing DOM or styles.
- For changes to views, drag/resize, cached identity, synchronization or settings, read [Gantt architecture](.agents/rules/gantt-architecture.md).
- Commit, tag or push only on explicit request. Inspect the diff and stage the intended files. For releases, check the `version` script and the manifest compatibility files.

## Verification

`tsconfig.json` currently targets `ES2018` and uses `moduleResolution: node`. Use the npm lockfile. `npm run lint`, `npm test` and `npm run build` are the project checks. Jest discovers `*.test.ts` under both `tests/` and `src/`. `npm run dev` starts the esbuild watcher. A successful build produces the local CommonJS bundle `main.js`. Inspect the build script and confirm delivery separately before reporting deployment to `C:\Users\%USER%\OneDrive\Obsidian Vaults\Praca Vault\.obsidian\plugins\gantt-calendar-pro`. `%USER%` denotes the current Windows profile name. Use the actual OneDrive root at runtime.
