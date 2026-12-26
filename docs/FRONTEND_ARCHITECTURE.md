# Frontend ownership and refactoring checks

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
