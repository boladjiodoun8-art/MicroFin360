import { IsOptional, IsUUID } from 'class-validator';
export class AssignCreditAgentDto {
  @IsOptional() @IsUUID() assignedAgentId?: string | null;
}
