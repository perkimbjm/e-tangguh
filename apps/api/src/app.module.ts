import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';
import { CsrfGuard } from './common/guards/csrf.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { SessionGuard } from './common/guards/session.guard';
import { ConfigModule } from './config/config.module';
import { CryptoModule } from './crypto/crypto.module';
import { DbModule } from './db/db.module';
import { HealthController } from './health.controller';
import { AuditInterceptor } from './modules/audit/audit.interceptor';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { FilesModule } from './modules/files/files.module';
import { PersonsModule } from './modules/persons/persons.module';
import { RegionsModule } from './modules/regions/regions.module';
import { FiscalYearsModule } from './modules/spm/fiscal-years/fiscal-years.module';
import { SpmModule } from './modules/spm/spm.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule,
    DbModule,
    CryptoModule,
    AuditModule,
    AuthModule,
    FilesModule,
    RegionsModule,
    UsersModule,
    PersonsModule,
    FiscalYearsModule,
    SpmModule,
  ],
  controllers: [HealthController],
  providers: [
    // Urutan guard: sesi → CSRF → peran (default ditolak).
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useExisting: AuditInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
