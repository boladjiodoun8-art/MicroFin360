import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FieldWorkController } from './field-work.controller';
import { FieldWorkService } from './field-work.service';

@Module({ imports: [AuthModule], controllers: [FieldWorkController], providers: [FieldWorkService] })
export class FieldWorkModule {}
