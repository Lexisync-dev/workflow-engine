import { z } from "zod";

export const CredentialKindSchema = z.enum(["apiKey", "bearer", "webhook"]);
export type CredentialKind = z.infer<typeof CredentialKindSchema>;
export const CredentialIdSchema = z.uuid();
export const CredentialReferenceSchema = z.strictObject({
  credentialId: CredentialIdSchema,
});
const secret = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^[!-~]+$/);
export const CreateCredentialSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[^\p{Cc}]+$/u),
  kind: CredentialKindSchema,
  secret,
});
export const RevokeCredentialSchema = z.strictObject({
  revision: z.int().positive().max(2147483646),
});
export const ReplaceCredentialSchema = RevokeCredentialSchema.extend({
  secret,
});
export interface CredentialMetadata {
  id: string;
  name: string;
  kind: CredentialKind;
  revision: number;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}
export interface CredentialList {
  enabled: boolean;
  credentials: CredentialMetadata[];
}
export interface CredentialUse {
  credentialId: string;
  workflowId: string;
  name: string;
  version: number;
  published: boolean;
}
