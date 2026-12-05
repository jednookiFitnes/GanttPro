---
trigger: model_decision
description: "Apply when changing Gantt Calendar Pro views, task parsing and identity, timeline updates, sync providers, or settings."
---

# Gantt architecture

- `main.ts` registers `GCMainView` and `GCSidebarView`. Use declarative React for view UI. Existing Obsidian hosts, icons, settings builders and the SVG engine provide the imperative boundaries. Use the shared modal/tooltip providers, `src/ui/store/calendarStore.ts` and plugin context.
- View-specific task cards use presets in `src/components/TaskCard/presets/`. Sidebar panels share the task list and daily timeline. Use `src/contextMenu/commands/` for contextual actions. Preserve per-view selected statuses and tags. Open forms and confirmation dialogs via the existing `src/ui/modals/` host.
- `TaskStore` is the view facade over the repository, event bus and Markdown source. Keep metadata-cache batching, debounced invalidation, and create/modify/delete/rename handling. Task parsing proceeds through match, global filter, format detection and property extraction.
- Line-based task identity and content fingerprints have different roles. Recheck insertions and deletions above an existing task: an unchanged task should retain its content and avoid unnecessary redraws. Coordinate changes to the Markdown diff, Gantt incremental updates and deletion placeholders.
- Use `src/gantt/wrappers/svgGanttRenderer.ts` for SVG drag, resize, navigation and incremental refresh. Keep settings in the existing builders. For sync changes, trace the existing Feishu, CalDAV and sync-manager paths; preserve conflict resolution and persisted provider state.
- Read `tsconfig.json` and the ESLint config for compiler/lint settings. In Git Bash use `/dev/null` for redirection.
