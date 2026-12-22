import type { Sql } from "./db";

export const defaultPageSize = 20;
export type PageInfo = { page: number; size: number; total: number; pages: number };

// Newest-first records count down to 1. Static lists and FIFO queues count up.
export function rowNumber(index: number, pagination?: Pick<PageInfo, "page" | "size" | "total">, ascending = false) {
  if (!pagination) return index + 1;
  const offset = (pagination.page - 1) * pagination.size + index;
  return ascending ? offset + 1 : pagination.total - offset;
}

export function pageNumber(value: unknown) {
  return typeof value === "string" && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : 1;
}

export function pageInfo(total: number, requested: number, size = defaultPageSize): PageInfo {
  const pages = Math.max(1, Math.ceil(total / size));
  return { page: Math.max(1, Math.min(pages, requested)), size, total, pages };
}

// Pass a filtered SELECT with a stable ORDER BY (including a unique tie breaker).
// The count and page share the same conditions. Only one page crosses the DB boundary.
export async function queryPage<T>(sql: Sql, requested: number, query: string, params: unknown[] = [], size = defaultPageSize) {
  const { rows: [count] } = await sql.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM (${query}) AS filtered_rows`, params);
  const pagination = pageInfo(count.total, requested, size);
  if (!pagination.total) return { rows: [] as T[], pagination };
  const { rows } = await sql.query<T>(`${query} LIMIT $${params.length+1} OFFSET $${params.length+2}`,
    [...params, size, (pagination.page-1)*size]);
  return { rows, pagination };
}

// Paging through earlier revisions must never change the version being reviewed.
export async function queryHistory<T>(sql: Sql, page: number, query: string, params: unknown[]) {
  const {rows,pagination} = await queryPage<T>(sql,page,query,params);
  const latest = pagination.page === 1 ? rows[0] : (await sql.query<T>(query+" LIMIT 1",params)).rows[0];
  return { rows, pagination, latest, firstVersion:pagination.total-(pagination.page-1)*pagination.size };
}
