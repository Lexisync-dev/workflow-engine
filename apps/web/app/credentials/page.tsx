import { WorkspaceShell } from "../../components/WorkspaceShell";
import { CredentialManager } from "../../features/credentials/CredentialManager";

export const metadata = { title: "Credentials" };

export default function CredentialsPage() {
  return (
    <WorkspaceShell page="Credentials">
      <CredentialManager />
    </WorkspaceShell>
  );
}
