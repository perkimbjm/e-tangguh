import {
  type CreateUserInput,
  type SessionUser,
  type SetUserActiveInput,
  createUserSchema,
  setUserActiveSchema,
} from '@etangguh/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { Audit } from '../audit/audit.decorator';
import { UsersService } from './users.service';

@Controller('admin/users')
@Roles('admin_bpbd', 'super_admin')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  @Audit('user.create', 'user')
  create(
    @CurrentUser() actor: SessionUser,
    @Body(new ZodValidationPipe(createUserSchema)) body: CreateUserInput,
  ) {
    return this.users.create(actor, body);
  }

  @Patch(':id/active')
  @Audit('user.set_active', 'user')
  setActive(
    @CurrentUser() actor: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(setUserActiveSchema)) body: SetUserActiveInput,
  ) {
    return this.users.setActive(actor, id, body.isActive);
  }
}
