import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "../../components/ThemeToggle";
import { CredentialManager } from "./CredentialManager";

export const metadata = { title: "Credentials" };

export default function CredentialsPage() {
  return (
    <main className="mx-auto max-w-4xl px-5 py-6 sm:px-10">
      <header className="mb-12 flex items-center justify-between">
        <Link
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          href="/"
        >
          <ArrowLeft size={16} />
          Workflow Engine
        </Link>
        <ThemeToggle />
      </header>
      <CredentialManager />
    </main>
  );
}
