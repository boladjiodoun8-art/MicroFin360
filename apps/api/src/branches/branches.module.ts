import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../auth/roles.guard';
import { BranchesController } from './branches.controller';
import { BranchesService } from './branches.service';
@Module({ imports: [AuthModule], controllers: [BranchesController], providers: [BranchesService, RolesGuard] })
export class BranchesModule {}