import { IsString, MaxLength, MinLength } from 'class-validator';
export class AcceptInvitationDto {
  @IsString() @MinLength(40) @MaxLength(100) token!: string;
  @IsString() @MinLength(12) @MaxLength(100) password!: string;
}
