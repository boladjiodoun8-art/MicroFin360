import { IsString, IsUUID, Matches } from 'class-validator';

export class OpenCashSessionDto {
  @IsUUID() branchId!: string;
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/) openingBalance!: string;
}
