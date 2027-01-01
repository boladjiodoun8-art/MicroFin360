import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PlatformController } from './platform.controller';

@Module({ imports: [AuthModule, PrismaModule], controllers: [PlatformController] })
export class PlatformModule {}
