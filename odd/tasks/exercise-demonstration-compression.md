# Demostraciones de hasta 30 s con archivos livianos (alcance local)

Separa la captura temporal del archivo final, unifica recorte + optimización en una sola pasada y valida la
salida antes de subirla. Fuente: `docs/report-exercise-demonstration-compression.md`.
Alcance acordado con el usuario: **solo recorrido local**; sin transcodificación en servidor, sin cambios de
privacidad, sin migración de medios existentes, sin GIF.

## Specs

- **S1.** "Una captura válida de 30 s que pese más de 3 MiB alcanza la preview/optimización y no se pierde por el
  límite del archivo final." La captura de trabajo usa su propio límite (`MAX_EXERCISE_CAPTURE_BYTES`).
- **S2.** "El archivo permanente pesa como máximo 3 MiB; la API sigue rechazando una salida mayor."
  `MAX_EXERCISE_CLIP_BYTES` y `route.ts` no cambian.
- **S3.** Objetivo de optimización: `TARGET_EXERCISE_CLIP_BYTES` (2 MiB). Se informa "sin afirmar que siempre se alcanza".
- **S4.** "Se conserva todo el rango elegido, a velocidad normal, incluidos el primer y último movimiento."
  Sin recortes silenciosos, sin aceleración, sin reducir solo el tamaño visual.
- **S5.** "La optimización se ejecuta también cuando el usuario no aplica recorte."
- **S6.** "El procesamiento de recorte y compresión debe ser un único recorrido"; como máximo dos perfiles locales,
  el segundo "desde el original, no desde la primera versión degradada".
- **S7.** "Evitar degradar o agrandar un archivo que ya cumpla los requisitos": si la captura sin recorte ya está
  dentro del objetivo, se usa tal cual.
- **S8.** Geometría: "Conservar orientación y relación de aspecto; evitar recortar manos, pies o cabeza.
  No ampliar un origen más pequeño."
- **S9.** "Verificar bytes, duración, ausencia de audio y reproducción de inicio a fin antes de aceptar el resultado."
  Una duración ilegible no se trata como cero ni como prueba de que dura 30 s.
- **S10.** "Si sigue sin cumplir, conservar el borrador y ofrecer el respaldo disponible. Nunca subir el original
  grande al almacenamiento permanente como salida silenciosa."
- **S11.** Ciclo de vida: "cancelación y cierre explícito de recorder, tracks, timers, listeners y frames pendientes en
  todos los caminos: éxito, timeout, error, descarte y cierre del formulario"; "un callback tardío no publica una toma vieja".
- **S12.** Idempotencia: "Reintentar el guardado de los datos del ejercicio no debe recodificar ni volver a subir el
  mismo final ya confirmado"; "Cambiar el rango o reemplazar la toma debe invalidar el resultado correspondiente".
- **S13.** Estado de preparación comprensible ("Preparando demostración…") mientras se procesa.
- **S14.** Sin dependencias nuevas: nada de FFmpeg wasm ni muxers; el recorrido local usa canvas + `MediaRecorder`.

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1-S3, S14 | inline | constantes separadas de captura/objetivo/final |
| T2 | S4, S6, S8, S11 | inline | `renderVideoClip`: una pasada con escalado, fps, bitrate, abort y cierre explícito |
| T3 | S5, S7, S9, S10 | inline | preparador único `prepareExerciseDemonstration` con hasta dos perfiles y validación |
| T4 | S12, S13 | inline | integrar en `useExerciseDemoDraft` + estado de preparación en el diálogo |
| T5 | S1-S14 | inline | verificación: tests focalizados + suite + `tsc --noEmit` |

## Pendiente fuera de este alcance

Mediciones en dispositivos físicos (iPhone/Safari, Android/Chrome, escritorio) exigidas por el reporte §9.
No pueden ejecutarse desde este entorno y quedan explícitamente sin verificar.

## Log

- **L1.** Pedido original del usuario (verbatim):

  ```
  E:\Proyectos\WorkOutApp\docs\report-exercise-picker-visibility.md 

  E:\Proyectos\WorkOutApp\docs\report-exercise-demonstration-compression.md


  Necesito aplicar estas dos mejoras a la app
  ```

- **L2.** Alcance elegido: "Ambas, en orden: 1 y después 2 (local)" — el respaldo de transcodificación en servidor
  queda fuera.
- **L3.** Mapa del pipeline relevado en modo read-only antes de escribir: captura 650 kbps sin audio
  (`ExerciseCamera.tsx:57-59,90`), rechazo de 3 MiB en `recordingFile` dentro del `onstop` de captura y de recorte
  (`exercise-recording.ts:16`), recorte a dimensiones originales con `captureStream(24)` (`:43-47`), memoización por
  identidad del `File` original (`useExerciseDemoDraft.ts:49`), duración optimista `Math.min(limit, elapsed)`
  (`ExerciseCamera.tsx:102`), y recortador que no detiene el recorder en su `finally` (`exercise-recording.ts:80-82`).
- **L4.** Decisiones de implementación:
  - `recordingFile()` valida ahora `MAX_EXERCISE_CAPTURE_BYTES` (15 MiB). El mensaje previo
    `'The clip exceeds 3 MB. Choose a shorter take.'` pasa a `assertFinalClipBytes()`, que es la validación de salida
    final. `MAX_EXERCISE_CLIP_BYTES`, `route.ts` y su mensaje `'Record a demonstration up to 3 MB.'` no cambian.
  - `trimExerciseRecording()` se reemplaza por `renderVideoClip()`: una sola pasada que recorta, escala y recodifica.
    Se elimina la exportación anterior porque su único consumidor era el borrador.
  - El preparador recibe `measureDuration` inyectable para que los tests sean deterministas sin un decoder real;
    en producción usa `measureExerciseClipDuration()` sobre el archivo producido.
  - Si la captura sin recorte ya está dentro del objetivo de 2 MiB se devuelve intacta (S7), y un resultado que no
    cabe en 3 MiB nunca se sustituye por la captura original.
  - `attempts` informa el total de pasadas realizadas, no el índice de la pasada que produjo el archivo aceptado.
- **L5.** Entregado en el commit `6e52b50` (`feat(exercises): optimize demonstrations before uploading them`).
  Evidencia: `tsc --noEmit` limpio, 23 tests nuevos del preparador/borrador/límites verdes y suite completa 851 passed.
  Revisión nativa RDD aprobada, lineage `review-20a2ecf97fb7e801`, autoridad quemada; los hallazgos informativos
  R3-001, R3-002, R4-001, R4-002 y R4-003 quedan como trabajo posterior y no abren corrección.
- **L6.** Pendiente declarado: la matriz de dispositivos físicos del reporte §9 (iPhone/Safari, Android/Chrome,
  escritorio) no se ejecutó. `renderVideoClip` no tiene test automatizado porque jsdom no codifica video; su
  corrección solo se prueba en un dispositivo real.
