import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateCreditDto } from './dto/create-credit.dto';
import { AssignCreditAgentDto } from './dto/assign-credit-agent.dto';
import { CreditsService } from './credits.service';

@Controller('credits')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CreditsController {
  constructor(private readonly credits: CreditsService) {}
  @Post() @Roles('ADMIN', 'DIRECTOR', 'CREDIT_AGENT') create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCreditDto): Promise<any> { return this.credits.create(user, dto); }
  @Get() @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CREDIT_AGENT', 'CASHIER') list(@CurrentUser() user: AuthenticatedUser, @Query('page', new ParseIntPipe({ optional: true })) page = 1, @Query('limit', new ParseIntPipe({ optional: true })) limit = 20, @Query('status') status?: string): Promise<any> { return this.credits.list(user, page, limit, status); }
  @Get(':id') @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CREDIT_AGENT', 'CASHIER') getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> { return this.credits.getOne(user, id); }
  @Patch(':id/assignment') @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER') assignAgent(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: AssignCreditAgentDto): Promise<any> { return this.credits.assignAgent(user, id, dto.assignedAgentId ?? null); }
  @Post(':id/submit') @Roles('ADMIN', 'DIRECTOR', 'CREDIT_AGENT') submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> { return this.credits.transition(user, id, 'submit'); }
  @Post(':id/analyze') @Roles('ADMIN', 'DIRECTOR', 'CREDIT_AGENT') analyze(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> { return this.credits.transition(user, id, 'analyze'); }
  @Post(':id/approve') @Roles('ADMIN', 'DIRECTOR') approve(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> { return this.credits.transition(user, id, 'approve'); }
  @Post(':id/refuse') @Roles('ADMIN', 'DIRECTOR') refuse(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body('reason') reason?: string): Promise<any> { return this.credits.transition(user, id, 'refuse', reason); }
  @Post(':id/cancel') @Roles('ADMIN', 'DIRECTOR') cancel(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body('reason') reason?: string): Promise<any> { return this.credits.transition(user, id, 'cancel', reason); }
}
