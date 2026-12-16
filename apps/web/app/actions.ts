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

export async function changeWorkflow(form: FormData) {
  const id = form.get("id");
  const deleting = form.get("action") === "delete";
  if ((deleting || id) && !/^[a-f0-9-]{36}$/.test(String(id)))
    return "Invalid workflow ID.";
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
      if (response.status === 400 || response.status === 404) {
        const error = await response.json();
        return String(error.message);
      }
      return "Could not save changes. Please try again.";
    }
  } catch {
    return "Could not reach the API. Check your connection and try again.";
  }
  revalidatePath("/");
  return null;
}
