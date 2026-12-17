export class QueryCountDto {
  distributorId?: string;
  warehouseId?: string;
  status?: string;
  countType?: string;
  hasVariance?: string | boolean;
  search?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
}
