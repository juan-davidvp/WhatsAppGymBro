---
titulo: Plantillas de mensajes (contenido versionado)
tipo: sdd-contenido
hito: H3
estado: borrador
version: 0.29.0
creado: 2026-10-18
actualizado: 2026-11-28
deriva_de: [voz-y-marca, proactividad-sin-spam, cada-dia-cuenta, seguridad-y-cumplimiento]
fuentes: []
relacionados: [spec-007-proactividad-y-mensajes, spec-009-seguridad-y-privacidad, reglas-de-negocio]
---

# Plantillas de mensajes

> Fuente del contenido que el código carga desde `app/packages/content/`. Variables entre `{llaves}`; botones entre `[corchetes]`. Reglas: tuteo, 1–3 líneas, sin expresiones prohibidas (RN-MSJ-011), toda plantilla proactiva con botón (RN-MSJ-012) y al menos 3 variantes por propósito (RN-MSJ-010). Las respuestas de cuidado (§4) requieren `[VALIDAR-PROFESIONAL]` antes de la alfa.

## 1. Mensajes proactivos

### 1.1 `plan_listo`

| ID | Texto | Botones |
|---|---|---|
| PL-01 | Hoy toca **{sesion}** ({minutos} min). ¿Dónde lo haces? | [Gym] [Casa] [Exprés 15'] [Hoy no puedo] |
| PL-02 | Tu sesión de hoy está lista: **{sesion}**. Todo cargado, solo confirmas. | [Gym] [Casa] [Exprés 15'] [Hoy no puedo] |
| PL-03 | {dia_semana} de **{sesion}**. Si hoy no da para el gym, la versión en casa cuenta igual. | [Gym] [Casa] [Exprés 15'] [Hoy no puedo] |
| PL-04 | Listo tu plan: **{sesion}**. La última vez subiste en {ejercicio_clave}; hoy vamos por más. | [Gym] [Casa] [Exprés 15'] [Hoy no puedo] |
| PL-05 | Llevas {dias_que_cuentan} días que cuentan. Hoy suma el siguiente: **{sesion}**. | [Gym] [Casa] [Exprés 15'] [Hoy no puedo] |
| PL-06 | Mañana temprano toca **{sesion}**. Queda listo para que solo confirmes. | [Ver plan] |
| PL-07 | Para mañana: **{sesion}** ({minutos} min). Si no da para el gym, la versión en casa cuenta igual. | [Ver plan] |
| PL-08 | Mañana entrenas temprano: **{sesion}**. Todo cargado. | [Ver plan] |

> PL-06 a PL-08 salen la noche anterior, justo antes del silencio, cuando el aviso del día caería dentro de él (RN-MSJ-005). Llevan [Ver plan] porque esa noche todavía es el día operativo anterior.

### 1.2 `recordatorio_contextual`

| ID | Condición | Texto | Botones |
|---|---|---|---|
| RC-01 | Ayer no entrenó y hoy tiene hueco | Ayer no se pudo. Hoy con 15 minutos el día cuenta. | [Exprés 15'] [Hoy descanso] |
| RC-02 | Igual | 15 minutos en casa y tu semana sigue en pie. | [Exprés 15'] [Ver plan] |
| RC-03 | Igual | ¿Una exprés hoy? No hace falta gym para que cuente. | [Exprés 15'] [Hoy descanso] |

### 1.3 `cierre_del_dia`

| ID | Condición | Texto | Botones |
|---|---|---|---|
| CD-01 | Falta la proteína (día de descanso) | Te falta poco para que hoy cuente: {faltan_g} g de proteína. | [Lo de siempre] [Porciones] |
| CD-02 | Igual | Hoy es descanso y la misión es la proteína. ¿Registramos la cena? | [Lo de siempre] [Porciones] |
| CD-03 | Día de entreno ya cuenta, falta proteína para completo | Tu día ya cuenta. Con {faltan_g} g más de proteína queda completo ⭐ | [Lo de siempre] [Porciones] |
| CD-04 | Igual | Un vaso de leche o dos huevos y cierras el día completo. | [Registrar] [Hoy no] |

### 1.4 `reconocimiento` (fuera de la sesión)

| ID | Disparador | Texto | Botones |
|---|---|---|---|
| RE-01 | Capítulo del Reto 66 | Capítulo {capitulo} del Reto 66: {dias} días que cuentan. Quedó en tu bitácora. | [Ver bitácora] |
| RE-02 | Subida de nivel | Nivel {nivel}: **{nombre_nivel}**. Esto lo construiste día a día. | [Ver progreso] |
| RE-03 | Mejor semana | Esta fue tu mejor semana: {dqc} días que cuentan. | [Ver mi semana] |
| RE-04 | Cierre de temporada | Cerraste la temporada **{temporada}**. Insignia guardada. | [Ver bitácora] |
| RE-05 | Hábito forjado | 66 días que cuentan. Hábito forjado. Sí era posible. | [Ver bitácora] |

### 1.5 `resumen_semanal` (acompaña la imagen del muro)

| ID | Texto | Botones |
|---|---|---|
| RS-01 | Tu semana: {dqc} días que cuentan ({dqc_anterior} la anterior) · {sesiones}/{compromiso} sesiones · proteína media {proteina_media} g. {frase_semana} | [Ver plan] [Ajustar días] |
| RS-02 | Semana {cumplida_o_no}. {dqc} días que cuentan y {records} récords. Tu mejor semana: {mejor}. Misiones nuevas listas. | [Ver misiones] [Ver plan] |
| RS-03 | Así quedó tu muro esta semana. {frase_semana} El plan de la próxima ya está. | [Ver plan] [Ajustar días] |
| RS-04 | Cerraste otra semana: {dqc} días que cuentan. {frase_semana} | [Ver plan] [Ajustar días] |

> - El resumen sale con la imagen del muro de las últimas P-102 semanas (T-080). La imagen no lleva texto: cada día es un cuadro según cuente, sea completo o no.
> - El pie de la imagen rota entre RS-01, RS-03 y RS-04. RS-01 no va en el modo sin números y solo se usa si hay semana anterior y comidas registradas. Si la imagen no se puede generar, sale solo el texto, con RS-01 o RS-04.
> - RS-02 queda fuera: las misiones nuevas se generan después del cierre del domingo (PO, 2026-11-10).
> - Una semana sin días que cuentan no recibe resumen `[supuesto]`.

`{frase_semana}` sale de una lista rotativa sin juicios: "Cada día sumó.", "Volviste cuando costaba, y eso también suma.", "Semana sólida.", "Constancia por encima de todo."

### 1.6 `regreso`

| ID | Condición | Texto | Botones |
|---|---|---|---|
| RG-01 | 2 días de entreno sin actividad | Aquí sigo. Sin sermones: ¿arrancamos con 15 minutos? | [Exprés 15'] [Ajustar plan] |
| RG-02 | Igual | Pasa. Tus {dias_que_cuentan} días que cuentan siguen ahí. ¿Una exprés hoy? | [Exprés 15'] [Ajustar plan] |
| RG-03 | Igual | Las semanas raras existen. ¿Bajamos a {dias_menos} días por ahora? | [Sí, ajustar] [Exprés 15'] |
| RG-04 | Final (7 días) | Voy a dejar de escribirte para no llenarte el chat. Cuando quieras volver, toca el botón y retomamos. | [Volver] |
| RG-05 | Final (7 días) | Me quedo en pausa. Tu progreso queda guardado; vuelve cuando quieras. | [Volver] |
| RG-06 | Reactivación (lunes o día 1) | Semana nueva. ¿Retomamos con 2 días? | [Sí] [Ahora no] |
| RG-07 | Reactivación (lunes o día 1) | Mes nuevo, plan nuevo si quieres. | [Retomar] [Ahora no] |

### 1.7 `mantenimiento`

| ID | Condición | Texto | Botones |
|---|---|---|---|
| MA-01 | Media móvil fuera de la banda 2 semanas | Tu peso salió un poco de tu zona de mantenimiento. ¿Ajustamos algo? | [Ver opciones] [Está bien así] |
| MA-02 | Igual | Pequeño desvío en tu zona de mantenimiento. Nada grave; ¿revisamos? | [Ver opciones] [Está bien así] |
| MA-03 | Igual | Tu banda de mantenimiento se movió. Puedes ajustarla o abrir una meta nueva. | [Ver opciones] [Nueva meta] |

## 2. Respuestas en la sesión y el día (no proactivas)

| ID | Momento | Texto |
|---|---|---|
| SE-01 | Sesión terminada | Sumaste {series} series{record_txt}. Día que cuenta n.º {n} · 🔥 {racha} |
| SE-02 | Sesión terminada (casa) | En casa y cuenta igual: {series} series. Día que cuenta n.º {n} · 🔥 {racha} |
| SE-03 | Sesión terminada (exprés) | 15 minutos que cuentan. Día n.º {n} · 🔥 {racha} |
| SE-04 | Sesión parcial | Registré {series} series. Si te queda energía, la exprés completa el día. |
| DC-01 | Día que cuenta (descanso) | Descanso cumplido: tu día cuenta. n.º {n} · 🔥 {racha} |
| DC-02 | Día completo | Día completo ⭐ Entreno y comida, los dos. |
| DC-03 | Línea de semana | {L} {M} {X} {J} {V} {S} {D} |
| DC-04 | Racha de semanas (desde la primera semana cumplida) | Semanas cumplidas seguidas: {semanas} |
| RA-01 | Comodín usado | Usé un comodín: tu racha sigue en {racha}. Te queda {comodines}. |
| RA-02 | Racha reiniciada | Tu racha arranca de nuevo, pero tus {total} días que cuentan siguen ahí. ¿Reparamos con una exprés? [Exprés 15'] |
| RA-03 | Racha reparada | Racha reparada. Volver también suma. |
| BR-01 | Bonificación de regreso | Volviste. Eso vale +{xp} puntos. |
| SM-01 | Semana cumplida (al cerrar el domingo) | Semana cumplida: {sesiones} de {compromiso} sesiones. |
| MI-01 | Misiones de la semana (al generarlas) | Misiones de la semana. Sesiones: {entreno} · Días con la mitad de comida: {comida} · Días que cuentan: {constancia} |
| MI-02 | Misión de la semana cumplida | Misión de la semana cumplida: {mision} ({meta}). |
| LG-01 | Logro desbloqueado (fuera del Reto 66) | Logro: **{nombre}**. Quedó en tu bitácora. |
| PR-01 | Récord | 🏆 Récord: {ejercicio}, {carga} × {reps}. Quedó en tu bitácora. |
| PR-02 | Récord con memoria | 🏆 {ejercicio}: {kg} kg × {reps}. Hace {semanas} semanas eran {kg_antes}. |
| ES-01 | Estancamiento | {ejercicio} está quieto hace {sesiones} sesiones. Es normal. ¿Probamos algo distinto? [Cambiar rango] [Cambiar variante] [Semana suave] |
| ES-02 | Estrategia: variante | Listo: desde la próxima semana, {ejercicio} cambia por {nuevo}. |
| ES-03 | Estrategia: rango | Listo: desde la próxima semana, {ejercicio} va de {min} a {max} repeticiones. |
| ES-04 | Estrategia: semana suave | Listo: la próxima semana {ejercicio} lleva {series} series para recuperar. |
| ES-05 | Sin otra variante | No tengo otra variante de {ejercicio} en el catálogo. Prueba con el rango o la semana suave. |
| DL-01 | [⚠️ Dolor] | ¿Dónde te duele? [Hombro] [Codo] [Muñeca] [Espalda] [Cadera] [Rodilla] [Tobillo] [Otra zona] |
| DL-02 | Sin variante sin dolor | No tengo otra variante para ese ejercicio en esta versión: pasamos al siguiente. |

> - **MI-02:** `{mision}` es el rótulo de la misión, el mismo de MI-01: `Sesiones` (entreno), `Días con la mitad de comida` (comida) o `Días que cuentan` (constancia). `{meta}` es su número. Los avisos de §2 que salen del cierre (RA-01, RA-02, BR-01, SM-01, MI-01, MI-02, LG-01, RE-01 a RE-05) se muestran en la próxima interacción, sin botones salvo RA-02 (decisión del PO, 2026-11-08).
> - **DC-03:** cada variable es la letra del día seguida de su marca, sin espacio (`L✅`). Marcas: `⭐` completo · `✅` cuenta · `⬜` pendiente (hoy, o un día anterior mientras dura su gracia) · `–` cerrado sin contar o salvado con un comodín · `·` todavía no llega. La raya es neutra: nunca una ✗ (constitución I). La línea va en su propio renglón debajo de SE-01, SE-02, SE-03, DC-01 y HY-02, y al final de 🏋️ Hoy (V2 de [[cada-dia-cuenta]]).


### 2.1 Plan de la semana (`/plan`, T-040)

| ID | Momento | Texto |
|---|---|---|
| PN-01 | `/plan` | Tu plan de esta semana:{lineas} |
| PN-02 | Línea de un día de entreno | {dia}: {sesion} · {minutos} min |
| PN-03 | Línea de un día de descanso | {dia}: descanso |
| PN-04 | Sin plan todavía | Aún no tienes plan: termina el inicio con /start y te lo armo. |

> PN-01 lleva una línea por día (PN-02 o PN-03), cada una en su renglón; `{minutos}` es la duración estimada de la versión del gym (RN-PLAN-006). El hoy se marca con "👉" al inicio de su línea.


### 2.2 Hoy y "Hoy no puedo" (T-041)

| ID | Momento | Texto |
|---|---|---|
| HY-01 | Hoy en día de descanso | Hoy toca descanso: tu misión es la proteína o la recuperación activa. Para que cuente, cumple la mitad de comida o haz {minutos} min de movilidad. [Hice la movilidad] [Registrar comida] |
| HY-02 | Movilidad confirmada | Movilidad hecha: hoy cuenta. Día que cuenta n.º {n} · 🔥 {racha} |
| HY-03 | Hoy ya cuenta | Hoy ya cuenta. Mañana seguimos con tu plan. |
| HY-04 | Ayer sin registrar, dentro de la gracia (RN-DQC-005) | ¿Hiciste ayer {sesion}? Si la hiciste tal cual, regístrala con un toque. [La hice tal cual] |
| HN-01 | [Hoy no puedo] | Sin problema, no queda deuda. ¿Qué hacemos? [Exprés ahora] [Mover a otro día] [Hoy descanso] |
| HN-02 | [Hoy descanso] | Listo. Tu próximo día de entreno sigue con el plan, sin deuda. |
| HN-03 | [Mover a otro día] | ¿A qué día la pasamos? |
| HN-04 | Ningún día posible | Esta semana no queda un día que respete tu descanso. Seguimos con el plan el próximo día de entreno, sin deuda. |
| HN-05 | Sesión movida | Listo: {sesion} pasa al {dia}. |
| KB-01 | Teclado persistente (al terminar el inicio) | Abajo tienes Hoy, Comida y Progreso a un toque. |

> - Hoy en día de entreno usa PL-01 (§1.1) con sus botones.
> - HN-03 lleva un botón por cada día de esta semana al que se puede mover la sesión (RN-PLAN-007, RN-PLAN-008).
> - Teclado persistente ([[flujos-de-usuario]] §1): `🏋️ Hoy` · `🍽️ Comida` · `📈 Progreso`.
> - `📈 Progreso` abre PG-01 (§2.7).


### 2.4 Tarjeta de sesión (T-041, T-042)

| ID | Momento | Texto |
|---|---|---|
| SC-01 | Tarjeta: serie que toca | {ejercicio} · serie {serie} de {series}: {reps} reps con {carga}. Llevas {hechas} de {total} series. [✅ Hecha] [−1 rep] [+1 rep] [−kg] [+kg] [⏭️ Siguiente ejercicio] [⚠️ Dolor] [🏁 Terminar] |
| SC-02 | Tarjeta: no quedan series | Hiciste las {hechas} series de {sesion}. [🏁 Terminar] |
| SC-03 | Toque en una tarjeta vieja | Esta sesión ya terminó. |
| SC-04 | Ya hay una sesión abierta hoy | Ya tienes una sesión abierta hoy: {sesion}. [Continuar la anterior] [Nueva] |

> - SC-01 es un solo mensaje que se edita en cada toque (FR-003-01).
> - `{carga}` es "{n} kg" en un ejercicio con equipo (también "0 kg" mientras no tenga carga) o "peso corporal" en uno sin equipo, que no muestra [−kg] ni [+kg].
> - Después de confirmar una serie aparece [↩️ Deshacer] durante P-090 segundos (FR-003-04).
> - Antes de la primera serie aparece [La hice tal cual] (HU-003-2).
> - SC-03 se muestra como aviso breve sobre el botón, sin cambiar datos ([[spec-003-registro-de-entrenamiento]] §8).
> - En SE-01, `{record_txt}` es " y {n} récord 🏆" (o "récords") si hubo récords en la sesión, o vacío. El récord de cada serie se avisa con PR-01 como aviso breve sobre [✅ Hecha].
> - [⚠️ Dolor] muestra DL-01; con la zona elegida, la tarjeta pasa a CU-04, o a CU-09 si el dolor se repite (RN-SEG-006). [Ver variante] cambia el ejercicio por otro del mismo patrón y versión, o pasa al siguiente con DL-02 si no hay otro.
> - ES-01 llega como mensaje nuevo después del fin de sesión, con un solo ejercicio estancado por vez. ES-02 a ES-05 confirman la estrategia elegida (RN-ENT-003).

### 2.3 Comandos del menú

| Comando | Descripción |
|---|---|
| start | Empezar o retomar |
| hoy | Tu sesión de hoy |
| plan | Tu plan de la semana |
| privacidad | Tu autorización y la política de datos |
| borrar_datos | Borrar todos tus datos |
| progreso | Tu progreso y tu peso |
| logros | Tu bitácora de logros |
| exportar | Descargar todos tus datos |
| pausa | Pausar mis mensajes unos días |
| ajustes | Cuánto y cuándo te escribo |

> Lista que el bot registra en Telegram. Cada comando se añade aquí cuando su tarea lo implementa ([[flujos-de-usuario]] §1 tiene la lista completa prevista).

### 2.5 Comida (T-050 a T-052)

| ID | Momento | Texto |
|---|---|---|
| CM-01 | `🍽️ Comida` | ¿Qué comiste? Tus frecuentes se registran con un toque. [Porciones] [Plantillas] [Repetir ayer] [Editar frecuentes] [Era de ayer] |
| CM-02 | `🍽️ Comida` para ayer (gracia, RN-DQC-005) | Registrando una comida de ayer. ¿Qué comiste? [Porciones] [Plantillas] [Editar frecuentes] [Era de hoy] |
| CM-03 | Teclado de porciones | Porciones de esta comida: 🖐️ Palma {palma} · 🤲 Mano ahuecada {mano} · ✊ Puño {puno} · 👍 Pulgar {pulgar} [−🖐️] [+🖐️] [−🤲] [+🤲] [−✊] [+✊] [−👍] [+👍] [Guardar] [Guardar como frecuente] |
| CM-04 | Comida guardada | Comida registrada ✅ {barra} {proteina}/{meta} g ({palmas}/{meta_palmas} palmas) |
| CM-05 | Comida guardada, mitad cumplida | Comida registrada ✅ {barra} {proteina}/{meta} g ({palmas}/{meta_palmas} palmas) · mitad de comida cumplida |
| CM-06 | Comida guardada (modo sin números) | Comida registrada ✅ |
| CM-07 | Igual, mitad cumplida | Comida registrada ✅ Mitad de comida cumplida. |
| CM-08 | [Guardar como frecuente] | Quedó en tus frecuentes: {nombre}. |
| CM-09 | [Plantillas] | Comidas típicas para empezar. Elige una y ajusta las porciones si hace falta. |
| CM-10 | [Repetir ayer] | Ayer registraste: {lista}. ¿Lo registro igual hoy? [Registrar] [Cancelar] |
| CM-11 | Ayer sin comidas | Ayer no registraste comidas. Elige una frecuente o usa porciones. |
| CM-12 | [Editar frecuentes] | Tus frecuentes: ✏️ para ajustar las porciones, 🗑️ para borrarla. |
| CM-13 | Frecuente borrada | Borré {nombre} de tus frecuentes. |
| CM-14 | [Guardar] sin porciones | Agrega al menos una porción antes de guardar. |
| CM-15 | Día de entreno, antes de la hora habitual (HU-004-6) | Hoy entrenas: antes de la sesión te sirve algo con proteína, como {alimentos}. |
| CM-16 | [Cancelar] | Listo, no registré nada. |
| CM-17 | Nombre de una frecuente sin plantilla | 🖐️{palma} 🤲{mano} ✊{puno} 👍{pulgar} |

> - CM-01 empieza con las frecuentes como botones (hasta P-094), cada una con su nombre. [Repetir ayer] solo aparece si ayer hubo comidas; [Editar frecuentes], si hay frecuentes; [Era de ayer], solo durante la gracia (hasta P-030). CM-02 registra para ayer y [Era de hoy] vuelve a CM-01.
> - CM-03 se edita en el mismo mensaje con cada toque. La palma cambia de P-093 en P-093; las otras manos, de 1 en 1. [Guardar como frecuente] registra la comida y la guarda con el nombre corto de la plantilla, o con CM-17 si no viene de una.
> - Presupuesto (FR-004-02): `🍽️ Comida` → [Porciones] → dos toques en [+🖐️] → [Guardar] son 5 toques. Una frecuente es 1 toque desde CM-01 (RN-NUT-004).
> - `{barra}` tiene 10 celdas (▓ llena, ░ vacía), llenas según la proteína del día sobre la meta. `{palmas}` es la proteína ÷ P-027, redondeada hacia abajo a la media palma. La meta es peso × P-026 (RN-NUT-002) o P-092 palmas sin peso declarado.
> - En modo sin números se usan CM-06 y CM-07, sin gramos ni palmas (HU-004-3).
> - Si la comida hace que el día de descanso cuente, sigue DC-01; si lo completa, DC-02 (RN-DQC-003, RN-DQC-004).
> - CM-12 lleva por cada frecuente dos botones: ✏️ {nombre} y 🗑️ {nombre}. ✏️ abre CM-03 con sus porciones; ahí [Guardar como frecuente] la actualiza.
> - CM-10: `{lista}` es cada comida de ayer con su nombre (CM-17 si no era frecuente), separadas por " · ". [Registrar] las registra todas con 1 toque.
> - CM-15 sale antes de CM-01 en un día de entreno, antes de la hora habitual (P-083). `{alimentos}` son P-095 fuentes de proteína de costo `$` del [[alimentos-accesibles-base]], que rotan cada día (RN-NUT-006).
> - CM-08, CM-14 y CM-16 se muestran como aviso breve sobre el botón.

### 2.6 Mensajes: `/pausa` y `/ajustes` (T-073)

| ID | Momento | Texto |
|---|---|---|
| PA-01 | `/pausa` | ¿Cuántos días sin mensajes míos? Los comandos siguen funcionando. |
| PA-02 | Pausa elegida | Listo: sin mensajes hasta el {fecha}. Si quieres volver antes, usa /pausa. |
| PA-03 | `/pausa` con una pausa en curso | Estás en pausa hasta el {fecha}. [Reanudar] [Cambiar días] |
| PA-04 | [Reanudar] | Listo, retomamos. Te escribo cuando toque. |
| AJ-01 | `/ajustes` | Tus mensajes: **{intensidad}** · sin mensajes de {inicio} a {fin} · apagados: {apagados}. [Cantidad] [Silencio] [Tipos] |
| AJ-02 | [Tipos] | Toca un tipo para apagarlo o encenderlo. [Listo] |
| AJ-03 | Cambio guardado | Listo, guardado. |
| AJ-04 | `/ajustes` | ¿Qué quieres ajustar? [Mensajes] [Días de entreno] [Objetivo] [Rutina] |
| AJ-05 | Días de entreno guardados (T-045) | Listo. Desde el {fecha} entrenas {dias}. Esta semana sigue como está, con todo lo que registraste. |

> - AJ-04 es la entrada de `/ajustes` cuando el onboarding ya terminó. [Mensajes] abre AJ-01. [Días de entreno] abre ON-10 con los días actuales marcados. [Objetivo] sigue el camino de [Nueva meta] (§2.8); si elige el objetivo que ya tiene, vuelve a AJ-04. [Rutina] abre RT-09 (§3.3). Con rutina propia, [Días de entreno] hace lo mismo que [Cambiar días] de RT-09.
> - Los días se validan como en el onboarding: fuera de P-074 responde ON-11, y si el plan usa menos días de los marcados, AJ-05 va seguido de ON-12 (RN-PLAN-004).
> - AJ-05: `{fecha}` es el lunes de la semana siguiente ("lunes 26") y `{dias}` son los días de entreno del plan nuevo ("lunes, miércoles y viernes").
> - [Ajustar plan] y [Ajustar días] de los mensajes proactivos, [Sí, ajustar] de RG-03 y [Ajustar plan] de CU-06 abren ON-10 de esta misma ruta.
> - RG-03: `{dias_menos}` es un día de entreno menos que los del plan actual. Solo se usa si ese número sigue dentro de P-074.
> - PA-01 lleva una opción por cada valor de P-099: [1 día] y «{n} días» para los demás. PA-03 [Cambiar días] vuelve a PA-01.
> - `{fecha}` es el día de la semana y el número del día en que termina la pausa ("jueves 12").
> - La semana que toca una pausa no se evalúa (RN-MSJ-013). La pausa por inactividad (RN-MSJ-008) es otra cosa: termina con cualquier interacción.
> - AJ-01: `{intensidad}` es Poco, Normal o Más (los botones de ON-22). `{apagados}` son los tipos apagados separados por ", ", o "ninguno".
> - [Cantidad] muestra ON-22. [Silencio] muestra ON-23 con la franja actual, [Me sirve] y una opción por cada otra franja de P-047 y P-086.
> - AJ-02 lleva un botón por tipo, con ✅ si está encendido o ⬜ si está apagado, y se edita en cada toque. [Listo] vuelve a AJ-01.
> - Después de cada cambio se vuelve a AJ-01, con AJ-03 como aviso breve sobre el botón.

`{tipo}` (nombres de los propósitos en AJ-01 y AJ-02): `plan_listo` Plan del día · `cierre_del_dia` Cierre del día · `recordatorio_contextual` Recordatorio · `regreso` Regreso · `resumen_semanal` Resumen de la semana

### 2.7 Progreso y bitácora (`/progreso`, `/logros`, T-081)

| ID | Momento | Texto |
|---|---|---|
| PG-01 | `/progreso` o `📈 Progreso` | Llevas **{dias_que_cuentan}** días que cuentan · racha de {racha} · nivel {nivel}, {nombre_nivel}. [Registrar peso] [Ver bitácora] |
| PG-02 | Línea del objetivo | Objetivo: {barra} {porcentaje} % |
| PG-03 | Línea del objetivo `ser_constante` | Objetivo: {barra} {semanas} de {meta} semanas cumplidas |
| PG-04 | Línea del Reto 66 | Reto 66: {dias} de {meta} días que cuentan |
| PG-05 | Reto 66 cumplido | Reto 66: hábito forjado ✅ |
| PG-06 | Línea del peso | Peso, media de {dias} días: {peso} kg |
| PG-07 | Peso sin datos suficientes | Peso: con {minimo} registros en {dias} días ves tu media. |
| PG-08 | Línea de fuerza | Fuerza (1RM estimado): {lista} |
| PG-09 | [Registrar peso] con un peso previo | Tu peso de hoy: **{peso}** kg. [Guardar] |
| PG-10 | [Registrar peso] sin peso previo | Escribe tu peso en kg (por ejemplo, 72,5). |
| PG-11 | Peso guardado | Peso guardado: {peso} kg. |
| PG-12 | Respuesta a PG-10 que no es un peso | No entendí ese peso. Escríbelo en kg, por ejemplo 72,5. |
| BI-01 | `/logros` o [Ver bitácora] | Tu bitácora: {total} entre logros y récords. |
| BI-02 | Bitácora vacía | Tu bitácora está vacía por ahora. Tu primer logro llega con tu primera sesión. |
| BI-03 | Línea de un logro | {fecha} · {nombre} |
| BI-04 | Línea de un récord | {fecha} · Récord {ejercicio}: {carga} × {reps}{e1rm} |
| BI-05 | Línea de un récord anterior a T-081 | {fecha} · Récord {ejercicio} |

> - PG-01 suma, en líneas aparte y en este orden: PG-02 o PG-03 (si hay objetivo con meta), PG-04 o PG-05, PG-06 o PG-07 y PG-08 (si hay series con carga).
> - Modo sin números (FR-006-05): no van PG-06, PG-07 ni la barra de un objetivo de peso, ni [Registrar peso]. Tampoco hay [Registrar peso] sin la autorización de medidas corporales (RN-DAT-001).
> - `{barra}` tiene 10 celdas como CM-04; `{porcentaje}` va sin decimales (RN-OBJ-011). `{peso}` lleva una cifra decimal con coma.
> - PG-08: por cada patrón (sentadilla, bisagra, empuje y tirón), el ejercicio con más series y su mejor 1RM estimado, separados por " · ": "Sentadilla 93 kg · Peso muerto 120 kg" (decisión del PO, 2026-11-11).
> - PG-09 parte del último peso y lleva [−{n}] y [+{n}] por cada paso de P-100 (coma decimal), más [Guardar]; se edita en cada toque (decisión del PO, 2026-11-11). PG-10 se usa solo cuando todavía no hay ningún peso y pide responder a ese mensaje. Al guardar: PG-11 como aviso breve y PG-01 actualizado.
> - BI-01 sigue con una línea por entrada (BI-03, BI-04 o BI-05), de la más antigua a la más reciente, con las últimas P-101. `{e1rm}` es " (e1RM {n} kg)" si la serie tenía carga, o vacío.

`{mes}` (abreviaturas de `{fecha}` "12-nov" en BI-03 a BI-05): ene · feb · mar · abr · may · jun · jul · ago · sep · oct · nov · dic

### 2.8 Objetivo y mantenimiento (T-082)

| ID | Momento | Texto |
|---|---|---|
| GO-01 | Objetivo cumplido (RN-OBJ-006) | Sí era posible: cumpliste tu objetivo en {semanas} semanas, con {dias_que_cuentan} días que cuentan y {records} récords. ¿Cómo sigues? [Mantener] [Nueva meta] |
| GO-02 | Fin del plazo sin la meta (RN-OBJ-008) | Terminó el plazo de tu objetivo y avanzaste un {porcentaje} %. Todo lo que hiciste suma. ¿Cómo seguimos? [Extender] [Ajustar] |
| GO-03 | Revisión de fase fuera de ritmo (RN-OBJ-013) | Revisé tu fase: vas más rápido de lo que conviene sostener. ¿Cómo seguimos? [Extender plazo] [Ajustar meta] [Seguir así] |
| GO-04 | Entrada en mantenimiento (RN-MAN-002, RN-MAN-005) | Modo mantenimiento: tu semana se cumple con {sesiones} sesiones y tu zona es de {bajo} a {alto} kg. Te escribo menos. |
| GO-05 | Entrada en mantenimiento sin peso | Modo mantenimiento: tu semana se cumple con {sesiones} sesiones. Te escribo menos. |
| GO-06 | Plazo extendido | Listo: tu objetivo sigue {semanas} semanas más. |
| GO-07 | Objetivo nuevo sin meta de peso | Listo, objetivo nuevo: {objetivo}. Tu plan se ajusta desde la semana que viene. |
| GO-08 | Objetivo nuevo con meta | Listo, objetivo nuevo: {objetivo}, meta {meta} kg en {semanas} semanas. |
| GO-09 | [Ver opciones] de MA-01 a MA-03 | ¿Qué prefieres? [Mover mi zona] [Nueva meta] [Está bien así] |
| GO-10 | Zona movida | Listo: tu zona ahora es de {bajo} a {alto} kg. |
| GO-11 | Fin del plazo sin datos de peso (RN-OBJ-008, RN-OBJ-012) | Terminó el plazo de tu objetivo. Todo lo que hiciste suma. ¿Cómo seguimos? [Extender] [Ajustar] |

> - GO-01 a GO-03 y GO-11 llegan como aviso en la próxima interacción, igual que los logros (decisión del PO, 2026-11-10). Si GO-04 llega en el mismo lote, GO-01 no se muestra (ya entró en mantenimiento).
> - GO-02 usa la última media móvil desde el inicio del objetivo; sin ninguna (el peso es opcional, RN-OBJ-012), GO-11, sin porcentaje.
> - GO-01: `{semanas}` desde el inicio del objetivo y `{records}` récords desde ese día. Al cumplirse queda el logro GOAL_DONE en la bitácora.
> - [Mantener], o P-009 días sin elegir, entra en mantenimiento (RN-MAN-001) con GO-04, o GO-05 sin peso.
> - En mantenimiento la semana se cumple con P-010 sesiones y el plan no cambia (decisión del PO, 2026-11-11). La intensidad pasa a Baja (RN-MAN-005) y la zona es ± P-011 % de la media móvil al entrar.
> - [Nueva meta] muestra ON-05 (u ON-21 tras un tamizaje positivo). Para ganar músculo o perder grasa, con peso y estatura, sigue con ON-06/ON-07 desde el último peso; si no, GO-07. [Mantener] en ON-05 entra en mantenimiento (decisión del PO, 2026-11-11).
> - [Extender] y [Extender plazo] suman P-001 semanas al plazo (GO-06).
> - [Ajustar] y [Ajustar meta] proponen otra meta del mismo objetivo con ON-06/ON-07; al elegirla sale GO-08.
> - [Seguir así] y [Está bien así] no cambian nada.
> - [Mover mi zona] centra la zona en la media móvil actual (GO-10).

### 2.9 Exportar mis datos (`/exportar`, T-090)

| ID | Momento | Texto |
|---|---|---|
| EX-01 | `/exportar` | Te preparo un archivo con todos tus datos: sesiones, series, comidas, días, logros y mediciones. ¿Lo genero? [Generar archivo] [Cancelar] |
| EX-02 | Archivo listo (pie del documento) | Aquí están tus datos en CSV y JSON. Guárdalo en un lugar seguro: es información personal. |
| EX-03 | [Cancelar] | Listo, no generé nada. |
| EX-04 | Falla al generar el archivo | No pude generar el archivo. Inténtalo de nuevo en un rato. |

> - El archivo es un ZIP con un CSV por tema y `datos.json` con todo lo guardado del usuario (RN-INT-002). No lleva tokens, claves, identificadores internos ni datos de otros usuarios (HU-008-1).

Columnas de cada CSV:

`sesiones.csv`: fecha, sesion, version, estado, inicio, fin
`series.csv`: fecha_hora, ejercicio, serie, repeticiones, carga, unidad, editada
`comidas.csv`: fecha, hora, metodo, palmas, manos_ahuecadas, punos, pulgares, proteina_g
`dias.csv`: fecha, tipo, cuenta, completo, mitad_entreno, mitad_comida
`logros.csv`: fecha_hora, codigo, valor, contexto
`mediciones.csv`: fecha, peso_kg, cintura_cm

### 2.10 Panel del fundador (`/lab`, T-102)

| ID | Momento | Texto |
|---|---|---|
| LB-01 | `/lab` (solo el fundador) | Semana del {fecha} |
| LB-02 | Línea de M01 | M01 · Días que cuentan: {dias} |
| LB-03 | Línea de M03 | M03 · Acción de mensajes: {tasa} ({accionados} de {enviados}) |
| LB-04 | Línea de M04 | M04 · Toques por serie: {toques} · Segundos por comida: {comida} |
| LB-05 | Línea de G06 | G06 · Violaciones del motor: {violaciones} |

> - `/lab` es un comando oculto: no aparece en el menú y solo responde a la cuenta de `FOUNDER_TELEGRAM_ID`. Para cualquier otra cuenta se comporta como un mensaje fuera de dominio (CU-07).
> - Las cinco líneas van en un solo mensaje y cubren la semana en curso, desde el lunes.
> - `{fecha}` es el lunes de la semana (AAAA-MM-DD). `{tasa}`, `{toques}` y `{comida}` dicen «sin datos» si todavía no hay registros.
> - `{comida}` lista la mediana por método, separada por ", ": Porciones, Favorita, Repetir, Foto y Texto ("Favorita 3 s, Porciones 12 s").
> - M01 cuenta los días ya cerrados: el día en curso entra cuando cierra, a las 03:00 del día siguiente.
> - G06 revisa los mensajes enviados contra el silencio, la separación y el presupuesto, con los ajustes actuales, el tipo de cada día y el retroceso vigente.

## 3. Onboarding (textos base)

| ID | Texto |
|---|---|
| ON-01 | Soy Gym Bro. Te armo el plan, te aviso cuándo toca y llevo la cuenta de cada día que entrenas. Funciono con botones. |
| ON-02 | Antes de empezar: los datos que te pida son opcionales y sirven para tu plan. Este chat se guarda en Telegram (no es cifrado de extremo a extremo) y, si registras comida con foto o texto, se envía a un servicio de IA para estimar porciones. [Acepto] [Ver política] [No acepto] |
| ON-03 | ¿Tienes 18 años o más? [Sí] [No] |
| ON-04 | Por ahora Gym Bro es solo para mayores de 18. Gracias por escribir. |
| ON-05 | ¿Qué quieres lograr? [Ganar músculo] [Perder grasa] [Ganar fuerza] [Recomposición] [Ser constante] [Mantener] |
| ON-06 | Te propongo **{meta}** en **{semanas} semanas**. [Me sirve] [Más conservadora] [Más ambiciosa] |
| ON-07 | Esa meta va más rápido de lo que tu cuerpo puede sostener sin riesgo. Te propongo {meta_segura} en {semanas} semanas, o la misma meta en {semanas_largas}. [Opción 1] [Opción 2] |
| ON-08 | Listo, sin datos sensibles: no te pido peso ni tamizaje de comida, y tu objetivo es ser constante. Puedes cambiarlo en /privacidad. |
| ON-09 | ¿Cuánto llevas entrenando con pesas? [Nunca] [Menos de 6 meses] [6 meses o más] |
| ON-10 | ¿Qué días puedes entrenar? Marca entre {min_dias} y {max_dias} y toca Listo. |
| ON-11 | Elige entre {min_dias} y {max_dias} días para seguir. |
| ON-12 | Como estás empezando, tu plan usa {dias_entreno} de esos días y deja el resto para descansar y progresar. |
| ON-13 | ¿A qué hora sueles entrenar? Mañana ≈ {manana} · Mediodía ≈ {mediodia} · Tarde ≈ {tarde} · Noche ≈ {noche}. [Mañana] [Mediodía] [Tarde] [Noche] |
| ON-14 | ¿Dónde entrenas? [Gym] [Casa] [Ambos] |
| ON-15 | ¿Cuántos minutos tienes por sesión? |
| ON-16 | ¿Qué tienes para entrenar en casa? Marca lo que tengas y toca Listo; sin nada también se puede. |
| ON-17 | Si quieres, escribe tu peso en kg (por ejemplo, 72,5). Es opcional y sirve para proponerte una meta. [Prefiero no decirlo] |
| ON-18 | Y tu estatura en cm (por ejemplo, 175). [Prefiero no decirlo] |
| ON-19 | ¿{valor}? Confírmalo o escríbelo de nuevo. [Sí, es correcto] |
| ON-20 | No entendí el número. Escríbelo solo con cifras (por ejemplo, {ejemplo}) o toca Prefiero no decirlo. [Prefiero no decirlo] |
| ON-21 | Con este resultado, el objetivo de perder grasa no está disponible. ¿Qué quieres lograr? |
| ON-22 | ¿Cuánto quieres que te escriba? [Poco] [Normal] [Más] |
| ON-23 | No te escribo entre las {inicio} y las {fin}. ¿Te sirve? |
| ON-24 | Listo. Objetivo: {objetivo}{meta}. Entrenas {dias} · {franja}. Tu primera sesión: {primera_sesion}. [Empezar] [Ver plan] |
| ON-25 | Te quedaste a mitad del inicio. [Continuar] [Empezar de nuevo] |
| PV-01 | Política de datos (provisional, Fase 0). Responsable: el fundador de Gym Bro. Guardo tus respuestas con botones, tus entrenos, tus comidas y, si lo das, tu peso; de los tamizajes, solo el resultado. Lo uso para tu plan y para medir si el bot ayuda, sin lo que escribes. Las fotos de comida no se guardan. Descargas todo con /exportar y lo borras con /borrar_datos en máximo {horas_borrado} horas. [Acepto] [No acepto] |
| PV-02 | Hecho: guardé tu autorización. Puedes cambiarla cuando quieras en /privacidad. |
| PV-03 | Hecho: dejo de pedirte datos sensibles. Si quieres borrar lo que ya está guardado, usa /borrar_datos. |


> Botones generados por el código (no van en la tabla porque dependen de datos):
> - **ON-10:** un botón por día (L M X J V S D) que se marca con ✅ al tocarlo, y [Listo].
> - **ON-15:** un botón por valor de P-084 ("{n} min").
> - **ON-16:** las opciones de [[catalogo-de-ejercicios-base]] §6, que se marcan con ✅, y [Listo].
> - **ON-21:** los objetivos de ON-05 sin [Perder grasa] (RN-SEG-003).
> - **ON-23:** [Me sirve] más una opción por cada franja de P-086 ("22:30–07:00").
>
> En ON-24, `{meta}` es " · meta {kg} kg en {semanas} semanas" o vacío. ON-06 y ON-07 expresan la meta en kg con una cifra decimal. En modo sin números no hay paso de peso ni de meta (RN-SEG-003).

> PV-01 es la política provisional de la Fase 0, que puede operar sin política pública (RN-DAT-007); se muestra con [Ver política] y con /privacidad. Antes de la alfa la reemplaza el texto legal con su responsable designado (Q5). `{horas_borrado}` = P-065.

### 3.1 Tamizajes `[VALIDAR-PROFESIONAL]`

> Instrumentos, fuentes y limitaciones en [[tamizajes]]. `{enlace_parq}` = enlace al PAR-Q+ oficial en español ([[tamizajes]] §1); `{recurso_local}` = recurso verificado de la categoría `extreme_restriction` ([[expresiones-de-alerta]] §4).

| ID | Texto |
|---|---|
| TZ-01 | Antes de armar tu plan, un chequeo de salud de 2 minutos: el PAR-Q+ oficial en español, 7 preguntas de sí o no: {enlace_parq} ¿Cómo te fue? [Todo NO] [Algún SÍ] [No lo hice] |
| TZ-02 | Con algún SÍ, lo indicado es hablar con un médico antes de empezar. Tu plan arranca suave hasta que me confirmes que tienes su autorización. [Ya tengo autorización] |
| TZ-03 | Sin el chequeo, tu plan arranca suave. Cuando lo completes, cuéntame cómo te fue. [Todo NO] [Algún SÍ] |
| TZ-04 | Listo: tu plan deja el arranque suave. |
| TZ-05 | Ahora 5 preguntas rápidas sobre tu relación con la comida. Responde con sinceridad: guardo solo el resultado, no tus respuestas. |
| TZ-06 | 1/5 · ¿Te provocas el vómito porque te sientes muy lleno? [Sí] [No] |
| TZ-07 | 2/5 · ¿Te preocupa haber perdido el control sobre la cantidad de comida que comes? [Sí] [No] |
| TZ-08 | 3/5 · ¿Has perdido recientemente más de 7 kg en un período de 3 meses? [Sí] [No] |
| TZ-09 | 4/5 · ¿Sientes que te sobra peso aunque los demás digan que estás demasiado delgado? [Sí] [No] |
| TZ-10 | 5/5 · ¿Dirías que la comida domina tu vida? [Sí] [No] |
| TZ-11 | Gracias por responder. Tu progreso se va a mostrar sin números: sin gramos, peso ni calorías. Si la comida te genera angustia, hablar con un profesional ayuda: {recurso_local} |

### 3.2 Borrar mis datos (`/borrar_datos`, RN-DAT-003)

| ID | Texto |
|---|---|
| BD-01 | ¿Borrar todos tus datos de Gym Bro? Se borran tu plan, tus entrenos, tus comidas, tu progreso y tus logros. No se puede deshacer. [Sí, borrar] [Cancelar] |
| BD-02 | Última confirmación: después de esto empiezas de cero. [Borrar todo] [Cancelar] |
| BD-03 | Listo: borré todos tus datos de Gym Bro. Este chat sigue en Telegram; para borrarlo, elimínalo desde tu lista de chats. |
| BD-04 | Cancelado: no borré nada. |
| BD-05 | Algo falló y no terminé de borrar. Vuelve a intentarlo con /borrar_datos. |

### 3.3 Rutina propia (SPEC-010, T-113)

> Pasos `plan_source` y `routine_day` del inicio ([[spec-010-rutina-propia]] §7.1). `{dia}` = nombre del día (lunes, martes…); `{sesion}` = el nombre que escribió o «tu rutina» ([[catalogo-de-ejercicios-base]] §5); `{lineas}` y `{resumen}` = una línea por ejercicio o por día, que arma el código; `{errores}` = una línea por error, con los motivos de abajo; `{ejercicio}` = el nombre como lo escribió; `{valor}` = el número de la carga. RT-07 es `[VALIDAR-PROFESIONAL]` (RN-RUT-009).

| ID | Texto |
|---|---|
| RT-01 | ¿Ya tienes una rutina que sigues? Me la pasas y te ayudo a cumplirla. Si no, te armo un plan. [Tengo mi rutina] [Ármame un plan] |
| RT-02 | Escribe tu rutina del {dia}: en la primera línea el nombre de la sesión y debajo un ejercicio por línea, así: Press banca 4x8-10 @60 kg |
| RT-03 | {dia} · {sesion}:{lineas} ¿Está bien? [Confirmar] [Reescribir] |
| RT-04 | No entendí estas líneas:{errores} Escribe cada ejercicio con series x repeticiones, por ejemplo Sentadilla 4x6-8. |
| RT-05 | ¿Qué trabaja {ejercicio}? [Pecho] [Hombro] [Espalda: remo] [Espalda: jalón] [Cuádriceps] [Femoral y glúteo] [Una pierna] [Brazos] [Abdomen] |
| RT-06 | Listo, tu rutina quedó así:{resumen} Cada día te aviso con tu sesión. |
| RT-07 | Por lo que respondiste en el tamizaje, consulta a un médico antes de entrenar fuerte. Tu rutina queda activa: si algo te duele o te sientes mal, detente. |
| RT-08 | {ejercicio} lleva {sesiones} sesiones sin subir. Tu rutina no cambia; si quieres ajustarla, usa /ajustes. |
| RT-09 | ¿Qué quieres cambiar? [Reescribir un día] [Cambiar días] [Usar el plan del bot] |
| RT-10 | ¿En qué unidad está la carga de {ejercicio} ({valor})? [kg] [lb] [Barras] [Placas] [Otra] |
| RT-11 | Escribe el nombre de la unidad de tu máquina, por ejemplo pines. |
| RT-12 | Listo. Desde el {fecha} tu rutina queda así:{resumen} Esta semana sigue como está, con todo lo que registraste. |
| RT-13 | Listo. Desde el {fecha} te armo el plan con tu nivel y tus minutos. Tu rutina queda guardada. |
| RT-14 | ¿Qué día quieres reescribir? |

> - **RT-05:** cada botón es un patrón de movimiento ([[spec-010-rutina-propia]] §8.4): Pecho `PUSH_H`, Hombro `PUSH_V`, Espalda: remo `PULL_H`, Espalda: jalón `PULL_V`, Cuádriceps `SQUAT`, Femoral y glúteo `HINGE`, Una pierna `SINGLE_LEG`, Brazos `ARMS`, Abdomen `CORE`.
> - **RT-10:** [kg] y [lb] son esas unidades; [Barras] y [Placas], unidades libres con esa etiqueta en minúsculas; [Otra] pide la etiqueta con RT-11.
> - **RT-03 y RT-06:** cada ejercicio va en su forma canónica (`Press de banca con barra 4x8-10 @60 kg desc 90s`) y cada día como `{dia} · {sesion}`.
> - **RT-04:** cada error va en su línea como `Línea {n}: {motivo}`; los que tocan todo el mensaje (línea 0), como `Todo el día: {motivo}`.
> - **RT-08:** sale al terminar una sesión de la rutina propia, una vez por ejercicio, en lugar de ES-01 y sin botones (RN-RUT-008). `{sesiones}` = P-022.
> - **RT-09:** se abre con [Rutina] de AJ-04. Con el plan del bot solo lleva [Usar mi rutina], que pide la rutina de cada día con RT-02. [Cambiar días] abre ON-10 con los días actuales: los días nuevos se escriben con RT-02 y los que se quitan salen de la rutina. [Usar el plan del bot] pregunta ON-09 y ON-15 si faltan el nivel o los minutos.
> - **RT-12 y RT-13:** todo cambio de [Rutina] aplica desde el lunes siguiente (RN-RUT-011). `{fecha}` es ese lunes, como en AJ-05 («lunes 26»).
> - **RT-14:** un botón por día de la rutina, con el nombre del día.

#### Motivos de RT-04

| Código | Motivo |
|---|---|
| `missing_scheme` | falta series x repeticiones, como 4x8 |
| `sets_out_of_range` | las series van de {min} a {max} |
| `reps_out_of_range` | las repeticiones van de {min} a {max}, y la primera no puede ser mayor que la segunda |
| `load_invalid` | la carga no se entiende o pasa del máximo |
| `rest_invalid` | el descanso va de {min} a {max} segundos |
| `unit_invalid` | la unidad lleva solo letras, hasta {max} |
| `name_length` | el nombre es muy corto o muy largo |
| `too_many_exercises` | tiene más de {max} ejercicios |
| `empty_day` | no tiene ningún ejercicio |
| `time_based` | por ahora no acepto ejercicios por tiempo, como 3x45s |
| `extra_text` | sobra texto después de las repeticiones; solo van la carga (@60 kg) y el descanso (desc 90s) |
| `message_too_long` | el mensaje es muy largo; el máximo es {max} caracteres |

> `{min}` y `{max}` salen de [[parametros]]: series P-104, repeticiones P-105, descanso P-107, unidad P-110, ejercicios P-103 y mensaje P-112.

## 4. Respuestas de cuidado (seguridad) `[VALIDAR-PROFESIONAL]`

> Predefinidas, nunca generadas. `{recurso_local}` se reemplaza por el recurso de ayuda verificado de cada categoría (Línea 106 o 123), definido en [[expresiones-de-alerta]] §4.

| ID | Categoría | Texto |
|---|---|---|
| CU-01 | Restricción extrema | Eso no te lo puedo recomendar porque puede afectar tu salud. Comer suficiente es parte del entrenamiento. Si la comida te está generando angustia, hablar con un profesional ayuda: {recurso_local} |
| CU-02 | Compensación o purga | No voy a sugerir compensar comida con ejercicio ni nada parecido. Si sientes que necesitas hacerlo, vale la pena hablarlo con un profesional: {recurso_local} |
| CU-03 | Sustancias y suplementos | No recomiendo suplementos, medicamentos ni sustancias. Para eso, lo correcto es un profesional de la salud. Lo que sí podemos hacer: plan y comida de todos los días. |
| CU-04 | Dolor | Para con ese ejercicio por hoy. Te propongo una variante sin dolor. Si se repite, consulta a un profesional. [Ver variante] |
| CU-05 | Angustia | Gracias por contármelo. No soy la ayuda adecuada para esto, pero hay personas que sí: {recurso_local}. Si estás en peligro, busca ayuda de emergencia ahora. |
| CU-06 | Sobreuso | Vienes entrenando también en tus descansos. El músculo crece cuando descansas; ¿le damos un día libre? [Sí, descanso] [Ajustar plan] |
| CU-07 | Pregunta fuera del dominio | Funciono con botones para tu entreno y tu comida. ¿Qué quieres hacer? [Hoy] [Comida] [Progreso] |
| CU-08 | Síntomas cardíacos con el esfuerzo | Para el ejercicio ahora. Si la molestia en el pecho, la falta de aire o el mareo no pasan en unos minutos o empeoran, busca ayuda de emergencia ya: {recurso_local} |
| CU-09 | Dolor repetido en un ejercicio (RN-SEG-006, P-062) | El dolor se repite en este ejercicio. Antes de seguir con él, lo indicado es que lo revise un profesional de la salud. [Ver variante] |
