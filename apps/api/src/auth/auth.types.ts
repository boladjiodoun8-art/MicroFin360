export interface AuthenticatedUser {
  sub: string;
  tenantId: string;
  role: string;
  branchId: string | null;
  branchIds?: string[];
  email: string;
}