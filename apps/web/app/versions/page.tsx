import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import { VersionHistory } from "../../features/versions/VersionHistory";

export const metadata = { title: "Version history" };
export default async function Versions({
  searchParams,
}: PageProps<"/versions">) {
  const { workflow } = await searchParams;
  return (
    <WorkspaceShell page="Version history">
      {typeof workflow === "string" ? (
        <VersionHistory key={workflow} workflowId={workflow} />
      ) : (
        <p role="alert">Choose a workflow from the library.</p>
      )}
    </WorkspaceShell>
  );
}
