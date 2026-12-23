import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { CredentialUse } from "@workflow/contracts";
import {
  CredentialConflict,
  CredentialVault,
  InvalidCredential,
  VaultDisabled,
} from "@workflow/credentials";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import { DataSource } from "typeorm";

function handleError(error: unknown): never {
  if (error instanceof InvalidCredential)
    throw new BadRequestException("Invalid credential details.");
  if (error instanceof CredentialConflict)
    throw new ConflictException(
      "Credential unavailable or changed. Refresh the list.",
    );
  if (error instanceof VaultDisabled) throw new ServiceUnavailableException();
  throw error;
}

@Controller("playground/credentials")
export class CredentialsController {
  constructor(
    @Inject(CredentialVault) private readonly vault: CredentialVault,
    @Inject(DataSource) private readonly db: DataSource,
  ) {}
  @Get("usage") @Header("Cache-Control", "no-store") usage(): Promise<
    CredentialUse[]
  > {
    return this.db.query(
      `SELECT DISTINCT c.id AS "credentialId",w.id AS "workflowId",w.name,v.version_no AS version,v.published FROM workflows w JOIN workflow_versions v ON v.workflow_id=w.id JOIN workflow_nodes n ON n.version_id=v.id JOIN credentials c ON c.workspace_id=w.workspace_id AND c.id::text=n.config->>'credentialId' WHERE w.workspace_id=$1 AND w.archived_at IS NULL AND w.is_playground AND n.kind IN ('httpRequest','webhook') ORDER BY w.name,version DESC`,
      [LOCAL_WORKSPACE_ID],
    );
  }
  @Get()
  @Header("Cache-Control", "no-store")
  list() {
    return this.vault.list();
  }
  @Post()
  create(@Body() body: unknown) {
    return this.vault.create(body).catch(handleError);
  }
  @Put(":id")
  replace(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.vault.replace(id, body).catch(handleError);
  }
  @Post(":id/revoke")
  @HttpCode(200)
  revoke(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.vault.revoke(id, body).catch(handleError);
  }
}
