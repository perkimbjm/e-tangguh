import { type MergePersonInput, mergePersonSchema } from '@etangguh/shared';
import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { Audit } from '../audit/audit.decorator';
import { MergeService } from './merge.service';

@Controller('spm/persons')
export class PersonsController {
  constructor(private readonly merges: MergeService) {}

  @Post(':id/merge')
  @HttpCode(200)
  @Roles('admin_bpbd', 'super_admin')
  @Audit('person.merge', 'person')
  merge(@Param('id', new ParseUUIDPipe()) id: string, @Body(new ZodValidationPipe(mergePersonSchema)) body: MergePersonInput) {
    return this.merges.merge(id, body.targetId);
  }
}
