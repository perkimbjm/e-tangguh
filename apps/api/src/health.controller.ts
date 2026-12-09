import { Controller, Get } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Public } from './common/decorators/roles.decorator';
import { DbService } from './db/db.module';

@Controller('health')
export class HealthController {
  constructor(private readonly dbs: DbService) {}

  /** Pemeriksaan kesehatan untuk pemantauan; tidak memuat data apa pun. */
  @Get()
  @Public()
  async check() {
    await this.dbs.root.execute(sql`select 1`);
    return { status: 'ok' };
  }
}
