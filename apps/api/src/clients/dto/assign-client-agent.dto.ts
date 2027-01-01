import { IsOptional, IsUUID } from 'class-validator';
export class AssignClientAgentDto {
  @IsOptional() @IsUUID() assignedAgentId?: string | null;
}
