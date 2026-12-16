export type AgendaView = "day" | "week" | "month" | "range";
export const CLIENT_PAGE_SIZE = 40;

export function todayInput() {
  return new Date().toISOString().slice(0, 10);
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function rangeForView(view: AgendaView, anchor: string) {
  const base = new Date(`${anchor}T12:00:00Z`);
  if (view === "day") return { from: anchor, to: anchor };
  if (view === "week") {
    const start = new Date(base);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    return { from: dateKey(start), to: dateKey(end) };
  }
  return {
    from: dateKey(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 1, 12))),
    to: dateKey(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0, 12))),
  };
}

// Keep the same UTC date keys the existing agenda filters use; end is exclusive.
export function agendaBounds(from: string, to: string) {
  const end = new Date(`${to}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start: `${from}T00:00:00.000Z`, end: end.toISOString() };
}

export function clientPageBounds(page: number) {
  return { first: page * CLIENT_PAGE_SIZE, last: (page + 1) * CLIENT_PAGE_SIZE - 1 };
}

export function clientSearchFilter(term: string) {
  // Escape LIKE wildcards and remove PostgREST grammar, not SQL interpolation.
  const safe = term.trim().replace(/[(),"\\]/g, " ").replace(/[%_*]/g, "").trim();
  if (!safe) return null;
  const filters = [`name.ilike.%${safe}%`, `phone.ilike.%${safe}%`, `email.ilike.%${safe}%`];
  const digits = safe.replace(/\D/g, "");
  if (digits && !/[a-zA-Z@]/.test(safe)) filters.push(`phone_normalized.ilike.%${digits}%`);
  return filters.join(",");
}