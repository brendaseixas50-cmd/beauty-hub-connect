/**
 * O banco devolve no máximo 1000 linhas por consulta. Empresas com mais
 * atendimentos, clientes ou lançamentos do que isso perdiam os registros
 * excedentes (ex.: a agenda deixava de mostrar os atendimentos mais recentes).
 * Este leitor busca página por página até trazer tudo.
 *
 * A consulta precisa ter uma ordenação estável (termine com `.order("id")`).
 */
export const PAGE_SIZE = 1000;

type PageError = { code?: string; message: string };

export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PageError | null }>,
  pageSize: number = PAGE_SIZE,
): Promise<{ data: T[]; error: PageError | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) return { data: rows, error };
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) return { data: rows, error: null };
  }
}
