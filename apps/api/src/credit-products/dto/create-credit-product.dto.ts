import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class CreateCreditProductDto {
  @IsString() @MinLength(2) @MaxLength(30) code!: string;
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) minAmount!: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) maxAmount!: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 6 }) @Min(0) annualRate!: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 0 }) @Min(1) durationMin!: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 0 }) @Min(1) durationMax!: number;
  @IsIn(['DAILY', 'WEEKLY', 'MONTHLY']) installmentUnit!: string;
  @IsIn(['FLAT', 'DECLINING_BALANCE']) calculationMethod!: string;
}
