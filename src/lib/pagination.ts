export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

export function parsePagination(url: string) {
  const params = new URL(url).searchParams;
  const requested = Number(params.get("limit") ?? DEFAULT_PAGE_SIZE);
  const limit = Number.isFinite(requested)
    ? Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(requested)))
    : DEFAULT_PAGE_SIZE;
  return { limit, cursor: params.get("cursor") || null };
}

export function pageResult<T extends { id: string }>(rows: T[], limit: number) {
  const hasNextPage = rows.length > limit;
  const data = hasNextPage ? rows.slice(0, limit) : rows;
  return {
    data,
    pageInfo: {
      hasNextPage,
      nextCursor: hasNextPage ? data.at(-1)?.id ?? null : null,
    },
  };
}
