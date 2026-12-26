import type { Metadata } from "next";
import { Gallery } from "../../features/design-system/Gallery";

export const metadata: Metadata = {
  title: "Design system",
  description: "Browse and try the components in @workflow/ui.",
};
export default function DesignSystemPage() {
  return <Gallery />;
}
