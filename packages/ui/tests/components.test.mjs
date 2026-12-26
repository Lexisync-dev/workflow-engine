import { expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  Button,
  Field,
  FieldError,
  Input,
  Label,
  PageHeader,
  Progress,
  SidebarMenuSkeleton,
  StatusBadge,
  Tabs,
  TabsList,
  TabsTrigger,
} from "../src/index";

test("a button can compose an anchor and override default shape and sizing", () => {
  const markup = render(
    h(
      Button,
      { asChild: true, className: "rounded-md h-12" },
      h("a", { href: "/workflows" }, "Workflows"),
    ),
  );
  expect(markup).toContain("<a ");
  expect(markup).toContain('href="/workflows"');
  expect(markup).toContain("rounded-md");
  expect(markup).not.toContain("rounded-full");
  expect(markup).not.toContain("h-10");
});

test("form fields keep accessible names and report validation errors once", () => {
  const markup = render(
    h(
      Field,
      null,
      h(Label, { htmlFor: "name" }, "Name"),
      h(Input, { id: "name", "aria-invalid": true }),
      h(FieldError, {
        errors: [{ message: "Required" }, { message: "Required" }],
      }),
    ),
  );
  expect(markup).toContain('for="name"');
  expect(markup).toContain('aria-invalid="true"');
  expect(markup).toContain('role="alert"');
  expect(markup.match(/Required/g)).toHaveLength(1);
});

test("selected tabs and progress expose their state to assistive technology", () => {
  const markup = render(
    h(
      Tabs,
      { defaultValue: "runs" },
      h(TabsList, null, h(TabsTrigger, { value: "runs" }, "Runs")),
    ),
  );
  expect(markup).toContain('aria-selected="true"');
  const progress = render(h(Progress, { value: 3, max: 4 }));
  expect(progress).toContain('aria-valuenow="3"');
  expect(progress).toContain("translateX(-25%)");
});

test("sidebar placeholders render consistently and existing status badges still work", () => {
  expect(render(h(SidebarMenuSkeleton))).toBe(render(h(SidebarMenuSkeleton)));
  expect(render(h(StatusBadge, { status: "running" }))).toContain(
    'data-state="running"',
  );
});
test("page headers preserve heading levels and action labels", () => {
  const html = render(
    h(
      PageHeader,
      { title: "Daily reports", heading: "h2" },
      h(Button, null, "Refresh"),
    ),
  );
  expect(html).toContain("<h2");
  expect(html).toContain("Daily reports");
  expect(html).toContain("Refresh");
});
