<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Management list reads (agenda, clients, finance, reports, services usage, ledger) must go through `fetchAllRows` (`src/modules/supabase/fetch-all.ts`) with a stable `.order("id")` tie-breaker. Why: the database returns at most 1000 rows per query, silently hiding newer records.
- Management GET handlers in `src/modules/mvp/server.ts` read via `managementReader(context, roles)` after `tenantContext()`, always filtering by the context `tenantId`. Why: row-by-row policy checks time out for large companies and crash the page.
