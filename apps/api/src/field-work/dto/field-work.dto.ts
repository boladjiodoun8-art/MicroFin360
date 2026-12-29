import { IsString, IsUUID, Matches } from 'class-validator';

export class CreateFieldCollectionDto {
  @IsUUID() creditId!: string;
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\\.[0-9]{1,2})?$/) amount!: string;
}
export class SubmitFieldRemittanceDto {
  @IsUUID() branchId!: string;
}
export class ReceiveFieldRemittanceDto {
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\\.[0-9]{1,2})?$/) receivedAmount!: string;
}
