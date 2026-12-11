import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { PersonsModule } from '../persons/persons.module';
import { RegionsModule } from '../regions/regions.module';
import { FiscalYearCycleController } from './fiscal-years/cycle/fiscal-year-cycle.controller';
import { FiscalYearCycleService } from './fiscal-years/cycle/fiscal-year-cycle.service';
import { RetentionController } from './fiscal-years/retention.controller';
import { RetentionRepository } from './fiscal-years/retention.repository';
import { RetentionService } from './fiscal-years/retention.service';
import { FiscalYearsModule } from './fiscal-years/fiscal-years.module';
import { HazardZonesController } from './hazard-zones/hazard-zones.controller';
import { HazardZonesRepository } from './hazard-zones/hazard-zones.repository';
import { HazardZonesService } from './hazard-zones/hazard-zones.service';
import { ExportsController } from './exports/exports.controller';
import { ExportsService } from './exports/exports.service';
import { EventsExportSource } from './exports/providers/events.provider';
import { OfficerSource } from './exports/providers/form-5a5.provider';
import { ResidentSource } from './exports/providers/resident-source';
import { ImportCleanup } from './imports/import-cleanup';
import { ImportValidator } from './imports/import-validator';
import { ImportsController } from './imports/imports.controller';
import { ImportsRepository } from './imports/imports.repository';
import { ImportsService } from './imports/imports.service';
import { RegionMatcher } from './imports/region-matcher';
import { HazardImportWriter } from './imports/hazard-import';
import { ResidentImportWriter } from './imports/resident-import.writer';
import { AffectedController } from './events/affected.controller';
import { AffectedService } from './events/affected.service';
import { EventOfficersController } from './events/event-officers.controller';
import { EventOfficersService } from './events/event-officers.service';
import { EventsController } from './events/events.controller';
import { EventsRepository } from './events/events.repository';
import { EventsService } from './events/events.service';
import { EquipmentController } from './inventory/equipment.controller';
import { InventoryRepository } from './inventory/inventory.repository';
import { InventoryService } from './inventory/inventory.service';
import { LogisticsController } from './inventory/logistics.controller';
import { OfficerImport } from './officers/officer-import';
import { OfficersController } from './officers/officers.controller';
import { OfficersRepository } from './officers/officers.repository';
import { OfficersService } from './officers/officers.service';
import { UnavailableVolunteerSource, VolunteerSource } from './officers/volunteer-source';
import { RecapController } from './recap/recap.controller';
import { RecapRepository } from './recap/recap.repository';
import { RecapService } from './recap/recap.service';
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

/** Modul SPM data dasar: kawasan rawan, warga, impor, persetujuan, kelengkapan, koreksi (US1); rekap dan ekspor (US2); petugas (US3); kejadian (US4); inventaris (US5); siklus tahun anggaran (US6). */
@Module({
  imports: [FiscalYearsModule, FilesModule, PersonsModule, RegionsModule],
  controllers: [
    HazardZonesController,
    TemplatesController,
    ImportsController,
    ApprovalController,
    CompletenessController,
    CorrectionsController,
    ResidentsController,
    RecapController,
    ExportsController,
    OfficersController,
    EventsController,
    AffectedController,
    EventOfficersController,
    EquipmentController,
    LogisticsController,
    FiscalYearCycleController,
    RetentionController,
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
    HazardImportWriter,
    ImportCleanup,
    RecapRepository,
    RecapService,
    ResidentSource,
    ExportsService,
    OfficerSource,
    EventsExportSource,
    OfficersRepository,
    OfficersService,
    OfficerImport,
    { provide: VolunteerSource, useClass: UnavailableVolunteerSource },
    EventsRepository,
    EventsService,
    AffectedService,
    EventOfficersService,
    InventoryRepository,
    InventoryService,
    FiscalYearCycleService,
    RetentionRepository,
    RetentionService,
  ],
  exports: [ResidentsRepository, HazardZonesRepository],
})
export class SpmModule {}
