type Pagination = { page: number; limit: number; total: number };

export function success<T>(data: T) {
  return { data };
}

export function paginated<T>(data: T[], pagination: Pagination) {
  return { data, pagination };
}
