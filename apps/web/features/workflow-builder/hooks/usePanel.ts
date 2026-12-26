import { usePanelRef } from "@workflow/ui";
import { useState } from "react";
export function usePanel() {
  const ref = usePanelRef();
  const [open, setOpen] = useState(true);
  const expand = () => ref.current?.expand();
  const collapse = () => ref.current?.collapse();
  return {
    open,
    expand,
    collapse,
    toggle: () => (open ? collapse() : expand()),
    props: {
      panelRef: ref,
      collapsible: true,
      onResize: ({ inPixels }: { inPixels: number }) => setOpen(inPixels > 0),
    },
  };
}
