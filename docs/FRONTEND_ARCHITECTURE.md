# Frontend ownership and refactoring checks

## Current structure after Phase 36.5

All eleven URLs and their query parameters remain stable. Start in [web](../apps/web) and follow the ownership table when making changes.

| Location                                                       | Responsibility                                                                                                                                              |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [app](../apps/web/app)                                         | Next.js route entry points, metadata, root layout and global CSS                                                                                            |
| [features](../apps/web/features)                               | Screen composition, domain interactions and local styles                                                                                                    |
| [workflow-builder](../apps/web/features/workflow-builder)      | Builder initialization and editor layout, canvas, node forms, inspector, debugger, validation and execution panel                                           |
| [builder stores](../apps/web/features/workflow-builder/stores) | Zustand editor state, history, preview actions and palette preferences. Keep shared preferences in lib/stores.                                              |
| [lib/query](../apps/web/lib/query)                             | React Query keys, resources, hooks, result handling and cache configuration. Keep remote records out of editor history.                                     |
| [lib/api](../apps/web/lib/api)                                 | Server actions grouped by resource. Import actions or credentials from screens. Only client.ts owns Axios and request authorization.                        |
| [components](../apps/web/components)                           | Workspace layout, providers and shared web components                                                                                                       |
| [UI](../packages/ui/src)                                       | Shared primitives including PageHeader and theme tokens                                                                                                     |
| [data viewer](../packages/data-viewer/src)                     | DataViewer, JsonBlock and field inspection for caller-supplied data                                                                                         |
| [expression editor](../packages/expression-editor/src)         | Controlled editing, lazy CodeMirror studio, field mapping, suggestions and previews. The web adapter supplies graph references, fixtures and run snapshots. |

Keep reusable packages browser-safe and independent of the app. Register new package sources for Tailwind scanning and Next.js transpilation where needed. Web libraries cannot import components. Neither libraries nor shared components may depend on features. Only the route layer may import route modules. Run `bun run check:boundaries` to exercise [the import rules](../scripts/web-boundaries.mjs) and workspace checks.

## Baseline at efce6b1

The web workspace has eleven page routes. Seven client pages contain screen logic, while four server pages compose features or read route parameters. The builder route alone contains 113 files and 15,180 lines of TypeScript and TSX. The rest of the route tree imports builder actions in 16 places and builder query keys in ten. The global command menu also imports both. Of 63 test files, 61 reference app or builder paths.

| Coupling                                                         | Risk when moving code                               | Target owner                                                                                                                           |
| ---------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Next pages, screens, CSS and data access in app                  | Broken URLs, server boundaries or missing utilities | Keep routes, metadata and route loading in app. Move screens to features and explicitly scan them for Tailwind.                        |
| Builder actions used by unrelated screens                        | A server import can enter a client bundle           | Keep server actions behind use server entry points in lib/api. Keep authorization inside the server client.                            |
| Store, undo history, previews and query cache                    | State leakage across workflow changes               | Keep the editor store scoped to its provider. Preserve query key tuples, invalidations and zero cache lifetimes for sensitive details. |
| Canvas, validation, execution and node settings in one directory | UI changes reach the graph serializer or runtime    | Group by capability. Preserve draft compatibility and graph validation.                                                                |
| Viewer, expression studio and CSS bound to builder files         | Reuse imports application behavior                  | Extract browser-safe packages with public entry points. Keep app state and network orchestration in web.                               |
| Workspace chrome, common controls and theme CSS                  | Diverging styles and duplicate tokens               | Keep navigation in web and tokens and reusable visual primitives in UI.                                                                |

## Verification gates

For each move, update importers including dynamic imports, tests and CSS. Run the affected tests, type checking and boundary checks. Preserve the existing paths, workflow query parameters and server-rendered error handling. Verify package manifests, frozen install, production build and the isolated Chromium suite before handoff.

The interactive checks cover worker stepping, comparison, fixture isolation, field search, navigation, settings persistence, credential replacement and concurrent drafts. Use synthetic data. A structural refactor must not send external requests, activate workflows or change a running deployment.
