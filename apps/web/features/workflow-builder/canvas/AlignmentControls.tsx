import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workflow/ui";
import { useViewport } from "@xyflow/react";
import {
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  Columns3,
  LayoutGrid,
  Rows3,
} from "lucide-react";
import s from "../builder.module.css";
import { useBuilderStore } from "../stores/useBuilderStore";

export function AlignmentGuides() {
  const guides = useBuilderStore((state) => state.guides);
  const { x, y, zoom } = useViewport();
  if (!guides.length) return null;
  return (
    <div className={s.guides} aria-hidden="true">
      {guides.map(({ axis, at, start, end }) => {
        const length = (end - start) * zoom + 24;
        return (
          <span
            key={axis}
            style={
              axis === "x"
                ? {
                    left: x + at * zoom,
                    top: y + start * zoom - 12,
                    height: length,
                    borderLeft: "1px dashed",
                  }
                : {
                    left: x + start * zoom - 12,
                    top: y + at * zoom,
                    width: length,
                    borderTop: "1px dashed",
                  }
            }
          />
        );
      })}
    </div>
  );
}

export function ArrangeItems({ count }: { count: number }) {
  const arrange = useBuilderStore((state) => state.actions.arrange);
  return (
    <>
      <DropdownMenuItem onSelect={() => arrange("row")}>
        <Columns3 />
        Arrange in a row
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => arrange("column")}>
        <Rows3 />
        Arrange in a column
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={count < 3}
        onSelect={() => arrange("horizontal")}
      >
        <AlignHorizontalSpaceBetween />
        Distribute horizontally
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={count < 3}
        onSelect={() => arrange("vertical")}
      >
        <AlignVerticalSpaceBetween />
        Distribute vertically
      </DropdownMenuItem>
    </>
  );
}

export function ArrangeMenu({
  count,
  disabled,
}: {
  count: number;
  disabled: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          title="Arrange selected nodes"
          aria-label="Arrange selected nodes"
          disabled={disabled}
        >
          <LayoutGrid />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <ArrangeItems count={count} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
