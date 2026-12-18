import "@xyflow/react/dist/style.css";
import type { Metadata } from "next";
import { Builder } from "./Builder";

export const metadata: Metadata = { title: "Workflow builder" };
export default function BuilderPage() {
  return <Builder />;
}
