# @workflow/ui

Shared React 19 components adapted from the [shadcn/ui New York registry](https://ui.shadcn.com/) under the [MIT license](LICENSE.shadcn.md). The package owns presentation and interactions. Keep workflow data, API calls and editor state in the application.

## Using the kit

The web app loads [the shared stylesheet](src/styles.css) once through [globals.css](../../apps/web/app/globals.css). Tailwind 4 runs through PostCSS. The stylesheet scans this package, and the application adds its own source directories. Add a source directive when introducing a new directory of application components.

```tsx
import { Button, Field, Input, Label } from "@workflow/ui";

export function WorkflowName() {
  return (
    <Field>
      <Label htmlFor="workflow-name">Workflow name</Label>
      <Input id="workflow-name" name="name" required />
      <Button type="submit">Save workflow</Button>
    </Field>
  );
}
```

Individual imports such as `@workflow/ui/components/button` also work. Use a client component for event handlers, state, hooks and calls to `toast`. Mount one `Toaster` in the consuming app to display notifications. Supply accessible names for icon-only controls and include a title in each dialog. The sidebar supports controlled state and leaves persistence to the application.

## Component inventory

Open `/design-system` in the web app to search the examples, filter by category, change the theme or copy an import. When adding a component, register its example in [examples.tsx](../../apps/web/features/design-system/examples.tsx). The [coverage test](../../apps/web/tests/design-system.test.mjs) checks the catalog against the component files.

| Purpose               | Modules                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| Actions and selection | Button, button group, toggle, toggle group, checkbox, radio group, switch, slider                       |
| Forms                 | Field, label, input, input group, input OTP, textarea, select, native select, calendar                  |
| Navigation            | Breadcrumb, command, context menu, dropdown menu, menubar, navigation menu, pagination, sidebar, tabs   |
| Overlays              | Dialog, alert dialog, drawer, sheet, popover, hover card, tooltip                                       |
| Layout and content    | Accordion, aspect ratio, avatar, card, collapsible, item, kbd, resizable, scroll area, separator, table |
| Feedback              | Alert, badge, empty, progress, skeleton, spinner, Sonner                                                |

The [entry point](src/index.ts) also exposes the existing StatusBadge, useIsMobile, cn and toast. Compose Command with Popover for a searchable picker. Compose Calendar with Popover for date selection.

## Theming and maintenance

The kit maps Material 3 surface and content roles to two palettes in [styles.css](src/styles.css). Light mode uses Timeless Elegance of Marble Veins and dark mode uses Understated Elegance in Charcoal Grays. Use the semantic success, warning and destructive colors for state feedback. Set `.dark` on the document root for dark mode, including portalled content. Override semantic tokens in the application or pass a className for a single instance. The web app imports Tailwind Preflight before the kit. The kit limits its own base resets to component slots.

Use [components.json](components.json) for registry settings and package import aliases. Review registry updates for local accessibility, theme and server-rendering changes. Re-export new modules in the entry point. Verify with `bun run --cwd packages/ui test`, `bun run --cwd packages/ui typecheck`, `bun run check:boundaries`, `bun run lint` and `bun run --cwd apps/web build`.
