"use server";
import type { Workflow } from "@workflow/contracts";
import { revalidatePath } from "next/cache";

const endpoint = () =>
  new URL("/workflows", process.env.API_URL ?? "http://127.0.0.1:3001");

export async function listWorkflows(): Promise<Workflow[] | null> {
  try {
    const res = await fetch(endpoint(), {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) return await res.json();
  } catch {}
  return null;
}

export async function changeWorkflow(
  form: FormData,
): Promise<{ error: string } | { workflow: Workflow | null }> {
  const id = form.get("id");
  const deleting = form.get("action") === "delete";
  if ((deleting || id) && !/^[a-f0-9-]{36}$/.test(String(id)))
    return { error: "Invalid workflow ID." };
  try {
    const url = endpoint();
    if (id) url.pathname += `/${id}`;
    const response = await fetch(url, {
      method: deleting ? "DELETE" : id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: deleting
        ? undefined
        : JSON.stringify({
            name: form.get("name"),
            description: form.get("description"),
            steps: form.getAll("step"),
          }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      if ([400, 404, 409].includes(response.status)) {
        const error = await response.json();
        return { error: String(error.message) };
      }
      return { error: "Could not save changes. Please try again." };
    }
    const workflow = deleting ? null : await response.json();
    revalidatePath("/");
    return { workflow };
  } catch {
    return {
      error: "Could not reach the API. Check the connection and try again.",
    };
  }
}
