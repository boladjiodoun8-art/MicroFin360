import { IsIn, IsString, MaxLength, Matches } from 'class-validator';

export class CashMovementDto {
  @IsIn(['INFLOW', 'OUTFLOW']) direction!: string;
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/) amount!: string;
  @IsString() @MaxLength(300) description!: string;
  @IsString() @IsIn(['DEPOSIT', 'WITHDRAWAL']) category!: string;
  @IsString() @MaxLength(120) reference!: string;
}
