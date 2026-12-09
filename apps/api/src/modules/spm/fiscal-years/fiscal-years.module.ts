import { Module } from '@nestjs/common';
import { CopyForwardService } from './copy-forward.service';
import { FiscalYearsController } from './fiscal-years.controller';
import { FiscalYearsRepository } from './fiscal-years.repository';
import { FiscalYearsService } from './fiscal-years.service';

@Module({
  controllers: [FiscalYearsController],
  providers: [FiscalYearsRepository, FiscalYearsService, CopyForwardService],
  exports: [FiscalYearsService, FiscalYearsRepository],
})
export class FiscalYearsModule {}
