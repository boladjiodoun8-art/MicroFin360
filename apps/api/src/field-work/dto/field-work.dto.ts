import { IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class CreateFieldCollectionDto {
  @IsUUID() creditId!: string;
  @IsUUID() idempotencyKey!: string;
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/) amount!: string;
}
export class SubmitFieldRemittanceDto {
  @IsUUID() branchId!: string;
}
export class ReceiveFieldRemittanceDto {
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/) receivedAmount!: string;
}

export class CorrectFieldCollectionDto {
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/) amount!: string;
  @IsString() @MaxLength(500) reason!: string;
}
