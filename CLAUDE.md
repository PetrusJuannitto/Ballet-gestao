# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Mobile-first management app for a ballet school (Ballet Gabriella Bomfim): students (`alunas`), classes (`turmas`), attendance, monthly fees, expenses and contracts. Plain HTML/CSS/vanilla JS with no framework, no build step, no package manager and no tests. The backend is Supabase (Postgres + Auth + RLS + Realtime), loaded from a CDN in `index.html`.

All UI text, identifiers, comments and data fields are in **Brazilian Portuguese**. Keep new code consistent with that.

## Running

- Local: serve the folder with VS Code Live Server (configured on port 5501 in `.vscode/settings.json`). Any static server works. Opening `index.html` via `file://` does not.
- Deploy: GitHub Pages (static files as-is).
- `js/config.js` holds the Supabase URL and the **anon/publishable** key. Never put the `service_role`/secret key in the code.

## Architecture

**No modules: script order matters.** Everything hangs off the global `window.App`, and `index.html` loads scripts in dependency order: supabase-js → `config.js` → `utils.js` → `storage.js` → `finance.js` → `ui.js` → `views/*.js` → `app.js`. A new file must be added to `index.html` in the right spot. Each file is an IIFE that assigns `App.<name>` (`App.utils`, `App.db`, `App.finance`, `App.ui`) or registers a screen in `App.views.<route>`.

**Data layer (`js/storage.js`, `App.db`):** this is the only file that talks to Supabase.
- After login, `loadAll()` pulls every table into an in-memory cache. Reads (`all`, `get`, `config`) are **synchronous** from that cache.
- Writes (`insert`, `update`, `remove`, `removeWhere`, `saveConfig`) change the cache right away and send to Supabase in the background without awaiting. Errors only show a toast.
- Realtime: `subscribe()` applies remote changes to the cache, then `app.js` re-renders (debounced, and deferred while the `<dialog id="modal">` is open).
- Views must only use `App.db` and never call Supabase directly.
- The JSDoc at the top of `storage.js` documents the shape of every collection.

**DB schema: every table is `(id text, dados jsonb, criado_em, atualizado_em)`.** The whole app object lives in `dados`. `fromRow`/`toRow` convert between rows and objects. Adding a field to a record needs no migration. Adding a new **table** does:
1. Add it to `COLLECTIONS` in `storage.js`, and to `OPTIONAL` so existing installs keep working before the SQL is run. Views check `App.db.available(name)`.
2. Add it to `supabase/schema.sql` (fresh installs).
3. Add an incremental `supabase/NN-<name>.sql` script, following `02-despesas.sql`. It must include RLS (`authenticated` only, revoked from `anon`) and the realtime publication.

SQL scripts must be idempotent (`if not exists`, `drop policy if exists`) because users paste them into the Supabase SQL Editor by hand.

**Singleton config:** the `config` table has one row, `id = 'escola'`. It holds the school's details plus `despesasFixas[]` (recurring expense templates). It is merged over `DEFAULT_CONFIG`.

**Business rules (`js/finance.js`, `App.finance`):** these are kept separate from the views.
- At startup, `gerarMes(competencia)` creates the month's fees and `gerarDespesasFixas(competencia)` creates the month's recurring expenses.
- Both are idempotent because they use **deterministic ids** (`m-<alunaId>-<AAAA-MM>` and `f-<fixaId>-<AAAA-MM>`), and `insert` upserts with `ignoreDuplicates`. This is what stops two devices from creating duplicates. Keep this pattern for any auto-generated record.
- A payment with an empty `descricao` is a monthly fee. A non-empty one is a one-off charge (`evento`); see `tipoCobranca`.
- Status (`pago`/`atrasado`/`pendente`) is derived from `pagoEm` and `vencimento`. It is never stored.

**Views (`js/views/*.js`):** each one is `App.views.<route> = { title, render(el), ...state }`.
- Routing is hash-based (`#/alunas`), handled in `app.js`. The route name must match the key in `App.views` and the sidebar `data-route` in `index.html`.
- Views render with template-string `innerHTML` and then bind listeners. Always escape user data with `App.utils.esc`.
- After a write, call `App.refresh()` to re-render.
- Forms and detail views use `App.ui.openForm` and `App.ui.openSheet`. Messages use `App.ui.toast`.

**Conventions:**
- Dates are ISO strings: `AAAA-MM-DD`, and `AAAA-MM` for `competencia` (the billing month).
- Money is stored as a number. Use `utils.money` to format it and `utils.toNumber` to parse pt-BR input.
- Ids come from `utils.uid()`.

## Roles (admin × equipe)

- Table `perfis (user_id, nome, email, papel)` with `papel` set to `admin` or `equipe`. `public.eh_admin()` is used by RLS. A user without a row is treated as `equipe`. See `supabase/03-acessos.sql`.
- RLS: admin can do everything. Equipe can read `turmas`; can select, insert and update `alunas`, `pagamentos` and `presencas` (no delete); and has no access to `despesas`, `contratos` or `config`. For the WhatsApp reminder, equipe reads only the school contact fields through the RPC `config_publica()` (`supabase/04-config-publica.sql`). Any new table must get the same deliberate treatment.
- Front end: `App.db.isAdmin()` is the only switch. `loadAll()` skips admin-only tables for equipe. `app.js` has a route allowlist (`ROTAS_EQUIPE`). Sidebar items use `data-so-admin` and `data-so-equipe`. Hiding something in the UI is not security: the RLS rule must exist too.
- Creating logins needs the service_role key, so it lives only in the Edge Function `supabase/functions/acesso` (which checks that the caller is admin). Call it through `App.db.acessos(acao, dados)`.

## Privacy

The app stores personal data about minors (LGPD). Access always requires login, public sign-up is disabled in Supabase, and RLS blocks `anon`. Do not weaken RLS or add unauthenticated access paths.
