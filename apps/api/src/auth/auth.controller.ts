import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from './current-user.decorator';
import { AuthenticatedUser } from './auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly prisma: PrismaService) {}

  @Post('register')
  register(@Body() body: RegisterDto): Promise<any> { return this.auth.register(body); }

  @Post('accept-invitation')
  acceptInvitation(@Body() body: AcceptInvitationDto): Promise<any> { return this.auth.acceptInvitation(body); }

  @Post('login')
  login(@Body() body: LoginDto): Promise<any> { return this.auth.login(body); }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: AuthenticatedUser): Promise<any> {
    if (user.role === 'SUPER_ADMIN') {
      const account = await this.prisma.user.findFirst({
        where: { id: user.sub, tenantId: null, role: 'SUPER_ADMIN', status: 'ACTIVE' },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, tenantId: true },
      });
      return { success: true, data: account };
    }
    const account = await this.prisma.user.findFirst({
      where: { id: user.sub, tenantId: user.tenantId, status: 'ACTIVE' },
      select: { id: true, email: true, firstName: true, lastName: true, role: true, tenantId: true, branchId: true, tenant: { select: { name: true, currency: true } }, branch: { select: { id: true, name: true, code: true } }, branchAssignments: { where: { branch: { isActive: true } }, select: { isPrimary: true, branch: { select: { id: true, name: true, code: true } } } } },
    });
    return { success: true, data: account };
  }
}