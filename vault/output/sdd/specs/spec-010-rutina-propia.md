---
titulo: SPEC-010 · Rutina propia del usuario
tipo: sdd-spec
id: SPEC-010
hito: H3
estado: implementado
version: 0.9.1
fase: 0
prioridad: P1
depende_de: [SPEC-001, SPEC-002, SPEC-003]
creado: 2026-11-27
actualizado: 2026-11-28
deriva_de: [registro-de-decisiones, flujos-de-usuario, fundamentos-de-entrenamiento]
fuentes: []
relacionados: [spec-001-onboarding-y-objetivo, spec-002-plan-y-sesion-del-dia, spec-003-registro-de-entrenamiento, reglas-de-negocio, constitucion, catalogo-de-ejercicios-base]
---

# SPEC-010 · Rutina propia del usuario

## 1. Propósito

Que quien ya entrena con una rutina establecida la siga **tal como la tiene**, y que el bot se ocupe de lo que sí aporta: recordarle la sesión de cada día, registrar cada serie con un toque y contar sus días. El bot deja de ser quien prescribe el entrenamiento y pasa a ser un facilitador de la constancia (ADR-019).

El plan generado de [[spec-002-plan-y-sesion-del-dia]] se conserva para quien no tiene rutina.

## 2. Decisiones del PO (2026-11-27)

| Tema | Decisión |
|---|---|
| Alcance | Conviven las dos fuentes del plan. La rutina propia es la opción por defecto del onboarding; quien no tiene rutina recibe el plan generado como hoy. |
| Entrada | Texto con formato fijo, un mensaje por día, leído por un analizador determinista (sin IA) y confirmado con botones. Exige la enmienda 1.1.0 de la [[constitucion]] (principio IV). |
| Progresión | El bot sugiere la carga y avisa del estancamiento, pero **nunca cambia** ejercicios, series ni repeticiones de la rutina. |
| Seguridad | Con tamizaje previo a la actividad positivo, la rutina propia se puede usar, con un aviso de cuidado fijo. No se aplica la intensidad baja de RN-SEG-002. |
| Unidades de carga | Además de kilogramos, la carga acepta gramos, libras y **unidades libres de la máquina**, como las barras o placas numeradas de una columna de peso. Una unidad libre no tiene masa conocida, pero sirve para comparar: 11 barras es más que 10. Si escribe una carga sin unidad, el bot se la pregunta con botones (RN-RUT-013). |

## 3. Auditoría del alcance

El plan generado es la entrada de casi todo el bot. La estrategia es que la rutina propia produzca **el mismo plan semanal** (`WeeklyPlan`, `PlannedSession`, `PlannedExercise`) que ya consumen los demás módulos, para que el seguimiento no cambie.

### 3.1 No cambia

- Día que cuenta, cierre de días y de semanas, racha, XP, niveles, misiones y logros (SPEC-005).
- Peso corporal, objetivos, mantenimiento y la pantalla de `/progreso` (SPEC-006).
- Motor de política de mensajes, presupuestos, silencio, pausa y planificador (SPEC-007).
- Flujo de la tarjeta de sesión: 1 toque por serie, "La hice tal cual", deshacer y dolor (SPEC-003).
- `/hoy`, "Hoy no puedo" y mover una sesión dentro de la semana (SPEC-002, HU-002-2 y HU-002-3).
- Comida, `/exportar`, `/borrar_datos`, `/privacidad` y `/lab`.

### 3.2 Se adapta

| Módulo | Cambio | Motivo |
|---|---|---|
| `plans/weekly-plan.ts` · `ensureWeek` | Elige entre `generateWeeklyPlan` y `planFromRoutine` según la fuente del plan | RN-RUT-001 |
| `plans/weekly-plan.ts` · `suggestedLoadsFor` | Acepta ejercicios propios y usa el rango de repeticiones del usuario | RN-RUT-007 |
| `sessions/plateau.ts` | Con rutina propia, solo avisa; no ofrece estrategias | RN-RUT-008 |
| `sessions/card.ts` · `exerciseName` y las 8 lecturas de `SESSION_NAMES` | Una función que también devuelve los nombres propios de ejercicios y sesiones. Las pantallas no cambian | RN-RUT-002 |
| `onboarding/` | Pasos nuevos de §7.1; con rutina propia se omiten nivel y minutos | HU-010-1 a 3 |
| `messaging/message-settings.ts` | AJ-04 suma [Rutina] | HU-010-6 |
| `bot/create-bot.ts` | Ruta de texto de la rutina y acción de botón `rt` | RN-RUT-004 |
| `events/schema.ts` | Eventos de §8.5 y la propiedad `source` en `plan_generated` | Constitución IX |
| `sessions/card.ts` · `card-actions.ts` | La carga se muestra con su unidad ("10 barras") y los botones [−kg] [+kg] usan la unidad del ejercicio y su paso | RN-RUT-013 |
| `sessions/records.ts` · `progress/logbook.ts` | Los récords se comparan solo dentro de la misma unidad; el e1RM, solo con kg o lb. PR-02 y BI-04 muestran la unidad | RN-RUT-014 |
| `privacy/export-files.ts` | `series.csv` cambia `carga_kg` por `carga` y `unidad` | RN-INT-002 |

> [!warning] La carga con unidad sí toca el seguimiento
> Hoy la carga es siempre `loadKg`, en 11 archivos del servidor. Aceptar unidades libres obliga a que series, récords, bitácora y exportación guarden y comparen la carga con su unidad. Las pantallas y los flujos no cambian; cambian el texto de la carga y la comparación. Los registros anteriores se leen como kg, sin migración.

### 3.3 Es nuevo

- Dominio: analizador de la rutina (`parseRoutineDay`), validación (`validateRoutine`) y plan desde la rutina (`planFromRoutine`), todos puros.
- Datos: colección `training_routines` y el campo `profile.planSource`.
- Contenido: plantillas RT-01 a RT-09 y alias de los ejercicios del catálogo.

## 4. Historias de usuario

### HU-010-1 · Elegir mi rutina en el inicio (P1)
1. **Dado** el onboarding, **cuando** el usuario toca [Tengo mi rutina], **entonces** el bot le pide sus días y la rutina de cada día, y no le pregunta nivel ni minutos.
2. **Dado** el onboarding, **cuando** toca [Ármame un plan], **entonces** el flujo sigue como en SPEC-001.

### HU-010-2 · Escribir la rutina de cada día (P1)
1. **Dado** el día lunes, **cuando** escribe "Pecho y tríceps" en una línea y debajo "Press banca 4x8-10 @60", **entonces** el bot lo interpreta como la sesión "Pecho y tríceps" con 4 series de 8 a 10 repeticiones y 60 kg.
2. **Dado** una línea sin series ni repeticiones, **cuando** la envía, **entonces** el bot dice qué línea falló y por qué, y no guarda nada de ese día hasta que todas las líneas sean válidas.
3. **Dado** un ejercicio que no está en el catálogo, **cuando** lo escribe, **entonces** el bot pregunta con botones qué trabaja y lo guarda como ejercicio propio.
4. **Dado** una máquina con barras numeradas y sin peso marcado, **cuando** escribe "Aperturas en máquina 3x12 @10 barras", **entonces** el bot guarda la carga como 10 barras, la muestra así en la tarjeta y nunca la convierte a kg.
5. **Dado** "Press banca 4x8 @135 lb", **cuando** lo envía, **entonces** la carga queda en libras y se muestra en libras.
6. **Dado** "Press banca 4x8 @60", sin unidad, **cuando** lo envía, **entonces** el bot le pregunta la unidad con botones y no guarda el día hasta que responda.

### HU-010-3 · Revisar y confirmar mi rutina (P1)
1. **Dado** un día interpretado, **cuando** el bot lo muestra, **entonces** puede tocar [Confirmar] o [Reescribir].
2. **Dado** todos los días confirmados, **cuando** termina el inicio, **entonces** recibe su plan de la semana con sus sesiones y la de hoy, si toca.

### HU-010-4 · Hacer la sesión de mi rutina (P1)
1. **Dado** el lunes con "Pecho y tríceps", **cuando** abre `🏋️ Hoy`, **entonces** ve sus ejercicios en su orden, con sus series y repeticiones, y confirma cada serie con 1 toque.
2. **Dado** que hoy no puede ir al gym, **cuando** elige Casa o Exprés, **entonces** recibe una versión equivalente del catálogo y el día cuenta igual.

### HU-010-5 · Ver la carga sugerida sin que cambie mi rutina (P2)
1. **Dado** que llegó al tope del rango en las últimas P-019 sesiones de un ejercicio, **cuando** abre la sesión, **entonces** la serie viene precargada con el incremento sugerido y su rutina guardada no cambia.
2. **Dado** aperturas en máquina con 10 barras en el tope del rango, **cuando** toca subir, **entonces** la sugerencia es 11 barras.
3. **Dado** que la semana pasada hizo 12 repeticiones con 10 barras, **cuando** hoy hace 12 con 11 barras, **entonces** queda como récord personal de ese ejercicio.
4. **Dado** P-022 sesiones sin progreso en un ejercicio, **cuando** termina la sesión, **entonces** recibe un aviso informativo, sin botones que cambien su rutina.

### HU-010-6 · Editar mi rutina (P2)
1. **Dado** `/ajustes` → [Rutina], **cuando** reescribe el jueves, **entonces** el cambio aplica desde el lunes siguiente y la semana en curso conserva lo registrado.

### HU-010-7 · Cambiar de fuente del plan (P3)
1. **Dado** un usuario con plan generado, **cuando** elige [Usar mi rutina] en `/ajustes`, **entonces** sigue HU-010-2 y HU-010-3 y su rutina aplica desde el lunes siguiente.
2. **Dado** un usuario con rutina propia, **cuando** elige [Usar el plan del bot], **entonces** el bot le pide nivel y minutos y genera el plan desde el lunes siguiente. Su rutina queda guardada.

## 5. Requisitos funcionales

| ID | Requisito |
|---|---|
| FR-010-01 | El sistema DEBE ofrecer en el onboarding la elección entre rutina propia (primera opción) y plan generado (RN-RUT-001). |
| FR-010-02 | El sistema DEBE interpretar el texto de la rutina con un analizador determinista del dominio, sin IA ni red (RN-RUT-004). |
| FR-010-03 | El texto DEBE pasar antes por el detector de expresiones de alerta (RN-SEG-007). |
| FR-010-04 | El sistema DEBE reconocer los ejercicios del catálogo por su nombre o sus alias; los demás se guardan como ejercicios propios con un patrón elegido con botones (RN-RUT-005). |
| FR-010-05 | `planFromRoutine` DEBE ser una función pura que devuelve el mismo `WeeklyPlan` que el generador (RN-RUT-002, RN-RUT-006). |
| FR-010-06 | Ninguna función del sistema DEBE modificar la rutina guardada; solo el usuario la edita (RN-RUT-003). |
| FR-010-07 | La carga precargada DEBE seguir RN-RUT-007 y no se guarda en la rutina. |
| FR-010-08 | El texto que escribe el usuario NO DEBE ir a eventos ni registros (RN-RUT-012, RN-DAT-005). |
| FR-010-09 | `training_routines` DEBE entrar en `/exportar` y en el borrado total (RN-RUT-012). |
| FR-010-10 | La carga DEBE guardarse con su unidad en la rutina y en cada serie, y compararse solo entre registros de la misma unidad (RN-RUT-013, RN-RUT-014). |

## 6. Reglas aplicables

RN-RUT-001 a RN-RUT-014 (nuevas) · RN-PLAN-002, RN-PLAN-007, RN-PLAN-009 y RN-PLAN-010 · RN-ENT-001, RN-ENT-002, RN-ENT-004 y RN-ENT-005 · RN-DQC-001 · RN-SEG-001, RN-SEG-002, RN-SEG-007 y RN-SEG-008 · RN-DAT-005.

Con rutina propia **no aplican** RN-PLAN-001, RN-PLAN-004, RN-PLAN-005 y RN-PLAN-006, que gobiernan el plan generado, ni las estrategias de RN-ENT-003.

## 7. Entradas

### 7.1 Flujo del onboarding con rutina propia

`privacy` → `age` → `goal` → **`plan_source`** → `days` → `time` → `place` → `equipment` → **`routine_day`** (uno por día marcado; al confirmar el último se guarda la rutina y se muestra RT-06) → `pre_activity_screening` → `food_body_screening` → `weight` → `height` → `goal_proposal` → `message_intensity` → `quiet_hours` → `summary`.

- Se omiten `level` y `minutes`.
- `days` reutiliza ON-10 con los límites de P-074. Como P-074 llega hasta 6, siempre queda al menos P-017 día de descanso (RN-RUT-010).
- `equipment` se mantiene: define la versión Casa (RN-RUT-006).
- La rutina en curso se guarda ya interpretada en `users.onboarding.routineDraft` para retomar el inicio donde quedó (FR-001-01); el texto escrito no se guarda (RN-RUT-012). Al guardar la rutina, aplica desde el lunes de la semana en curso.
- Con el tamizaje previo positivo o sin hacer, RT-07 reemplaza a TZ-02 y TZ-03: la rutina no pasa a intensidad baja (RN-RUT-009).

### 7.2 Formato del texto de un día

Un mensaje por día de entreno. Mayúsculas, tildes y espacios repetidos no importan.

```
línea 1 (opcional)   <nombre de la sesión>
línea de ejercicio   <ejercicio> <series>x<repeticiones>[-<repeticiones>] [@<carga> [<unidad>]] [desc <segundos>s | desc <minutos>min]
```

| Elemento | Regla | Ejemplos válidos |
|---|---|---|
| Nombre de la sesión | Primera línea sin el esquema de series. Si falta, la sesión se llama por su día | `Pecho y tríceps` |
| Ejercicio | Texto antes del esquema | `Press banca`, `Curl martillo` |
| Series × repeticiones | Entero, `x`, `X` o `×`, y un entero o un rango con `-` o `–` | `4x8`, `4 x 8-10`, `3×12–15` |
| Carga (opcional) | `@`, un número con punto o coma y, si quiere, una unidad (§7.3) | `@60`, `@ 62,5 kg`, `@135 lb`, `@10 barras`, `@7 placas` |
| Descanso (opcional) | `desc` o `descanso` y un número con `s`, `seg` o `min` | `desc 90s`, `descanso 2min` |

Ejemplo de un día completo:

```
Pecho y tríceps
Press banca 4x8-10 @60
Press inclinado con mancuerna 3x10-12
Aperturas en máquina 3x12 @10 barras
Fondos 3x12
Extensión de tríceps en polea 3x12-15 @7 placas desc 60s
```

### 7.3 Unidades de carga

| Lo que escribe | Unidad guardada | Cómo se trata |
|---|---|---|
| `kg`, `kgs`, `kilo`, `kilos` | `kg` | Masa |
| Un número sin unidad (`@60`) | La que elija | El bot pregunta con RT-10 antes de mostrar RT-03. [Otra] pide la etiqueta con RT-11 |
| `g`, `gr`, `gramos` | `kg` | Se divide entre 1000 al guardar |
| `lb`, `lbs`, `libra`, `libras` | `lb` | Masa en libras. Se guarda y se muestra en libras, sin convertir |
| Cualquier otra palabra: `barras`, `placas`, `nivel`, `pines` | `custom` con su etiqueta | Escala ordinal de la máquina, sin masa conocida. Sirve para comparar, no para sumar kilos |

La etiqueta de una unidad libre se guarda en minúsculas, tal como la escribió, y se muestra después del número ("10 barras"). Cada ejercicio conserva la unidad de su última serie registrada.

### 7.4 Límites (parámetros nuevos)

P-103 a P-112 están en [[parametros]] desde T-110; los incrementos en libras (P-113) y en unidad libre (P-114), desde T-114; el paso en libras de la tarjeta se registra con T-117. Los valores son una propuesta `[supuesto]` para revisión del PO.

| Parámetro | Valor | Para qué |
|---|---|---|
| P-103 · `routine.exercisesPerSession` | 1–12 | Ejercicios por día |
| P-104 · `routine.setsRange` | 1–10 | Series por ejercicio |
| P-105 · `routine.repsRange` | 1–50 | Repeticiones, con mínimo ≤ máximo |
| P-106 · `routine.maxLoad` | 0–500 en kg; 0–1100 en lb; 0–100 en unidad libre | Carga indicada |
| P-110 · `routine.customUnitMaxChars` | 12, solo letras | Etiqueta de una unidad libre |
| P-113 · `routine.lbIncrements` | 5 lb tren superior · 10 lb tren inferior `[V]` | Incremento de RN-RUT-007 en libras |
| P-114 · `routine.customUnitIncrement` | 1 posición | Incremento de RN-RUT-007 en una unidad libre |
| P-115 · `routine.lbStep` | 5 lb `[V]` | Paso de [−lb] [+lb] en la tarjeta; en una unidad libre el paso es P-114 |
| P-107 · `routine.restSecondsRange` | 15–600 | Descanso indicado |
| P-108 · `routine.sessionNameMaxChars` | 24 | Nombre de la sesión |
| P-109 · `routine.exerciseNameChars` | 2–40 | Nombre de un ejercicio |
| P-111 · `routine.customExercisesMax` | 60 | Ejercicios propios por usuario |
| P-112 · `routine.messageMaxChars` | 1500 | Largo del mensaje de un día |

### 7.5 Errores de una línea

El bot responde RT-04 con el número de cada línea que falló y su motivo. Nada se guarda hasta que el día entero es válido.

| Código | Motivo |
|---|---|
| `missing_scheme` | No hay series × repeticiones |
| `extra_text` | Texto que no es carga ni descanso después del esquema ("al fallo") |
| `message_too_long` | El mensaje del día pasa de P-112 (línea 0) |
| `sets_out_of_range` · `reps_out_of_range` | Fuera de los límites de §7.4, o mínimo mayor que máximo |
| `load_invalid` · `rest_invalid` | Carga o descanso mal escritos o fuera de límites |
| `unit_invalid` | Unidad con números o más larga que `routine.customUnitMaxChars` |
| `name_length` | Nombre del ejercicio o de la sesión fuera de límites |
| `too_many_exercises` · `empty_day` | Más ejercicios de los permitidos, o ninguno |
| `time_based` | Repeticiones en segundos (`3x45s`); no se admiten en esta versión |

### 7.6 Botones

Acción nueva `rt` en los datos de botón (`v1:rt:<valor>`), dentro del límite de 64 bytes de Telegram.

| Valor | Uso |
|---|---|
| `own` · `gen` | Elegir la fuente del plan (RT-01) |
| `ok_<día>` · `redo_<día>` | Confirmar o reescribir un día (RT-03) |
| `p_<índice>_<patrón>` | Patrón de un ejercicio propio (RT-05) |
| `u_<índice>_<unidad>` | Unidad de una carga escrita sin unidad: `kg`, `lb`, `barras`, `placas` u `otra` (RT-10) |
| `edit` · `days` · `src` | Menú de [Rutina] en `/ajustes` (RT-09) |

En el inicio, estos valores van en la acción `ob` de su paso (`v1:ob:plan_source:own`, `v1:ob:routine_day:ok_monday`): así un botón de otro paso repite la pregunta actual, como en el resto del inicio. La acción `rt` queda para `/ajustes` (T-115): RT-09 usa `edit` y `src`; [Cambiar días] reutiliza `v1:aj:days`, la pantalla de días de AJ-04; RT-14 usa `w_<día>`; ON-09 y ON-15 dentro de [Usar el plan del bot] usan `lv_<nivel>` y `mn<minutos>`.

## 8. Salidas

### 8.1 Tipos del dominio

```ts
type PlanSource = 'own' | 'generated';

type LoadUnit =
  | { readonly kind: 'kg' }
  | { readonly kind: 'lb' }
  | { readonly kind: 'custom'; readonly label: string }; // "barras", "placas"

interface Load {
  readonly value: number;
  readonly unit: LoadUnit;
}

interface RoutineExercise {
  readonly exerciseCode: string;         // del catálogo, o `U_<SLUG>` si es propio
  readonly customName: string | null;    // solo en los propios
  readonly pattern: MovementPattern;
  readonly sets: number;
  readonly reps: { readonly min: number; readonly max: number };
  readonly load: Load | null;            // la carga que escribió, con su unidad
  readonly restSeconds: number | null;
}

interface RoutineDay {
  readonly weekday: Weekday;
  readonly name: string | null;
  readonly exercises: readonly RoutineExercise[];
}

interface TrainingRoutine {
  readonly days: readonly RoutineDay[];  // entre P-074 días, sin repetir día
}

// Borrador: un ejercicio propio aún sin patrón, o una carga aún sin unidad.
interface RoutineExerciseDraft { /* como RoutineExercise, con pattern y load.unit que pueden ser null */ }

type RoutineDayParse =
  | { ok: true; draft: RoutineDayDraft }
  | { ok: false; errors: readonly { line: number; code: RoutineLineError }[] };

parseRoutineDay(text: string, weekday: Weekday, catalog: readonly RoutineCatalogEntry[]): RoutineDayParse
parseLoadUnit(text: string): { unit: LoadUnit; scale: number } | null   // gramos: scale 0,001
pendingPatterns(draft) · pendingUnits(draft): number[]                   // lo que preguntan RT-05 y RT-10
withPattern(draft, index, pattern) · withUnit(draft, index, unit, scale): RoutineDayDraft | null
resolveRoutineDay(draft): RoutineDay | null                              // null si falta algo
validateRoutine(routine: TrainingRoutine): readonly RoutineIssue[]
formatRoutineLine(exercise, name): string                                // forma canónica (SC-010-2)
planFromRoutine(input: {
  routine: TrainingRoutine;
  weekStart: LocalDate;
  goal: GoalType;                                    // solo para el descanso por defecto (P-078)
  suggestedLoads: Readonly<Record<string, number>>;  // en la unidad de cada ejercicio
  catalog: readonly CatalogExercise[];
  expressExceptions: readonly ExpressException[];
  homeEquipment: readonly string[];
}): WeeklyPlan
plannedLoad(exercise: PlannedExercise): Load        // `load`, o `loadKg` en kg si no lo trae
```

### 8.2 Plan semanal resultante

| Campo de `WeeklyPlan` | Valor con rutina propia |
|---|---|
| `days[].type` | `TRAINING` en los días de la rutina; `REST` en los demás |
| `session.template` | `CUSTOM` (valor nuevo de `SessionTemplate`) |
| `session.name` (campo nuevo) | El nombre que escribió, o `null`. Sin nombre, las pantallas usan el de la sesión `CUSTOM` del [[catalogo-de-ejercicios-base]] §5 |
| `versions.GYM` | Sus ejercicios, en su orden, con sus series y repeticiones |
| `versions.HOME` | Del catálogo, por patrón y equipamiento, como RN-PLAN-010: un ejercicio de casa por cada ejercicio de la rutina, sin repetir, con las series del primero que lo pide. Sin filtro de nivel, porque la rutina propia no pregunta nivel `[supuesto]` |
| `versions.EXPRESS` | Circuito de P-079 con los patrones de la rutina, en su orden, y las excepciones exprés de RN-PLAN-010; dura como máximo P-013 |
| `PlannedExercise.targetReps` | El mínimo de su rango |
| `PlannedExercise.load` (campo nuevo) | La sugerencia de RN-RUT-007 o la carga que escribió, con su unidad; sin carga, 0 kg (peso corporal). El plan generado no lo lleva: su carga es `loadKg`, en kg |
| `PlannedExercise.loadKg` | Hasta T-117, el valor de `load` si la unidad es kg, y 0 si no, para que ninguna pantalla muestre libras o barras como kg. T-117 lo reemplaza por `load` |
| `PlannedExercise.customName` (campo nuevo) | El nombre del ejercicio propio; los del catálogo no lo llevan |
| `PlannedExercise.restSeconds` | El que escribió, o P-078 según su objetivo y el patrón, como el plan generado |
| `nextRotationStart` · `intensity` | `0` · `normal` (RN-RUT-009) |

`planFromRoutine` falla si la semana no empieza en lunes (P-070) o si `validateRoutine` encuentra un problema. Una sesión movida con HU-002-3 conserva su nombre y sus ejercicios.

### 8.3 Datos

| Colección o campo | Contenido | Índices |
|---|---|---|
| `training_routines` | `userId`, `version`, `activeFrom` (fecha local del lunes en que aplica), `days[]` según §8.1, `createdAt`, `replacedAt` | `userId+version` único |
| `users.profile.planSource` | `own` o `generated`. Los usuarios actuales quedan en `generated` | — |
| `planned_sessions.name` | Nombre de la sesión propia (`null` si no tiene); las generadas no lo llevan | — |
| `set_entries.load` | `{ value, unit }` según §8.1, solo cuando la unidad no es kg; entonces `loadKg` lleva 0 y nada que calcule en kg (1RM, progreso, metas) la mezcla. Una serie sin `load` se lee como `{ value: loadKg, unit: kg }` | — |
| `personal_records` | Suma `load` (lb o unidad libre), `customName` y el tipo `load` (sube una unidad libre); un récord solo se compara con otros de su misma unidad | — |

Cada edición crea una versión nueva y cierra la anterior con `replacedAt`: el historial no se pierde. La colección entra en `/exportar` y en el borrado total. [[modelo-de-datos]] v0.10.0 la describe (T-112).

### 8.4 Mensajes (propuesta para [[plantillas-de-mensajes]] con T-113)

| ID | Momento | Texto |
|---|---|---|
| RT-01 | Paso `plan_source` | ¿Ya tienes una rutina que sigues? Me la pasas y te ayudo a cumplirla. Si no, te armo un plan. [Tengo mi rutina] [Ármame un plan] |
| RT-02 | Pedir un día | Escribe tu rutina del {dia}: en la primera línea el nombre de la sesión y debajo un ejercicio por línea, así: Press banca 4x8-10 @60 kg |
| RT-03 | Día interpretado | {dia} · {sesion}:{lineas} ¿Está bien? [Confirmar] [Reescribir] |
| RT-04 | Líneas con error | No entendí estas líneas:{errores} Escribe cada ejercicio con series x repeticiones, por ejemplo Sentadilla 4x6-8. |
| RT-05 | Ejercicio propio | ¿Qué trabaja {ejercicio}? [Pecho] [Hombro] [Espalda: remo] [Espalda: jalón] [Cuádriceps] [Femoral y glúteo] [Una pierna] [Brazos] [Abdomen] |
| RT-06 | Rutina guardada | Listo, tu rutina quedó así:{resumen} Cada día te aviso con tu sesión. |
| RT-07 | Tamizaje positivo con rutina propia `[VALIDAR-PROFESIONAL]` | Por lo que respondiste en el tamizaje, consulta a un médico antes de entrenar fuerte. Tu rutina queda activa: si algo te duele o te sientes mal, detente. |
| RT-08 | Estancamiento con rutina propia | {ejercicio} lleva {sesiones} sesiones sin subir. Tu rutina no cambia; si quieres ajustarla, usa /ajustes. |
| RT-09 | `/ajustes` → [Rutina] | ¿Qué quieres cambiar? [Reescribir un día] [Cambiar días] [Usar el plan del bot] |
| RT-12 | Cambio de la rutina guardado | Listo. Desde el {fecha} tu rutina queda así:{resumen} Esta semana sigue como está, con todo lo que registraste. |
| RT-13 | Vuelta al plan del bot | Listo. Desde el {fecha} te armo el plan con tu nivel y tus minutos. Tu rutina queda guardada. |
| RT-14 | [Reescribir un día] | ¿Qué día quieres reescribir? |
| RT-10 | Carga sin unidad | ¿En qué unidad está la carga de {ejercicio} ({valor})? [kg] [lb] [Barras] [Placas] [Otra] |
| RT-11 | [Otra] en RT-10 | Escribe el nombre de la unidad de tu máquina, por ejemplo pines. |

- RT-05 traduce cada botón a un patrón: Pecho `PUSH_H`, Hombro `PUSH_V`, Espalda: remo `PULL_H`, Espalda: jalón `PULL_V`, Cuádriceps `SQUAT`, Femoral y glúteo `HINGE`, Una pierna `SINGLE_LEG`, Brazos `ARMS`, Abdomen `CORE`.
- Para un usuario con plan generado, RT-09 solo lleva [Usar mi rutina]: reescribir un día o cambiar los días de la rutina no aplican sin rutina. Sus días se cambian con [Días de entreno] de AJ-04, como en T-045.
- RT-10 sale una vez por cada ejercicio con carga sin unidad, en el orden del día. La respuesta a RT-11 sigue las reglas de §7.3 y puede fallar con `unit_invalid`.
- En RT-03, SC-01, PR-02 y BI-04, `{carga}` es el número con su unidad: "60 kg", "135 lb", "10 barras". Los botones [−kg] [+kg] de SC-01 pasan a [−{unidad}] [+{unidad}], con un paso de 1 en las unidades libres.
- En `series.csv` de `/exportar`, la columna `carga_kg` pasa a `carga` y `unidad`.

### 8.5 Eventos ([[plan-de-medicion]] §2, T-116)

| Evento | Propiedades |
|---|---|
| `plan_source_chosen` | `source` (`own`·`generated`) · `origin` (`onboarding`·`settings`) |
| `routine_day_saved` | `exercises` · `customExercises` · `attempts` (mensajes escritos para ese día hasta confirmarlo) |
| `routine_parse_failed` | `errors` · `firstCode` (código de §7.5) |
| `routine_saved` | `trainingDays` · `exercises` · `customExercises` (distintos) · `origin` (`onboarding`·`settings`) |
| `plan_generated` (existente) | Suma `source` (`own`·`generated`) |

Ningún evento lleva nombres de ejercicios ni texto de la rutina. La propiedad se llama `origin` y no `context` porque el esquema de eventos rechaza las claves que contienen `text` (RN-DAT-005). Como el código de un ejercicio propio sale de su nombre, `pr_detected` lo envía como `CUSTOM` (T-114).

## 9. Criterios de éxito

| ID | Criterio |
|---|---|
| SC-010-1 | Cargar una rutina de 5 días con 6 ejercicios cada uno toma ≤ 15 minutos (prueba del fundador). |
| SC-010-2 | Toda línea válida se interpreta igual al escribirla de nuevo en su forma canónica (prueba de propiedades). |
| SC-010-3 | Ninguna función cambia la rutina guardada: 0 diferencias tras generar planes, cerrar semanas y detectar estancamientos (prueba de propiedades). |
| SC-010-4 | Confirmar una serie de la rutina propia sigue costando 1 toque (RN-ENT-001). |
| SC-010-5 | Ninguna carga en unidad libre se convierte a kg ni se compara con otra unidad (prueba de propiedades). |

## 10. Casos límite

- **Ejercicios por tiempo** (`3x45s`): se rechazan con `time_based` en esta versión.
- **Superseries, series descendentes y RIR:** se escriben como ejercicios separados; el bot no las agrupa.
- **Patrón sin versión C:** se compensa como dice RN-PLAN-010.
- **Mover una sesión:** HU-002-3 sigue igual, pero la sesión movida conserva su nombre y sus ejercicios.
- **Usuario actual con plan generado:** sigue igual hasta que elija [Usar mi rutina].
- **Cambio de máquina o de unidad:** si un ejercicio pasa de barras a kg, la comparación de récords y de progresión empieza de nuevo en la unidad nueva; la historia anterior se conserva.
- **Peso corporal:** un ejercicio sin carga no tiene unidad y se compara por repeticiones, como hoy.
- **Estancamiento con rutina propia:** RT-08 sale una sola vez por ejercicio; queda registrado como estrategia `notice` en `exercise_adjustments`, que no cambia ningún plan (RN-RUT-008).
- **Carga sugerida en libras o unidades libres:** desde T-117 cada serie guarda su unidad, y RN-RUT-007 usa solo el historial de esa unidad.
- **1RM en libras:** RN-RUT-014 lo usa para comparar récords en lb, pero la bitácora y `/progreso` solo muestran el 1RM en kg.
- **Día sin versión exprés:** si todos los patrones del día son de los que el catálogo omite en exprés (por ejemplo, un día solo de brazos), la versión C queda vacía y el bot no ofrece [Exprés] ese día (T-114) `[supuesto]`.
- **El mismo ejercicio en dos unidades:** la carga sugerida (RN-RUT-007) solo se aplica en la unidad con que se escribió ese ejercicio la primera vez; en la otra, se precarga lo escrito hasta T-117.

## 11. Riesgos

- **Seguridad (decisión del PO):** permitir la rutina propia con tamizaje positivo deja sin efecto la intensidad baja de RN-SEG-002 para ese caso. RN-RUT-009 y RT-07 quedan `[VALIDAR-PROFESIONAL]` antes de la alfa (Q4).
- **Constitución:** la ruta de texto de la rutina amplía el principio IV (enmienda 1.1.0). El analizador es determinista y el texto pasa primero por el detector de alertas.
- **Medición:** con rutina propia, H02 mide el efecto del recordatorio y del registro, no el de un plan armado por el bot. Para el N-de-1 es una ventaja: A1 y B usan la misma rutina.

## 12. Fuera de alcance

Importar rutinas de otras apps o de archivos, rutinas por bloques o con semanas distintas, ejercicios por tiempo, superseries agrupadas, y sugerencias de la IA sobre la rutina.

## 13. Aclaraciones pendientes

- `[NEEDS CLARIFICATION]` ¿Una edición de la rutina aplica desde el lunes siguiente (propuesta, igual que T-045) o desde mañana para los días sin registros?
- `[NEEDS CLARIFICATION]` ¿Las versiones Casa y Exprés salen del catálogo por patrón (propuesta) o la rutina propia solo tiene la versión Gym?
- `[NEEDS CLARIFICATION]` Valores de los límites de §7.4, incluidos los incrementos en libras.
- ~~`[NEEDS CLARIFICATION]`~~ **Resuelta el 2026-11-27:** una carga escrita sin unidad se pregunta con botones (RT-10); no se asume kg.
- `[NEEDS CLARIFICATION: Q4]` Validación profesional de RN-RUT-009 y RT-07.

## 14. Plan de implementación

Tareas de M11 en [[tareas-fase-0]], de adentro hacia afuera:

1. **T-110 · Dominio:** analizador, validación, unidades de carga y alias del catálogo, con pruebas primero.
2. **T-111 · Dominio:** `planFromRoutine` y versiones Casa y Exprés.
3. **T-112 · Datos:** `training_routines`, `planSource` y `ensureWeek` con las dos fuentes.
4. **T-113 · Onboarding:** pasos nuevos y textos RT-01 a RT-07.
5. **T-114 · Sesión:** nombres propios, carga sugerida y aviso de estancamiento.
6. **T-115 · Ajustes:** [Rutina] en `/ajustes`.
7. **T-116 · Medición:** eventos de §8.5.
8. **T-117 · Carga con unidad:** series, récords, bitácora, tarjeta y exportación con la unidad de cada carga.
