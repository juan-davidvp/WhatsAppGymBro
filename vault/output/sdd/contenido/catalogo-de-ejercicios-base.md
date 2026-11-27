---
titulo: Catálogo base de ejercicios y equivalencias gym / casa / exprés
tipo: sdd-contenido
hito: H3
estado: borrador
version: 0.4.1
creado: 2026-10-18
actualizado: 2026-11-27
deriva_de: [constancia-en-cualquier-lugar, fundamentos-de-entrenamiento]
fuentes: [F53]
relacionados: [spec-002-plan-y-sesion-del-dia, parametros, reglas-de-negocio]
---

# Catálogo base de ejercicios

> [!warning] `[VALIDAR-PROFESIONAL]`
> Catálogo inicial para la Fase 0 (uso propio). Un entrenador certificado debe revisar ejercicios, progresiones y notas de seguridad antes de la alfa (Q4). Cada ejercicio de la versión A tiene equivalentes B y C del mismo patrón, salvo las excepciones exprés de §3 (RN-PLAN-010).

## 1. Patrones de movimiento

`SQUAT` (sentadilla) · `HINGE` (bisagra de cadera) · `PUSH_H` (empuje horizontal) · `PUSH_V` (empuje vertical) · `PULL_H` (tirón horizontal) · `PULL_V` (tirón vertical) · `SINGLE_LEG` (unilateral) · `CORE` (núcleo) · `ARMS` (accesorios de brazos).

## 2. Ejercicios

| Código | Nombre | Patrón | Versión | Equipo | Nivel | Nota de seguridad |
|---|---|---|---|---|---|---|
| `LEG_PRESS` | Prensa de piernas | SQUAT | A | Máquina | Novato | Rango de movimiento sin despegar la espalda baja |
| `SQ_BB` | Sentadilla con barra | SQUAT | A | Barra, rack | Intermedio | Usar los seguros del rack |
| `SQ_GOBLET` | Sentadilla *goblet* | SQUAT | A/B | Mancuerna, kettlebell o mochila | Novato | — |
| `SQ_BW` | Sentadilla con peso corporal | SQUAT | B/C | Ninguno | Novato | — |
| `RDL_BB` | Peso muerto rumano con barra | HINGE | A | Barra | Intermedio | Espalda neutra; carga moderada al inicio |
| `RDL_DB` | Peso muerto rumano con mancuernas | HINGE | A/B | Mancuernas | Novato | Espalda neutra |
| `SL_RDL` | Peso muerto a una pierna | HINGE | B | Mochila o mancuerna | Novato | Apoyo cerca para equilibrio |
| `GLUTE_BRIDGE` | Puente de glúteo | HINGE | B/C | Ninguno | Novato | — |
| `LEG_CURL` | Curl femoral en máquina | HINGE | A | Máquina | Novato | — |
| `DB_BENCH` | Press con mancuernas en banco | PUSH_H | A | Mancuernas, banco | Novato | — |
| `BENCH_BB` | Press de banca con barra | PUSH_H | A | Barra, banco | Intermedio | Con seguros o compañero de apoyo en cargas altas |
| `PUSHUP` | Flexiones (inclinadas → normales → con pies elevados) | PUSH_H | B/C | Ninguno | Novato | Progresión por dificultad, no por dolor |
| `OHP_DB` | Press militar con mancuernas | PUSH_V | A | Mancuernas | Novato | Sin arquear la zona lumbar |
| `PIKE_PUSHUP` | Flexiones en pica | PUSH_V | B/C | Ninguno | Novato | — |
| `ROW_CABLE` | Remo sentado en polea | PULL_H | A | Polea | Novato | — |
| `ROW_DB` | Remo con mancuerna a una mano | PULL_H | A/B | Mancuerna, banco | Novato | — |
| `ROW_BAND` | Remo con banda | PULL_H | B | Banda elástica | Novato | Anclaje firme |
| `ROW_INVERTED` | Remo invertido bajo una mesa firme | PULL_H | B/C | Mesa estable | Novato | Verificar que la mesa no se mueva |
| `SUPERMAN` | Superman | PULL_H | C | Ninguno | Novato | — |
| `LAT_PULLDOWN` | Jalón al pecho | PULL_V | A | Polea | Novato | — |
| `PULLUP` | Dominadas (asistidas → completas) | PULL_V | A/B | Barra | Intermedio | — |
| `BAND_PULLDOWN` | Jalón con banda | PULL_V | B | Banda elástica | Novato | Anclaje alto firme |
| `LUNGE_DB` | Zancadas con mancuernas | SINGLE_LEG | A | Mancuernas | Novato | — |
| `SQ_BULGARIAN` | Sentadilla búlgara | SINGLE_LEG | A/B | Banco o silla firme | Novato | Silla estable |
| `REVERSE_LUNGE` | Zancada hacia atrás | SINGLE_LEG | B/C | Ninguno | Novato | — |
| `PLANK` | Plancha (y variantes laterales) | CORE | A/B/C | Ninguno | Novato | — |
| `CURL_DB` | Curl de bíceps con mancuernas | ARMS | A/B | Mancuernas | Novato | — |
| `TRI_CABLE` | Extensión de tríceps en polea | ARMS | A | Polea | Novato | — |
| `DIPS_CHAIR` | Fondos en silla | ARMS | B | Silla firme | Novato | Detener si molesta el hombro |

## 3. Equivalencias por patrón

| Patrón | A (gym) | B (casa) | C (exprés) |
|---|---|---|---|
| SQUAT | `LEG_PRESS` · `SQ_BB` · `SQ_GOBLET` | `SQ_GOBLET` · `SQ_BW` | `SQ_BW` |
| HINGE | `RDL_BB` · `RDL_DB` · `LEG_CURL` | `SL_RDL` · `RDL_DB` · `GLUTE_BRIDGE` | `GLUTE_BRIDGE` |
| PUSH_H | `BENCH_BB` · `DB_BENCH` | `PUSHUP` | `PUSHUP` |
| PUSH_V | `OHP_DB` | `PIKE_PUSHUP` | `PIKE_PUSHUP` |
| PULL_H | `ROW_CABLE` · `ROW_DB` | `ROW_BAND` · `ROW_INVERTED` · `ROW_DB` | `ROW_INVERTED` · `SUPERMAN` |
| PULL_V | `LAT_PULLDOWN` · `PULLUP` | `PULLUP` · `BAND_PULLDOWN` | — (se compensa con PULL_H) |
| SINGLE_LEG | `LUNGE_DB` · `SQ_BULGARIAN` | `SQ_BULGARIAN` · `REVERSE_LUNGE` | `REVERSE_LUNGE` |
| CORE | `PLANK` | `PLANK` | `PLANK` |
| ARMS | `CURL_DB` · `TRI_CABLE` | `CURL_DB` · `DIPS_CHAIR` | — |

## 4. Versión C (exprés de 15 minutos) — estructura propuesta

Circuito con el equivalente exprés de cada patrón de la sesión (por ejemplo `SQ_BW`, `PUSHUP`, `REVERSE_LUNGE`, `ROW_INVERTED` o `SUPERMAN`, `PLANK`); rondas, trabajo, pausa y descanso entre rondas en P-079 `[VALIDAR-PROFESIONAL]`. Para el usuario no entrenado, las cargas bajas producen ganancias sustanciales (`F53`); en casa, las series se acercan al fallo dejando 1–3 repeticiones en reserva (P-016).

## 5. Composición de las sesiones por división `[VALIDAR-PROFESIONAL]` `[inferencia]`

Derivada de los nombres de las divisiones de P-014 (torso, pierna, empuje, tirón, cuerpo completo); la usa el generador de planes (T-011). Cada patrón aporta un ejercicio a cada versión (A, B y C) según §3.

| Sesión | Código | Patrones |
|---|---|---|
| Cuerpo completo A | `FULL_A` | `SQUAT` · `PUSH_H` · `PULL_V` · `CORE` |
| Cuerpo completo B | `FULL_B` | `HINGE` · `PUSH_V` · `PULL_H` · `SINGLE_LEG` |
| Cuerpo completo C | `FULL_C` | `SQUAT` · `PUSH_H` · `PULL_H` · `ARMS` |
| Torso | `UPPER` | `PUSH_H` · `PULL_H` · `PUSH_V` · `PULL_V` · `ARMS` |
| Pierna | `LOWER` | `SQUAT` · `HINGE` · `SINGLE_LEG` · `CORE` |
| Empuje | `PUSH` | `PUSH_H` · `PUSH_V` · `ARMS` |
| Tirón | `PULL` | `PULL_H` · `PULL_V` · `ARMS` |
| Pierna (PPL) | `LEGS` | `SQUAT` · `HINGE` · `SINGLE_LEG` · `CORE` |

La sesión de la rutina propia (`CUSTOM`, [[spec-010-rutina-propia]]) no sale de esta tabla: lleva el nombre que escribe el usuario y sus ejercicios. Si no escribe un nombre, se muestra como «tu rutina».

## 6. Equipamiento de casa que se pregunta en el onboarding

Opciones que el usuario marca en el paso de equipamiento ([[spec-001-onboarding-y-objetivo]] HU-001-3). Cada una coincide con el equipo de al menos un ejercicio de casa de §2, que el generador compara por la raíz de la palabra. Sin nada marcado, la versión B usa los ejercicios con peso corporal y las compensaciones de §3.

| Opción |
|---|
| Mancuernas |
| Kettlebell |
| Mochila |
| Banda elástica |
| Banco |
| Silla firme |
| Mesa estable |

## 7. Alias de nombres (SPEC-010)

Otros nombres con que el usuario escribe un ejercicio en su rutina propia (RN-RUT-005). Solo se incluyen sinónimos del mismo ejercicio: un nombre genérico que puede ser otra variante ("sentadilla", "press militar", "curl de bíceps") no es alias, y el bot lo trata como ejercicio propio. Mayúsculas y tildes no importan.

| Código | Alias |
|---|---|
| `LEG_PRESS` | prensa · leg press |
| `SQ_GOBLET` | goblet squat |
| `SQ_BW` | sentadilla sin peso · sentadilla al aire |
| `RDL_BB` | peso muerto rumano · rdl |
| `RDL_DB` | rdl con mancuernas |
| `SL_RDL` | peso muerto unilateral |
| `GLUTE_BRIDGE` | puente de glúteos · puente glúteo |
| `LEG_CURL` | curl femoral · leg curl |
| `DB_BENCH` | press con mancuernas · press plano con mancuernas · press de banca con mancuernas |
| `BENCH_BB` | press de banca · press banca · press plano · bench press |
| `PUSHUP` | flexiones · lagartijas · push ups |
| `OHP_DB` | press de hombro con mancuernas · press de hombros con mancuernas |
| `PIKE_PUSHUP` | pike push up |
| `ROW_CABLE` | remo sentado · remo en polea |
| `ROW_DB` | remo con mancuerna · remo a una mano |
| `ROW_BAND` | remo con banda elástica |
| `ROW_INVERTED` | remo invertido |
| `LAT_PULLDOWN` | jalón · jalón en polea alta · lat pulldown |
| `PULLUP` | dominadas · dominadas asistidas · pull ups |
| `BAND_PULLDOWN` | jalón con banda elástica |
| `LUNGE_DB` | zancadas con mancuerna |
| `SQ_BULGARIAN` | búlgara · split squat búlgaro |
| `REVERSE_LUNGE` | zancada atrás · zancada inversa |
| `PLANK` | plancha · plancha lateral |
| `CURL_DB` | curl con mancuernas · curl de bíceps con mancuerna |
| `TRI_CABLE` | tríceps en polea · pushdown · jalón de tríceps |
| `DIPS_CHAIR` | fondos en banco |
