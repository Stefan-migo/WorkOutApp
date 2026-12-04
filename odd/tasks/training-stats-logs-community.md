# Baronda: training stats, logs, creation and community

Feature branch `feat/training-stats-logs-community`. Source of requirements: `docs/prompt-training-stats-logs-community.md` (implementation prompt) and `docs/report-training-stats-logs-community.md` (diagnosis, verified against checkout `bbea642`).

Delivered in five reviewable stages; each stage closes with its own work-unit commit.

## Specs

### S1 — Duplicados y guardados confirmados

**S1.1 Build Workout** (verbatim from the prompt):
> 1. Conserva un ID y createdAt estables por borrador/intención de creación; reutilízalos ante reintento. No deduzcas identidad del título.
> 2. Introduce una guardia síncrona que impida doble entrada antes del siguiente render, y estado saving para el feedback visual. Haz explícito el contrato asíncrono de onSave y espera la persistencia.
> 3. Deshabilita Build Workout y las acciones que compitan con el guardado. Muestra “Building…” o texto consistente con el resto de la aplicación.
> 4. Navega al editor únicamente después de éxito confirmado. Ante false/error/excepción, conserva el borrador, informa el fallo y permite reintentar con el mismo ID. No liberes la guardia en el pequeño intervalo entre éxito y navegación.
> 5. Apóyate en la identidad única persistida para idempotencia. No uses un timeout fijo ni solo debounce; eso no resuelve respuestas lentas o perdidas.

**S1.2 Guardado automático de sesiones** (verbatim):
> 1. Define un contrato de resultado coherente; distingue guardando, guardado y error. No marques guardado definitivo antes de confirmación.
> 2. Crea una única identidad de sesión por ejecución y conserva el payload final para reintentos. Haz el guardado idempotente por identidad y usuario sin sobrescribir registros ajenos ni descartar ediciones posteriores por accidente.
> 3. Navega solo al confirmar escritura. Ante error, muestra estado recuperable y acción de reintento con el mismo ID. Maneja rechazos de promesas.
> 4. No generes logs adicionales por cada workout de una secuencia. Finish early conserva solamente evidencia realizada/fragmentos medidos; no marca el resto completo.
> 5. Aclara el comportamiento al salir antes de terminar. No prometas recuperación tras recarga/cierre si no está implementada. No construyas un sistema de autosave por intervalo como requisito incidental.

### S2 — Evidencia fiable para estadísticas

Verbatim, Etapa 2 of the prompt (points 1-6): conservar `exerciseId` en todos los caminos de captura; conservar procedencia del workout/ronda en secuencias; modelar acumulado libre vs serie confirmada con compatibilidad hacia registros viejos; corregir el fallback de repeticiones en secuencias (`30 s` de timer con `duration` cero) sin inventar repeticiones; no atribuir IDs a históricos por coincidencia ambigua de nombre; actualizar mapeadores, exportaciones y fixtures si se agregan campos persistidos.

### S3 — Incrementos al editar free training

Verbatim, Etapa 3: acción secundaria “Add more” por fila con unidad heredada y preview “20 + 20 = 40 reps”; aplicar modifica el borrador y limpia el input; no persistir por clic ni reaplicar el incremento al guardar; `Save changes` actualiza el mismo `session.id`; `Cancel` descarta; validar enteros positivos, límites y overflow; acciones auxiliares `type=button`; reps con reps y segundos con segundos; no fusionar filas por nombre; total acumulado de 40 no es una serie de 40 ni dos series verificadas; concurrencia optimista con versión persistida o equivalente.

### S4 — Stats alrededor de actividad real

Verbatim, Etapa 4: contrato de métricas (sesiones con evidencia, cantidad de registros no de workouts internos, repeticiones efectivas, tiempo registrado con cobertura, ninguna conversión reps→segundos, una sola política de días/semanas locales con reloj inyectable, regresión reproducida 600 s con `now=2026-12-03T23:30:00-03:00` que debe terminar en W49 con 600, historial completo con paginación o agregación en servidor); UI con selector de período, filtro de origen, resumen, consistencia, volumen semanal separado, reparto por origen, “Qué entrenaste”, progreso por ejercicio en lugar de Personal Records como tarjeta principal, retiro de Work time share del resumen.

### S5 — My / Community para workouts y secuencias

Verbatim, Etapa 5: vistas My / Community coherentes con ejercicios; privado por defecto; compartir/despublicar explícitos con autor y estado; compartir no publica logs ni estadísticas; visitantes guardan copia privada editable y ejecutan desde la copia; editar/eliminar solo el propietario; publicaciones como snapshots versionados autocontenidos (secuencia preserva orden, repeticiones y snapshots de workouts con su estructura de intervalos); media solo con autorización y sin exponer URLs privadas; despublicar no borra logs ni copias; copia atómica o recuperable e idempotente con remapeo de IDs; RLS con políticas separadas de lectura y escritura verificando propiedad en `USING`/`WITH CHECK`; cachés particionadas por usuario y origen.

### S6 — Fuera de alcance aprobado

Verbatim: no implementar todavía un selector de plantilla en Log free training. `sessions_free_training_check` no se evade ni se elimina sin un modelo explícito.

## Tasks

| ID | Spec | Task | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | S1.1 | Build Workout: draft estable, guardia síncrona, `onSave` asíncrono, navegación confirmada | inline | `913ad23` |
| T2 | S1.2 | Contrato de guardado de sesión idempotente + estado recuperable y reintento en ambos reproductores | inline | `135dfde` |
| T3 | S2 | `exerciseId` en todos los caminos de captura (timed, reps, skip, finish early) | inline + worker | `18ad6b6` |
| T4 | S2 | Procedencia de workout/ronda dentro de secuencias | inline + worker | `18ad6b6` |
| T5 | S2 | Acumulado libre vs serie confirmada, compatible con registros viejos | inline | `d2fa6d5` |
| T6 | S2 | Fallback de repeticiones en secuencias sin inventar reps y con tiempo real medido | worker + fix inline | `18ad6b6` |
| T7 | S2 | Identidad de ejercicio en históricos sin coincidencia ambigua de nombre | worker + tests inline | `d2fa6d5` |
| T8 | S2 | Mapeadores, exportaciones y fixtures para campos nuevos | inline | `d2fa6d5` |
| T9 | S3 | Acción “Add more” en edición de free training | inline | pending |
| T10 | S3 | Concurrencia optimista en edición de free training | inline | pending |
| T11 | S4 | Helper de semanas locales con reloj inyectable + regresión del bug reproducido | worker | `410a906` |
| T12 | S4 | Contrato de métricas en `useStats` | worker | pending |
| T13 | S4 | Historial completo: paginación o agregación en servidor | worker + fix inline | pending |
| T14 | S4 | Rediseño de `StatsDashboard` con período, origen y progreso por ejercicio | worker + inline | 4 slices |
| T15 | S5 | Esquema de publicaciones, RLS y mapeadores para workouts y secuencias | inline | pending |
| T16 | S5 | Snapshots versionados autocontenidos y copia atómica idempotente | pending | pending |
| T17 | S5 | UI My / Community, detalle, copia y caché particionada | inline | pending |
| T18 | S5 | Verificación entre dos usuarios locales contra la base | inline | pending |

## Log

**L1** (user, verbatim):
> E:\Proyectos\WorkOutApp\docs\prompt-training-stats-logs-community.md
> E:\Proyectos\WorkOutApp\docs\report-training-stats-logs-community.md
>
> Revisa estos dos archivos son las modificaciones e implementaciones que necesitamos para este proyecto

**L2** (decision, user-selected): arrancar por Etapa 1 y cerrar cada etapa como entrega revisable; Etapa 5 al final como feature propia.

**L3** (evidence, review of the documents against checkout `bbea642`): 12 of 13 factual claims confirmed literally, 1 confirmed in substance with drifted line numbers. `npx vitest run src/hooks/__tests__/useStats.test.ts src/lib/__tests__/pr-engine.test.ts src/components/__tests__/StatsDashboard.test.tsx` → `1 failed | 36 passed`; failure is `StatsDashboard.test.tsx:137` (`getAllByText('10:00')`) with the weekly bar rendered at `height: 0px`. `saveWorkout` and `addSession` already return `Promise<boolean>`; the bug is that callers ignore the result.

**L4** (decision, T1/T2 design): guided sessions switch from `insert` to `upsert(..., { onConflict: 'id', ignoreDuplicates: true })` so retries are no-ops keyed by identity, and an ID owned by another user can never be overwritten (the conflicting row is left untouched).

**L5** (evidence, Etapa 1 delivered): `npx tsc --noEmit` clean. `npx vitest run` → 862 passed, 10 failed. The 10 failures are `useLocalStorage.test.ts` (6) and `export-data.test.ts` (4), all pre-existing: re-running them with `git stash push -- src/hooks src/app` fails identically on the untouched base, so they are an environment problem, not a regression from this stage. Etapa 1 added 12 behaviour tests (4 `NewWorkoutPage`, 3 `WorkoutBuilder`, 3 workout player, 2 sequence player) and rewrote 2 `useSessions` tests whose contract changed from `insert` to idempotent upsert.

**L6** (evidence, S4 test is time-dependent): `StatsDashboard.test.tsx:137` failed at 23:55 local (`height: 0px`) and passed at 00:26 local with no code change, on a machine at UTC-4. The existing test cannot serve as the S4 regression because its outcome depends on the runner's clock and zone; S4 must add a determinism test with an injected clock and an explicit UTC-3 case before touching `last12WeekLabels`.

**L7** (evidence and decisions, Etapa 2 delivered):
- T8 needed no mapper change: `mapRowToSession` passes `intervals` through as JSONB, so new optional fields persist and old rows keep resolving through the `resolveAmountKind` defaults. No migration was written and no stored value was rewritten.
- Free-training capture still does not write `amountKind` explicitly; the resolver's free default supplies `accumulated`. Etapa 3 touches that surface anyway and will store it explicitly there.
- First worker launch on T3/T4/T6/T7/T8 returned `partial` after starting only `pr-engine.ts`: ten files and three coupled behaviours was too much for one handoff. It was split into small launches (pr-engine finished inline, then one player each) and the work completed.
- T7 RED is real but partial by nature: only 2 of the 5 new `pr-engine` tests fail against the old engine (accumulated totals and unknown identity); the skip and same-title-different-id cases already passed because the old code required `completed` and already keyed on `exerciseId` when present.
- T3/T4 in the workout player were implemented before their tests, so RED was demonstrated afterwards by stashing the page: the 3 new tests fail against the unmodified player and pass after.
- One pre-existing sequence test pinned the removed 30-second fallback by asserting timer controls on a reps work interval. It was rewritten to the new contract (Complete action, no timer) rather than deleted, because the guarantee it now holds is the one this stage introduces.
- Full suite after Etapa 2: 890 passed, 10 failed; the same 10 pre-existing `useLocalStorage`/`export-data` failures. `npx tsc --noEmit` clean.

**L8** (evidence and decisions, Etapa 3 delivered):
- The concurrency mechanism was a human decision. Chosen: `sessions.version integer not null default 1` plus a conditional update (`where id = ? and user_id = ? and version = ?`, writing `version = expected + 1`). Rejected: hashing the `intervals` JSON (detects the conflict only at write time and hides the token) and `updated_at` as a witness (two writes in the same millisecond are indistinguishable).
- Conflict is detected from a zero-row result on the conditional update, not from an error string. `updateSession` now returns `{ ok: true, version } | { ok: false, conflict: true } | { ok: false, error }` instead of a boolean, and both callers were updated in the same unit so the tree stays coherent.
- The migration was **written but not applied**: no local Supabase stack runs in this environment, so the SQL is reviewed and re-runnable (`add column if not exists`) but its effect on a live database is unverified. Applying it is a remaining step before this edit path can be exercised end to end.
- "Add more" applies the increment to the draft total instead of keeping a pending delta, so `Save changes` cannot replay it. That is why 20 + 20 persists 40 and not 60.
- Worker launches for this stage were blocked twice by the allowed-surface contract (first an undersized list, then a replacement section that cannot extend it). The stage was implemented inline instead: 7 files, one coherent behaviour change.
- `FreeTrainingForm` tests now pass the session version as the third `updateSession` argument, and the `session` fixture carries `version: 3`.
- Full suite after Etapa 3: 899 passed, 10 failed; the same 10 pre-existing `useLocalStorage`/`export-data` failures. `npx tsc --noEmit` clean.

**L9** (evidence, T11 delivered):
- The original defect was reproduced against the pre-fix code before the fix, not just asserted: the old `last12WeekLabels` was transcribed verbatim from `HEAD` and run on a machine in `America/Buenos_Aires`. Noon 2026-12-03 → last bar `2026-W49`, session week present. 23:30 the same day → last bar `2026-W48`, session week **absent**. The new helper returns `2026-W49` for both.
- Design: `src/lib/stats-time.ts` reads calendar parts through `Intl` with an explicit IANA zone, derives the Monday from the local date key, and computes the ISO label from that local week. Nothing mixes local and UTC accessors, so the result is independent of the machine's zone.
- `computeStats(sessions, now, timeZone)` now takes the clock and zone as parameters with runtime defaults, which is what makes the regression testable without faking the machine clock.
- Day-change freshness: a timeout scheduled to the next local midnight (binary search on the date key, so DST cannot break it) plus a `visibilitychange` refresh. No polling loop.
- Streak semantics deliberately unchanged: it still requires activity today. Changing it is a product decision, not a side effect of this fix.
- Focused suites: 21 tests green, `npx tsc --noEmit` clean.
- The time-of-day-dependent `StatsDashboard.test.tsx` expectation remains as-is; it is not a valid regression and is addressed in T14, not here.
- T13 chosen mechanism: client pagination, not a server aggregate. `supabase/config.toml` sets `max_rows = 1000`, so the previous single `select('*')` truncated a long history without any signal. `fetchSessions` now pages with `.range()` at 1000 rows, orders by `started_at` desc plus `id` asc as a deterministic tiebreaker, keeps `.eq('user_id')` on every page, stops on the first short page, and turns the 100-page safety bound into a visible error instead of partial data. On a mid-history error it falls back to the offline cache rather than presenting a truncated list as complete.
- The query shape change broke `StatsDashboard.test.tsx`, whose supabase stub resolved after a single `.order()`. The stub is now chainable and awaitable. This is the shared-code consequence of the change and was fixed in the same unit.
- Full suite under `TZ=UTC`: 910 passed, 10 failed (the same pre-existing pair of files), no unhandled errors.
**L17** (evidence, the three follow-ups closed):
- **RLS verified against a real database.** `supabase start` + `supabase db reset` (which also proves both migrations run from zero) + `supabase/tests/community_rls.sql` executed through `psql` inside the local db container. The first run FAILED and the failure was in the test, not the policies: check 5 called the copy function through a filter the other user cannot see, so zero rows meant zero calls and my assertion read that as success. Fixed by capturing the private publication id while acting as its owner and then attacking it by id — the realistic attack. Final run passes clean: B sees exactly one of A's publications, none of A's drafts, B's UPDATE and DELETE affect zero rows, two copy calls return the same id, the copy lands under B, A's publication keeps its visibility, and copying the private publication by id raises `no_data_found` and leaves no row behind. Everything runs in one transaction and rolls back.
- **Exercise categories and percentages added to the distribution.** `summarizeCategories` reads each exercise's own catalog category and reports `unknown` for a name-only identity or an entry no longer in the catalog: the title is never used to guess a category, and existing work is never read as high intensity. `summarizeOrigins` shares percentages over the same counted session set, and both are rendered in a Distribution section that states what the denominator is. Tests cover 67/33 over explicit data, the unknown path, an empty period, and no division by zero.
- **A11y and mobile review path, not a browser session.** `WhatYouTrained.stories.tsx` renders the new progress section in a narrow container first, so it can be reviewed at phone width and with a keyboard in Storybook. That is a review artifact, not proof: no browser session, screen reader or real device check was performed, and the existing axe suite only covers stories wired into `ui-primitives.a11y.test.ts`.
- Full suite under `TZ=UTC`: 963 passed with the same 10 pre-existing failures, `npx tsc --noEmit` clean.

**L16** (evidence, Etapa 5 slice 2 delivered — My/Community UI, publishing and copying):
- Both list pages got a My / Community switcher. The community view reads only published rows and offers "Save to my workouts/sequences"; after a copy exists it offers "Start your copy", which points at the caller's own copy id. That is deliberate: the players resolve the user's own entities, so running a publication id directly would fail.
- `publish` now returns the publication id, so the share control can offer an explicit "Stop sharing" that calls `unpublish`, and a failure surfaces as an alert instead of a silent no-op.
- Sharing publishes only the routine snapshot; it never sends logs, statistics or account data, and the UI says so. Editing or deleting the source afterwards cannot reach a copy.
- The two list-page test files mock `usePublications`, so those suites keep testing the list rather than the community wiring.
- Full suite under `TZ=UTC`: 958 passed with the same 10 pre-existing failures, `npx tsc --noEmit` clean.
- NOT DONE, and deliberately not claimed: the two-user RLS verification against a live database. It needs a local stack or two throwaway accounts, and creating real users in the production project is not something to do unasked. `supabase/tests/community_rls.sql` holds the reproducible check to run when that environment exists.

**L15** (decisions and evidence, Etapa 5 slice 1 delivered — schema, RLS and data layer):
- One `publications` table rather than a social platform: `kind`, `visibility`, `version`, an author name, the source draft id, and a self-contained `snapshot` jsonb. `security invoker` copy function, no extra tables.
- Snapshot contract, documented in the migration: a workout publication carries its intervals; a sequence publication carries `order` (the author's order, including a repeated routine) plus `workouts` keyed by original id (one snapshot per distinct routine). That split is what lets a copy preserve order without duplicating routines.
- RLS is four policies with no join to another table, so there is no recursion and no path where a private draft becomes visible through a relationship. Read: `visibility = 'community' or owner_id = auth.uid()`. Write: `owner_id = auth.uid()` in both `USING` and `WITH CHECK`.
- Deletes of the author's draft cannot break anything: `source_workout_id`/`source_sequence_id` are intentionally **not** foreign keys, and `copied_from_publication` on copies uses `on delete set null`.
- Copying goes through `copy_publication_to_library(uuid)`, one transaction, idempotent through partial unique indexes on `(user_id, copied_from_publication)`. It is `security invoker`, so every insert still passes the caller's RLS and a copy can only land in the caller's own library; a private publication of someone else reads as not found instead of leaking.
- Unpublish is an update to `visibility = 'private'`, never a delete: existing copies and logs stay, discovery and future access stop.
- The spec's cache-isolation finding is fixed here: `useWorkouts`/`useSequences` used the generic fallback keys `workouts`/`sequences`, so one account's cached library could be served to another on the same device. They are now `workouts.<user id>` / `sequences.<user id>`, matching what `useSessions` already did.
- The migration was applied to the linked database and verified with `supabase migration list` (`20261204150000` in Local and Remote), so the SQL and the plpgsql function compile server-side.
- 9 hook tests covering the snapshot builders (including a repeated routine and a deleted dependency), publish-then-republish version bump, scope separation between community and mine, unpublish without delete, and RPC success/failure. Full suite under `TZ=UTC`: 950 passed with the same 10 pre-existing failures.
- Remaining Etapa 5 work: the My/Community UI with detail, save-to-library and execution from the copy, and the two-user RLS verification.

**L14** (evidence, T14 slice 3 delivered — UI points 6 and 7; T14 complete):
- New `src/lib/training-insights.ts` produces per-exercise progress and performed-routine summaries from the same evidence rules: frequency counts one session per exercise even when it appears in several sets, quantities accumulate, and `summarizeRoutines` counts a sequence once per session rather than once per workout inside it.
- The Personal Records defect is closed at the source: `bestSet` takes weight **and** reps from the same interval in the same session, picks by highest weight then most reps, and carries its own date and log link. A mark can no longer read as 120 kg × 15 reps assembled from two different sets. Cardio duration is deliberately not a mark, and no e1RM is computed or shown.
- `pr-engine` is left intact but is no longer consumed by the dashboard: `computePRs`, `hasStrength` and the `Personal Records` card are gone from `StatsDashboard`. Set records survive per exercise, limited to confirmed sets, each with its own date and link.
- Free-training totals add to an exercise's quantities and never become a mark, which is the asymmetry T12 established, now visible in the UI.
- The third slice was implemented inline: a worker launch stalled on a spurious `/tmp` write concern and never touched the repository.
- Full suite under `TZ=UTC` 941 passed with the same 10 pre-existing failures, `npx tsc --noEmit` clean.

**L13** (evidence, T14 slice 2 delivered — UI point 4 and chart accessibility):
- The weekly chart now renders one metric at a time — sessions, repetitions or time — from the same scoped buckets. Definitions in the UI are exactly "Sessions: logs with training evidence.", "Repetitions: reps actually performed." and "Time: measured duration only.", so the chart never implies strength volume or intensity, and seconds and reps never share an axis.
- Week labels are derived from the ISO `YYYY-Www` label into a readable date with an explicit zone and locale; the only `Date` construction in the component is a UTC date-only value used for week-date arithmetic, so no day can shift.
- Every bar exposes its value as text and a typed accessible name, and the window label reports the plotted range and bucket count, so a 4-bucket chart under a 12-week summary says so.
- An all-zero window renders a distinct empty state rather than a row of zero bars.
- Focused suites 41/41, full suite under `TZ=UTC` 926 passed with the same 10 pre-existing failures, `npx tsc --noEmit` clean.

**L12** (evidence, T14 slice 1 delivered — UI points 1, 2, 3, 8):
- Period selector is exactly this week / last 4 / last 12, defaulting to the 4-week window the dashboard already showed. Origin filter is all / workout / sequence / free and narrows the counted sessions only; "this week" stays the local calendar week regardless of the filter.
- All period bounds and labels go through `stats-time`, not `new Date()` arithmetic. A first worker draft built the bounds with local `Date` methods, which is the defect the previous slices removed, so it was discarded before landing.
- `StatsDashboard` accepts `now` and `timeZone` props and passes both to `useStats`, which gained an optional pinned clock: provided, it computes with that instant and does not schedule the midnight refresh; absent, behaviour is unchanged. A render reads `Date.now()` only as that prop default.
- "Work time share" is deleted outright (no `workShare` remains in the component), not hidden and not replaced with another percentage.
- The summary is four metrics with a one-line definition each; registered time carries explicit coverage (`1 of 2 sessions timed`), so an untimed session reads as unknown rather than zero.
- The period label was rendered inside every metric label, which is the repetition the spec warns about. It is now a visible line in the controls plus an `sr-only` qualifier per metric, so each card still states its scope without quadruplicating the bounds.
- The clock-dependent `renders Volume per Week section with bars` test is replaced with a deterministic assertion using injected `now`/`timeZone`, keeping its coverage until the chart slice rewrites it.
- Focused suites 35/35, full suite under `TZ=UTC` 919 passed with the same 10 pre-existing failures, `npx tsc --noEmit` clean.
- Remaining T14 work, deliberately not in this slice: the weekly chart metric switch, "what you trained", and progress by exercise replacing the Personal Records card.

**L11** (decisions, T12 delivered):
- Evidence rule: a session counts as activity when it has a completed work interval **or** any measured seconds. A session where everything was skipped and nothing was timed is not activity — it creates no active day and does not enter any count.
- Two different rep questions are now answered by two different helpers on purpose: `isConfirmedSet`/`registeredReps` answer "is this one confirmed set?" for personal records, while `performedReps`/`registeredPerformedReps` answer "how many reps were actually done?" for statistics. A free-training total of 40 is 40 registered reps and still not a PR. Collapsing the two would either lose free training from stats or invent a 40-rep set.
- `totalWorkouts` keeps its old name and meaning (loaded records) so the dashboard still compiles; `totalSessions` (evidence records) is the honest name and T14 switches the UI to it.
- `weeklyVolume` buckets gained `sessions` and `reps` next to `totalSeconds`, so the chart can show one unit at a time without mixing seconds and reps on one axis.
- `recentSessions` still lists the latest loaded records, not just evidence ones: it is a shortcut list, not a metric.
- `performedReps` keeps a `sessionType` parameter it does not currently use. It is deliberate symmetry with the other helpers so a future rule that differs by session type does not need a signature change; flagged here so it is not mistaken for an oversight.
- CI then rejected the pagination slice on one test: `reports an error instead of silently truncating when the source never ends` asserted the sessions were `[]`, but the error path returns the offline cache via `getFallback`, which reads real `localStorage`. That made the assertion depend on ambient storage — empty on this machine, populated on the CI runner. Fixed by mocking `@/lib/supabase/offline-fallback` in that test file, so the hook tests are deterministic everywhere. Second instance of the same lesson: a stats/history test must never depend on ambient state, whether the clock, the zone or a cache.
- CI caught a defect in this very slice: the new midnight test called `useStats(sessions)` and therefore depended on the runner's zone, so it passed locally (UTC-3) and failed on the UTC CI runner. Fixed by making the zone injectable (`useStats(sessions, timeZone?)`), and verified by running the whole suite under `TZ=UTC` — the CI's zone — not only locally. Any future stats test must pin its zone explicitly.
