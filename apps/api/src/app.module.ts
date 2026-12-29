import { Controller, Get, Module } from '@nestjs/common';

@Controller('health')
class HealthController {
  @Get()
  getHealth(): { success: true; data: { service: string; status: string } } {
    return {
      success: true,
      data: { service: 'microfin360-api', status: 'ok' },
    };
  }
}

@Module({
  controllers: [HealthController],
})
export class AppModule {}
