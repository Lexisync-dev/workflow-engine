import * as UI from "@workflow/ui";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bell,
  Bold,
  Check,
  ChevronDown,
  CircleCheck,
  File,
  Folder,
  Inbox,
  Mail,
  Plus,
  Settings,
  Star,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { WorkflowIllustration } from "../../components/shared/WorkflowIllustration";

export type Category =
  | "All"
  | "Actions"
  | "Forms"
  | "Navigation"
  | "Overlays"
  | "Layout"
  | "Feedback";
function demo(
  group: Exclude<Category, "All">,
  name: keyof typeof UI,
  example: ReactNode,
  label: string = name.replace(/([a-z])([A-Z])/g, "$1 $2"),
) {
  return { group, name, example, label };
}
const row = "flex flex-wrap items-center justify-center gap-3";
const width = "w-full max-w-[260px]";
const notify = (text: string) => () => UI.toast.success(text);

function Pages() {
  const [page, setPage] = useState(1);
  return (
    <UI.Pagination>
      <UI.PaginationContent>
        {[1, 2, 3, 4, 5].map((n) => (
          <UI.PaginationItem key={n}>
            <UI.PaginationLink
              href="#Pagination"
              isActive={page === n}
              onClick={(e) => {
                e.preventDefault();
                setPage(n);
              }}
              aria-label={`Page ${n}`}
            >
              {n}
            </UI.PaginationLink>
          </UI.PaginationItem>
        ))}
      </UI.PaginationContent>
    </UI.Pagination>
  );
}
function MiniSidebar() {
  const [selected, setSelected] = useState("Projects");
  return (
    <UI.SidebarProvider className="min-h-0 max-w-56">
      <UI.Sidebar
        collapsible="none"
        className="w-full rounded-xl border border-border p-2"
      >
        <UI.SidebarMenu>
          {Object.entries({ Projects: Folder, Inbox, Settings }).map(
            ([name, Icon]) => (
              <UI.SidebarMenuItem key={name}>
                <UI.SidebarMenuButton
                  isActive={selected === name}
                  onClick={() => setSelected(name)}
                >
                  <Icon />
                  {name}
                </UI.SidebarMenuButton>
              </UI.SidebarMenuItem>
            ),
          )}
        </UI.SidebarMenu>
      </UI.Sidebar>
    </UI.SidebarProvider>
  );
}

export const examples = [
  demo(
    "Actions",
    "Button",
    <div className={row}>
      <UI.Button onClick={notify("Primary button pressed")}>
        <Plus />
        Create
      </UI.Button>
      <UI.Button variant="secondary" onClick={notify("Saved")}>
        Save
      </UI.Button>
      <UI.Button variant="outline" onClick={notify("Cancelled")}>
        Cancel
      </UI.Button>
    </div>,
  ),
  demo(
    "Feedback",
    "Badge",
    <div className={row}>
      <UI.Badge className="bg-muted text-success">
        <Check />
        Active
      </UI.Badge>
      <UI.Badge className="bg-secondary text-secondary-foreground">
        In review
      </UI.Badge>
      <UI.Badge className="bg-muted text-warning">Pending</UI.Badge>
    </div>,
  ),
  demo(
    "Layout",
    "Avatar",
    <div className="flex -space-x-2">
      {[
        ["JD", "bg-primary text-primary-foreground"],
        ["AM", "bg-secondary text-secondary-foreground"],
        ["SK", "bg-accent text-accent-foreground"],
        ["RL", "bg-primary text-primary-foreground"],
        ["+3", "bg-muted text-foreground"],
      ].map(([name, color]) => (
        <UI.Avatar className="size-12 ring-[3px] ring-card" key={name}>
          <UI.AvatarFallback className={color}>{name}</UI.AvatarFallback>
        </UI.Avatar>
      ))}
    </div>,
  ),
  demo(
    "Forms",
    "Input",
    <div className={width}>
      <UI.Label htmlFor="workflow-name" className="mb-2">
        Workflow name
      </UI.Label>
      <UI.Input
        id="workflow-name"
        className="bg-card"
        placeholder="Enter a name"
      />
    </div>,
  ),
  demo(
    "Actions",
    "Switch",
    <div className="flex items-center gap-5">
      <UI.Switch aria-label="Enabled example" defaultChecked />
      <UI.Switch aria-label="Off example" />
      <UI.Switch aria-label="Disabled example" disabled defaultChecked />
    </div>,
  ),
  demo(
    "Navigation",
    "Tabs",
    <UI.Tabs defaultValue="overview">
      <UI.TabsList>
        {["Overview", "Activity", "Settings"].map((name) => (
          <UI.TabsTrigger key={name} value={name.toLowerCase()}>
            {name}
          </UI.TabsTrigger>
        ))}
      </UI.TabsList>
      <UI.TabsContent value="overview">Project overview</UI.TabsContent>
      <UI.TabsContent value="activity">No recent activity</UI.TabsContent>
      <UI.TabsContent value="settings">Project settings</UI.TabsContent>
    </UI.Tabs>,
  ),
  demo(
    "Actions",
    "Slider",
    <UI.Slider className={width} aria-label="Volume" defaultValue={[62]} />,
  ),
  demo(
    "Feedback",
    "Progress",
    <UI.Progress className={width} value={68} aria-label="Upload progress" />,
  ),
  demo(
    "Actions",
    "Checkbox",
    <div className={row}>
      <UI.Checkbox defaultChecked id="alerts" />
      <UI.Label htmlFor="alerts">Email notifications</UI.Label>
    </div>,
  ),
  demo(
    "Actions",
    "ButtonGroup",
    <UI.ButtonGroup aria-label="File actions">
      {["Copy", "Move", "Share"].map((text) => (
        <UI.Button
          key={text}
          variant="outline"
          onClick={notify(`${text} selected`)}
        >
          {text}
        </UI.Button>
      ))}
    </UI.ButtonGroup>,
  ),
  demo(
    "Actions",
    "Toggle",
    <UI.Toggle variant="outline" aria-label="Toggle bold">
      <Bold />
    </UI.Toggle>,
  ),
  demo(
    "Actions",
    "ToggleGroup",
    <UI.ToggleGroup
      type="single"
      variant="outline"
      defaultValue="Left"
      aria-label="Text alignment"
    >
      {Object.entries({
        Left: AlignLeft,
        Center: AlignCenter,
        Right: AlignRight,
      }).map(([name, Icon]) => (
        <UI.ToggleGroupItem key={name} value={name} aria-label={name}>
          <Icon />
        </UI.ToggleGroupItem>
      ))}
    </UI.ToggleGroup>,
  ),
  demo(
    "Actions",
    "RadioGroup",
    <UI.RadioGroup aria-label="Frequency" defaultValue="Daily">
      {["Daily", "Weekly"].map((text) => (
        <div className="flex items-center gap-2" key={text}>
          <UI.RadioGroupItem id={text} value={text} />
          <UI.Label htmlFor={text}>{text}</UI.Label>
        </div>
      ))}
    </UI.RadioGroup>,
  ),
  demo(
    "Forms",
    "Field",
    <UI.Field className={width}>
      <UI.FieldLabel htmlFor="email">Email address</UI.FieldLabel>
      <UI.Input id="email" type="email" placeholder="name@example.com" />
      <UI.FieldDescription>Used for weekly updates.</UI.FieldDescription>
    </UI.Field>,
  ),
  demo(
    "Forms",
    "InputGroup",
    <UI.InputGroup className={width}>
      <UI.InputGroupAddon>
        <Mail />
      </UI.InputGroupAddon>
      <UI.InputGroupInput aria-label="Recipient" placeholder="Recipient" />
    </UI.InputGroup>,
  ),
  demo(
    "Forms",
    "InputOTP",
    <UI.InputOTP aria-label="Example code" maxLength={4}>
      <UI.InputOTPGroup>
        {[0, 1, 2, 3].map((n) => (
          <UI.InputOTPSlot key={n} index={n} />
        ))}
      </UI.InputOTPGroup>
    </UI.InputOTP>,
    "Input OTP",
  ),
  demo(
    "Forms",
    "Label",
    <UI.Label>
      <File />
      Workflow name
    </UI.Label>,
  ),
  demo(
    "Forms",
    "Textarea",
    <UI.Textarea
      aria-label="Notes"
      placeholder="Add a note…"
      className={width}
    />,
  ),
  demo(
    "Forms",
    "Select",
    <UI.Select defaultValue="Editor">
      <UI.SelectTrigger aria-label="Role" className="w-44">
        <UI.SelectValue />
      </UI.SelectTrigger>
      <UI.SelectContent>
        {["Owner", "Editor", "Viewer"].map((role) => (
          <UI.SelectItem key={role} value={role}>
            {role}
          </UI.SelectItem>
        ))}
      </UI.SelectContent>
    </UI.Select>,
  ),
  demo(
    "Forms",
    "NativeSelect",
    <UI.NativeSelect aria-label="Region">
      <UI.NativeSelectOption>North America</UI.NativeSelectOption>
      <UI.NativeSelectOption>Asia</UI.NativeSelectOption>
      <UI.NativeSelectOption>Europe</UI.NativeSelectOption>
    </UI.NativeSelect>,
  ),
  demo(
    "Forms",
    "Calendar",
    <UI.Calendar
      mode="single"
      className="rounded-xl border border-border [--cell-size:2rem]"
    />,
  ),
  demo(
    "Navigation",
    "Breadcrumb",
    <UI.Breadcrumb>
      <UI.BreadcrumbList>
        <UI.BreadcrumbItem>
          <UI.BreadcrumbLink asChild>
            <Link href="/">Home</Link>
          </UI.BreadcrumbLink>
        </UI.BreadcrumbItem>
        <UI.BreadcrumbSeparator />
        <UI.BreadcrumbItem>
          <UI.BreadcrumbPage>Design system</UI.BreadcrumbPage>
        </UI.BreadcrumbItem>
      </UI.BreadcrumbList>
    </UI.Breadcrumb>,
  ),
  demo(
    "Navigation",
    "Command",
    <UI.Command className="max-w-64 border border-border">
      <UI.CommandInput placeholder="Search actions…" />
      <UI.CommandList>
        <UI.CommandEmpty>No results</UI.CommandEmpty>
        <UI.CommandItem onSelect={notify("Open selected")}>
          <Folder />
          Open
        </UI.CommandItem>
        <UI.CommandItem onSelect={notify("Settings selected")}>
          <Settings />
          Settings
        </UI.CommandItem>
      </UI.CommandList>
    </UI.Command>,
  ),
  demo(
    "Navigation",
    "ContextMenu",
    <UI.ContextMenu>
      <UI.ContextMenuTrigger className="rounded-xl border border-dashed border-input px-6 py-4 text-sm">
        Right-click or hold
      </UI.ContextMenuTrigger>
      <UI.ContextMenuContent>
        <UI.ContextMenuItem onSelect={notify("Copied")}>
          Copy
        </UI.ContextMenuItem>
        <UI.ContextMenuItem onSelect={notify("Duplicate selected")}>
          Duplicate
        </UI.ContextMenuItem>
      </UI.ContextMenuContent>
    </UI.ContextMenu>,
  ),
  demo(
    "Navigation",
    "DropdownMenu",
    <UI.DropdownMenu>
      <UI.DropdownMenuTrigger asChild>
        <UI.Button variant="outline">
          Actions
          <ChevronDown />
        </UI.Button>
      </UI.DropdownMenuTrigger>
      <UI.DropdownMenuContent>
        <UI.DropdownMenuItem onSelect={notify("New file selected")}>
          <File />
          New file
        </UI.DropdownMenuItem>
        <UI.DropdownMenuItem onSelect={notify("New folder selected")}>
          <Folder />
          New folder
        </UI.DropdownMenuItem>
      </UI.DropdownMenuContent>
    </UI.DropdownMenu>,
  ),
  demo(
    "Navigation",
    "Menubar",
    <UI.Menubar>
      {Object.entries({
        File: ["New", "Open"],
        Edit: ["Undo", "Redo"],
        View: ["Zoom in", "Zoom out"],
      }).map(([title, items]) => (
        <UI.MenubarMenu key={title}>
          <UI.MenubarTrigger>{title}</UI.MenubarTrigger>
          <UI.MenubarContent>
            {items.map((item) => (
              <UI.MenubarItem key={item} onSelect={notify(`${item} selected`)}>
                {item}
              </UI.MenubarItem>
            ))}
          </UI.MenubarContent>
        </UI.MenubarMenu>
      ))}
    </UI.Menubar>,
  ),
  demo(
    "Navigation",
    "NavigationMenu",
    <UI.NavigationMenu>
      <UI.NavigationMenuList>
        <UI.NavigationMenuItem>
          <UI.NavigationMenuLink asChild>
            <Link href="/">Home</Link>
          </UI.NavigationMenuLink>
        </UI.NavigationMenuItem>
        <UI.NavigationMenuItem>
          <UI.NavigationMenuLink active href="#NavigationMenu">
            Navigation
          </UI.NavigationMenuLink>
        </UI.NavigationMenuItem>
      </UI.NavigationMenuList>
    </UI.NavigationMenu>,
  ),
  demo("Navigation", "Pagination", <Pages />),
  demo("Navigation", "Sidebar", <MiniSidebar />),
  demo(
    "Overlays",
    "Dialog",
    <UI.Dialog>
      <UI.DialogTrigger asChild>
        <UI.Button>Open dialog</UI.Button>
      </UI.DialogTrigger>
      <UI.DialogContent>
        <UI.DialogHeader>
          <UI.DialogTitle>Project details</UI.DialogTitle>
          <UI.DialogDescription>
            Use a dialog for a focused task.
          </UI.DialogDescription>
        </UI.DialogHeader>
        <UI.DialogClose asChild>
          <UI.Button>Done</UI.Button>
        </UI.DialogClose>
      </UI.DialogContent>
    </UI.Dialog>,
  ),
  demo(
    "Overlays",
    "AlertDialog",
    <UI.AlertDialog>
      <UI.AlertDialogTrigger asChild>
        <UI.Button variant="outline">Show confirmation</UI.Button>
      </UI.AlertDialogTrigger>
      <UI.AlertDialogContent>
        <UI.AlertDialogHeader>
          <UI.AlertDialogTitle>Continue with the demo?</UI.AlertDialogTitle>
          <UI.AlertDialogDescription>
            This example won’t change your data.
          </UI.AlertDialogDescription>
        </UI.AlertDialogHeader>
        <UI.AlertDialogFooter>
          <UI.AlertDialogCancel>Cancel</UI.AlertDialogCancel>
          <UI.AlertDialogAction onClick={notify("Confirmed")}>
            Continue
          </UI.AlertDialogAction>
        </UI.AlertDialogFooter>
      </UI.AlertDialogContent>
    </UI.AlertDialog>,
  ),
  demo(
    "Overlays",
    "Sheet",
    <UI.Sheet>
      <UI.SheetTrigger asChild>
        <UI.Button variant="outline">Open sheet</UI.Button>
      </UI.SheetTrigger>
      <UI.SheetContent>
        <UI.SheetHeader>
          <UI.SheetTitle>Notifications</UI.SheetTitle>
          <UI.SheetDescription>You're all caught up.</UI.SheetDescription>
        </UI.SheetHeader>
      </UI.SheetContent>
    </UI.Sheet>,
  ),
  demo(
    "Overlays",
    "Drawer",
    <UI.Drawer>
      <UI.DrawerTrigger asChild>
        <UI.Button variant="outline">Open drawer</UI.Button>
      </UI.DrawerTrigger>
      <UI.DrawerContent>
        <UI.DrawerHeader>
          <UI.DrawerTitle>Quick actions</UI.DrawerTitle>
          <UI.DrawerDescription>Swipe down to dismiss.</UI.DrawerDescription>
        </UI.DrawerHeader>
        <UI.DrawerFooter>
          <UI.DrawerClose asChild>
            <UI.Button>Close</UI.Button>
          </UI.DrawerClose>
        </UI.DrawerFooter>
      </UI.DrawerContent>
    </UI.Drawer>,
  ),
  demo(
    "Overlays",
    "Popover",
    <UI.Popover>
      <UI.PopoverTrigger asChild>
        <UI.Button variant="secondary">
          <Settings />
          Preferences
        </UI.Button>
      </UI.PopoverTrigger>
      <UI.PopoverContent className="flex items-center justify-between">
        <UI.Label htmlFor="compact">Compact view</UI.Label>
        <UI.Switch id="compact" />
      </UI.PopoverContent>
    </UI.Popover>,
  ),
  demo(
    "Overlays",
    "HoverCard",
    <UI.HoverCard>
      <UI.HoverCardTrigger
        href="https://ui.shadcn.com"
        className="text-primary underline underline-offset-4"
      >
        shadcn/ui
      </UI.HoverCardTrigger>
      <UI.HoverCardContent>
        Open the shadcn/ui documentation.
      </UI.HoverCardContent>
    </UI.HoverCard>,
  ),
  demo(
    "Overlays",
    "Tooltip",
    <UI.Tooltip>
      <UI.TooltipTrigger asChild>
        <UI.Toggle aria-label="Favorite" variant="outline">
          <Star />
        </UI.Toggle>
      </UI.TooltipTrigger>
      <UI.TooltipContent>Toggle favorite</UI.TooltipContent>
    </UI.Tooltip>,
  ),
  demo(
    "Layout",
    "Accordion",
    <UI.Accordion className={width} type="single" collapsible>
      <UI.AccordionItem value="kit">
        <UI.AccordionTrigger>What is in the kit?</UI.AccordionTrigger>
        <UI.AccordionContent>
          Shared controls, layouts and feedback components.
        </UI.AccordionContent>
      </UI.AccordionItem>
    </UI.Accordion>,
  ),
  demo(
    "Layout",
    "AspectRatio",
    <div className="w-full max-w-52">
      <UI.AspectRatio
        ratio={16 / 9}
        className="grid place-items-center rounded-xl bg-secondary"
      >
        <WorkflowIllustration />
      </UI.AspectRatio>
    </div>,
  ),
  demo(
    "Layout",
    "PageHeader",
    <UI.PageHeader
      heading="h2"
      title="Reports"
      className="mb-0 w-full"
      headingClassName="text-xl"
    >
      <UI.Button size="sm" onClick={notify("Report created")}>
        New report
      </UI.Button>
    </UI.PageHeader>,
  ),
  demo(
    "Layout",
    "Card",
    <UI.Card className="w-full max-w-60 gap-2 py-5">
      <UI.CardHeader>
        <UI.CardTitle>Daily summary</UI.CardTitle>
        <UI.CardDescription>Every weekday at 9 AM</UI.CardDescription>
      </UI.CardHeader>
      <UI.CardContent>
        <UI.Badge variant="secondary">Scheduled</UI.Badge>
      </UI.CardContent>
    </UI.Card>,
  ),
  demo(
    "Layout",
    "Collapsible",
    <UI.Collapsible className="text-center">
      <UI.CollapsibleTrigger asChild>
        <UI.Button variant="ghost">
          Details
          <ChevronDown />
        </UI.Button>
      </UI.CollapsibleTrigger>
      <UI.CollapsibleContent className="text-sm">
        Last updated yesterday
      </UI.CollapsibleContent>
    </UI.Collapsible>,
  ),
  demo(
    "Layout",
    "Item",
    <UI.Item variant="outline" className="bg-card">
      <UI.ItemMedia variant="icon">
        <Workflow />
      </UI.ItemMedia>
      <UI.ItemContent>
        <UI.ItemTitle>Order routing</UI.ItemTitle>
        <UI.ItemDescription>4 connected nodes</UI.ItemDescription>
      </UI.ItemContent>
    </UI.Item>,
  ),
  demo(
    "Layout",
    "Kbd",
    <UI.KbdGroup>
      <UI.Kbd>Ctrl</UI.Kbd> + <UI.Kbd>K</UI.Kbd>
    </UI.KbdGroup>,
    "Kbd",
  ),
  demo(
    "Layout",
    "ResizablePanelGroup",
    <div className="h-24 w-full max-w-64">
      <UI.ResizablePanelGroup
        orientation="horizontal"
        className="rounded-xl border border-border bg-card"
      >
        <UI.ResizablePanel className="grid place-items-center">
          Left
        </UI.ResizablePanel>
        <UI.ResizableHandle withHandle />
        <UI.ResizablePanel className="grid place-items-center">
          Right
        </UI.ResizablePanel>
      </UI.ResizablePanelGroup>
    </div>,
    "Resizable",
  ),
  demo(
    "Layout",
    "ScrollArea",
    <UI.ScrollArea className="h-32 w-full max-w-56 rounded-xl border border-border bg-card">
      {Array.from({ length: 10 }, (_, n) => 100 - n).map((run) => (
        <div key={run} className="px-4 py-2 text-sm">
          Run #{run}
        </div>
      ))}
    </UI.ScrollArea>,
  ),
  demo(
    "Layout",
    "Separator",
    <div className="flex h-6 items-center gap-4 text-sm">
      Library
      <UI.Separator orientation="vertical" />
      Workflows
    </div>,
  ),
  demo(
    "Layout",
    "Table",
    <UI.Table>
      <UI.TableHeader>
        <UI.TableRow>
          <UI.TableHead>Name</UI.TableHead>
          <UI.TableHead>Runs</UI.TableHead>
        </UI.TableRow>
      </UI.TableHeader>
      <UI.TableBody>
        {[
          ["Order routing", 42],
          ["Daily report", 17],
        ].map(([name, count]) => (
          <UI.TableRow key={name}>
            <UI.TableCell>{name}</UI.TableCell>
            <UI.TableCell>{count}</UI.TableCell>
          </UI.TableRow>
        ))}
      </UI.TableBody>
    </UI.Table>,
  ),
  demo(
    "Feedback",
    "Alert",
    <UI.Alert className="max-w-72">
      <CircleCheck />
      <UI.AlertTitle>Changes saved</UI.AlertTitle>
      <UI.AlertDescription>Your draft is up to date.</UI.AlertDescription>
    </UI.Alert>,
  ),
  demo(
    "Feedback",
    "Empty",
    <UI.Empty className="gap-2 p-2 md:p-2">
      <UI.EmptyHeader>
        <UI.EmptyMedia variant="icon">
          <Inbox />
        </UI.EmptyMedia>
        <UI.EmptyTitle>No messages</UI.EmptyTitle>
        <UI.EmptyDescription>Your inbox is empty.</UI.EmptyDescription>
      </UI.EmptyHeader>
    </UI.Empty>,
  ),
  demo(
    "Feedback",
    "Skeleton",
    <div className={row}>
      <UI.Skeleton className="size-11 rounded-full" />
      <div className="grid gap-2">
        <UI.Skeleton className="h-3 w-36" />
        <UI.Skeleton className="h-3 w-24" />
      </div>
    </div>,
  ),
  demo("Feedback", "Spinner", <UI.Spinner className="size-8 text-primary" />),
  demo(
    "Feedback",
    "Toaster",
    <UI.Button variant="outline" onClick={notify("Notification delivered")}>
      <Bell />
      Show toast
    </UI.Button>,
    "Sonner",
  ),
  demo(
    "Feedback",
    "StatusBadge",
    <div className={row}>
      <UI.StatusBadge
        status="Running"
        className="rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground"
      />
      <UI.StatusBadge
        status="Failed"
        className="rounded-full bg-muted px-3 py-1 text-sm text-destructive"
      />
    </div>,
  ),
];
export function filterExamples(category: Category, query: string) {
  const term = query.trim().toLowerCase();
  return examples.filter(
    (item) =>
      (category === "All" || item.group === category) &&
      `${item.label} ${item.name} ${item.group}`.toLowerCase().includes(term),
  );
}
