import { IsString, Matches } from 'class-validator';

export class CloseCashSessionDto {
  @IsString() @Matches(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/) countedBalance!: string;
}
