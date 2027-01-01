import { IsEmail, IsString, Length, Matches, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString() @Length(2, 120) institutionName!: string;
  @IsString() @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsString() @Matches(/^[A-Z]{3}$/) currency!: string;
  @IsString() @Length(1, 80) firstName!: string;
  @IsString() @Length(1, 80) lastName!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(12) password!: string;
}