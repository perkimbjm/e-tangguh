import { Module } from '@nestjs/common';
import { PersonsModule } from '../persons/persons.module';
import { RegionsModule } from '../regions/regions.module';
import { FiscalYearsModule } from './fiscal-years/fiscal-years.module';
import { HazardZonesController } from './hazard-zones/hazard-zones.controller';
import { HazardZonesRepository } from './hazard-zones/hazard-zones.repository';
import { HazardZonesService } from './hazard-zones/hazard-zones.service';
import { ImportCleanup } from './imports/import-cleanup';
import { ImportValidator } from './imports/import-validator';
import { ImportsController } from './imports/imports.controller';
import { ImportsRepository } from './imports/imports.repository';
import { ImportsService } from './imports/imports.service';
import { RegionMatcher } from './imports/region-matcher';
import { ResidentImportWriter } from './imports/resident-import.writer';
import { ApprovalController } from './residents/approval.controller';
import { ApprovalService } from './residents/approval.service';
import { CompletenessController } from './residents/completeness.controller';
import { CompletenessService } from './residents/completeness.service';
import { CorrectionsController } from './residents/corrections.controller';
import { CorrectionsService } from './residents/corrections.service';
import { ResidentsController } from './residents/residents.controller';
import { ResidentsRepository } from './residents/residents.repository';
import { ResidentsService } from './residents/residents.service';
import { TemplatesController } from './templates/templates.controller';

/** Modul SPM data dasar (US1): kawasan rawan, warga, impor, persetujuan, kelengkapan, koreksi. */
@Module({
  imports: [FiscalYearsModule, PersonsModule, RegionsModule],
  controllers: [
    HazardZonesController,
    TemplatesController,
    ImportsController,
    ApprovalController,
    CompletenessController,
    CorrectionsController,
    ResidentsController,
  ],
  providers: [
    HazardZonesRepository,
    HazardZonesService,
    ResidentsRepository,
    ResidentsService,
    ApprovalService,
    CompletenessService,
    CorrectionsService,
    ImportsRepository,
    ImportsService,
    ImportValidator,
    RegionMatcher,
    ResidentImportWriter,
    ImportCleanup,
  ],
  exports: [ResidentsRepository, HazardZonesRepository],
})
export class SpmModule {}
