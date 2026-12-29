import { ArrayUnique, IsArray, IsIn, IsOptional, IsUUID } from 'class-validator';
export class UpdateUserDto {
  @IsOptional() @IsIn(['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CREDIT_AGENT', 'CASHIER', 'TONTINIER']) role?: string;
  @IsOptional() @IsIn(['ACTIVE', 'INVITED', 'DISABLED']) status?: string;
  @IsOptional() @IsUUID() branchId?: string | null;
  @IsOptional() @IsArray() @ArrayUnique() @IsUUID('all', { each: true }) branchIds?: string[];
}
