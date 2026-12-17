import { BadRequestException, type PipeTransform } from "@nestjs/common";
import { RevisionSchema } from "@workflow/contracts";
export class RevisionPipe implements PipeTransform {
  transform(value: unknown) {
    const revision = RevisionSchema.safeParse(value);
    if (!revision.success)
      throw new BadRequestException("Expected a positive workflow revision.");
    // Preserve graph properties for draft updates.
    return value;
  }
}
