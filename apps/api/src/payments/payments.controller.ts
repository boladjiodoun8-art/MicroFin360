import { Body, Controller, Get, Headers, Param, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PaymentsService } from './payments.service';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { OpenCashSessionDto } from './dto/open-cash-session.dto';
import { CloseCashSessionDto } from './dto/close-cash-session.dto';
import { CashMovementDto } from './dto/cash-movement.dto';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('cash/sessions') @Roles('ADMIN', 'DIRECTOR', 'CASHIER')
  open(@CurrentUser() user: AuthenticatedUser, @Body() dto: OpenCashSessionDto): Promise<any> { return this.payments.openSession(user, dto); }

  @Get('cash/sessions/current') @Roles('ADMIN', 'DIRECTOR', 'CASHIER')
  current(@CurrentUser() user: AuthenticatedUser): Promise<any> { return this.payments.currentSession(user); }

  @Post('cash/sessions/:id/close') @Roles('ADMIN', 'DIRECTOR', 'CASHIER')
  close(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: CloseCashSessionDto): Promise<any> { return this.payments.closeSession(user, id, dto); }

  @Post('cash/movements') @Roles('ADMIN', 'DIRECTOR', 'CASHIER')
  movement(@CurrentUser() user: AuthenticatedUser, @Body() dto: CashMovementDto): Promise<any> { return this.payments.addMovement(user, dto); }

  @Post('credits/:id/disburse') @Roles('ADMIN', 'DIRECTOR')
  disburse(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> { return this.payments.disburse(user, id); }

  @Post('credits/:id/payments') @Roles('ADMIN', 'DIRECTOR', 'CASHIER')
  payment(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Headers('idempotency-key') key: string, @Body() dto: RecordPaymentDto): Promise<any> { return this.payments.recordPayment(user, id, dto, key); }
}
