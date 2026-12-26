"use server";

import {
  CredentialIdSchema,
  type CredentialList,
  type CredentialMetadata,
  type CredentialUse,
} from "@workflow/contracts";
import { request } from "../../lib/api/client";

export async function listCredentials() {
  return request<CredentialList>("credentials");
}

export async function saveCredential(id: string | null, body: unknown) {
  if (id === null)
    return request<CredentialMetadata>("credentials", "POST", body);
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<CredentialMetadata>(`credentials/${id}`, "PUT", body);
}

export async function revokeCredential(id: string, revision: number) {
  if (!CredentialIdSchema.safeParse(id).success)
    return { error: "Invalid credential ID." };
  return request<CredentialMetadata>(`credentials/${id}/revoke`, "POST", {
    revision,
  });
}
export async function credentialUsage() {
  return request<CredentialUse[]>("credentials/usage");
}
