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
import {
  CredentialConflict,
  CredentialVault,
  InvalidCredential,
  VaultDisabled,
} from "@workflow/credentials";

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
  ) {}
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
