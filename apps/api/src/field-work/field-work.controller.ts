import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FieldWorkService } from './field-work.service';
import { CorrectFieldCollectionDto, CreateFieldCollectionDto, ReceiveFieldRemittanceDto, SubmitFieldRemittanceDto } from './dto/field-work.dto';

@Controller('field-work')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FieldWorkController {
  constructor(private readonly fieldWork: FieldWorkService) {}
  @Get('today') @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CREDIT_AGENT', 'CASHIER')
  today(@CurrentUser() user: AuthenticatedUser): Promise<any> { return this.fieldWork.today(user); }
  @Post('collections') @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CREDIT_AGENT')
  collect(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateFieldCollectionDto): Promise<any> { return this.fieldWork.collect(user, body); }
  @Post('remittances') @Roles('BRANCH_MANAGER', 'CREDIT_AGENT')
  submit(@CurrentUser() user: AuthenticatedUser, @Body() body: SubmitFieldRemittanceDto): Promise<any> { return this.fieldWork.submitRemittance(user, body.branchId); }
  @Post('collections/:id/correct') @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER')
  correct(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: CorrectFieldCollectionDto): Promise<any> { return this.fieldWork.correctCollection(user, id, body.amount, body.reason); }
  @Post('remittances/:id/receive') @Roles('ADMIN', 'DIRECTOR', 'CASHIER')
  receive(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: ReceiveFieldRemittanceDto): Promise<any> { return this.fieldWork.receiveRemittance(user, id, body.receivedAmount); }
}
