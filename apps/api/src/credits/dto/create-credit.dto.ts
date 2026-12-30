import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class CreateCreditDto {
  @IsUUID() clientId!: string;
  @IsUUID() creditProductId!: string;
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsUUID() assignedAgentId?: string;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) principalAmount!: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}