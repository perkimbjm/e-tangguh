import { Module } from '@nestjs/common';
import { FiscalYearsController } from './fiscal-years.controller';
import { FiscalYearsRepository } from './fiscal-years.repository';
import { FiscalYearsService } from './fiscal-years.service';

@Module({
  controllers: [FiscalYearsController],
  providers: [FiscalYearsRepository, FiscalYearsService],
  exports: [FiscalYearsService, FiscalYearsRepository],
})
export class FiscalYearsModule {}
