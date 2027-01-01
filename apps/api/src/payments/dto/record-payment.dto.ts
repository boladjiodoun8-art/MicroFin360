import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class RecordPaymentDto {
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/) amount!: string;
  @IsIn(['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER', 'CHEQUE', 'OTHER']) method!: string;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
}
