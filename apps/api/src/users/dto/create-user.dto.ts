import { IsEmail, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { UserRole } from '@prisma/client';
export class CreateUserDto {
  @IsEmail() @MaxLength(180) email!: string;
  @IsString() @MinLength(10) @MaxLength(100) password!: string;
  @IsString() @MinLength(2) @MaxLength(80) firstName!: string;
  @IsString() @MinLength(2) @MaxLength(80) lastName!: string;
  @IsEnum(UserRole) role!: UserRole;
  @IsOptional() @IsUUID() branchId?: string;
}
