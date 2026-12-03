# Compartir la preferencia de visibilidad del catálogo con ExercisePicker

Hace que `Choose from library` (Free Training) y el selector de ejercicios del bloque Work respeten la misma
política de visibilidad que la página Exercises. Fuente: `docs/report-exercise-picker-visibility.md`.
No toca la colección completa de `useExercises()`, ni datos guardados, ni Supabase.

## Specs

- **S1.** Con el switch apagado, las opciones nuevas excluyen los ejercicios del catálogo abierto:
  "Ejercicios no pertenecientes al catálogo abierto; se excluyen los compartidos identificados por `isSharedExercise`."
- **S2.** Con el switch encendido, se incluyen los ejercicios del catálogo
  "salvo los ocultados individualmente" (`workoutapp-hidden-catalog-exercises`).
- **S3.** "Ejercicio propio — Sigue disponible aunque el switch esté desactivado." y un ejercicio de comunidad
  no catalogado ("Community" y "open source" no son categorías equivalentes) también sigue disponible.
- **S4.** "Ejercicio abierto marcado como favorito — No reaparece si lo excluye la preferencia. El favorito se conserva."
- **S5.** "Ejercicio ya asignado a un workout o registro, ahora oculto — Su referencia, nombre, imagen y ficha siguen
  resolviéndose. No aparece como opción nueva por el solo hecho de estar asignado."
- **S6.** "Sin preferencias guardadas se conserva el catálogo visible por defecto." Única fuente de verdad:
  `show-open-source-exercises` con formato `String(checked)` (solo `'false'` desactiva) y
  `workoutapp-hidden-catalog-exercises` con JSON de array de IDs string. Claves y formatos sin cambios.
- **S7.** "Una única fuente de estado compartida por las instancias montadas en la misma pestaña", notificación
  inmediata tras una actualización local, y relectura ante `storage` "considerando ambas claves y `event.key === null`
  para `localStorage.clear()`".
- **S8.** "Acceso seguro durante SSR: no acceder a `window` al importar el módulo ni provocar diferencias de hidratación."
  Más un estado de inicialización: "No mostrar fugazmente todas las opciones mientras se carga una preferencia guardada
  en `false`."
- **S9.** "Manejo de almacenamiento inaccesible y de JSON inválido sin romper la UI." El switch "puede seguir funcionando
  en memoria durante la visita si falla la escritura en almacenamiento"; las operaciones de ocultar/restaurar conservan
  su booleano y "no anunciar persistencia exitosa cuando falla la escritura".
- **S10.** La regla reutiliza `isSharedExercise` "no reemplazar el clasificador por `visibility === 'community'`, por
  `!isOwned` ni por un chequeo aislado de `source`" y conserva la precedencia `isShared` → `source`.
- **S11.** "No filtrar globalmente `useExercises().exercises`": el selector resuelve `selectedExercise` y su minipreview
  desde la colección completa, y `clearOrphans` sigue usando los IDs completos.
- **S12.** "Las vistas de Exercises no evaden la política de catálogo": la política se aplica antes del filtro de vista
  All/My/Community.
- **S13.** "Si el catálogo oculto deja el selector sin opciones, mostrar un estado vacío comprensible." Sin switch local
  y sin re-habilitar el catálogo en silencio.

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1-S13 | inline | RED: tests de la regla pura, del store y del selector |
| T2 | S6-S10 | inline | store compartido `useExerciseCatalogPreferences` + regla `exercise-catalog-visibility` |
| T3 | S1-S5, S11-S13 | inline | conectar `ExercisePicker`, `ExercisesPage` y adaptar `useHiddenCatalogExercises` |
| T4 | S1-S13 | inline | verificación: vitest focalizado + suite + `tsc --noEmit` |

## Log

- **L1.** Pedido original del usuario (verbatim):

  ```
  E:\Proyectos\WorkOutApp\docs\report-exercise-picker-visibility.md 

  E:\Proyectos\WorkOutApp\docs\report-exercise-demonstration-compression.md


  Necesito aplicar estas dos mejoras a la app
  ```

- **L2.** Alcance elegido por el usuario: "Ambas, en orden: 1 y después 2 (local)". La feature 2 se documenta aparte
  en `odd/tasks/exercise-demonstration-compression.md`.
- **L3.** Entregado en el commit `713d2e1` (`feat(exercises): share catalog visibility with every exercise picker`),
  rama `feat/exercise-catalog-visibility-and-demo-compression`. Evidencia: 68 tests focalizados verdes, 97 con los de
  integración (`FreeTrainingForm`, `IntervalDetailSheet`, `FreeTrainingSessionDetail`), `tsc --noEmit` limpio y suite
  completa 851 passed. Los 10 fallos restantes son preexistentes del entorno Node 26 (`localStorage` indefinido en
  jsdom) en `useLocalStorage.test.ts` y `export-data.test.ts`, y pasan con
  `NODE_OPTIONS=--no-experimental-webstorage`. Evaluación nativa: tier medium, `reviewDue: false`.
