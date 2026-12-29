import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FieldWorkService } from './field-work.service';

@Controller('field-work')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FieldWorkController {
  constructor(private readonly fieldWork: FieldWorkService) {}
  @Get('today') @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CREDIT_AGENT', 'CASHIER')
  today(@CurrentUser() user: AuthenticatedUser): Promise<any> { return this.fieldWork.today(user); }
  @Post('collections') @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CREDIT_AGENT')
  collect(@CurrentUser() user: AuthenticatedUser, @Body() body: { creditId: string; amount: string }): Promise<any> { return this.fieldWork.collect(user, body); }
  @Post('remittances') @Roles('BRANCH_MANAGER', 'CREDIT_AGENT')
  submit(@CurrentUser() user: AuthenticatedUser, @Body() body: { branchId: string }): Promise<any> { return this.fieldWork.submitRemittance(user, body.branchId); }
  @Post('remittances/:id/receive') @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CASHIER')
  receive(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: { receivedAmount: string }): Promise<any> { return this.fieldWork.receiveRemittance(user, id, body.receivedAmount); }
}
