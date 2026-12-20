import { Module } from "@nestjs/common";
import { CredentialVault } from "@workflow/credentials";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import { DataSource } from "typeorm";
import { CredentialsController } from "./credentials.controller";

@Module({
  controllers: [CredentialsController],
  providers: [
    {
      provide: CredentialVault,
      inject: [DataSource],
      useFactory: (db: DataSource) =>
        new CredentialVault(db, LOCAL_WORKSPACE_ID),
    },
  ],
})
export class CredentialsModule {}
