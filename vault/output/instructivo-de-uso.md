---
titulo: Instructivo de uso de Gym Bro
tipo: output-guia
hito: H4
estado: borrador
version: 0.1.0
creado: 2026-11-22
actualizado: 2026-11-22
deriva_de: [plantillas-de-mensajes, flujos-de-usuario]
fuentes: []
relacionados: [plantillas-de-mensajes, guia-protocolo-n-de-1, guia-despliegue-railway]
---

# Instructivo de uso de Gym Bro

> Cómo empezar a usar el bot y qué hace cada comando. Gym Bro funciona con botones: casi nunca tienes que escribir.

## 1. Cómo empezar

1. Busca **@GymBroPalmira_bot** en Telegram y abre el chat.
2. Envía `/start`.
3. Responde las preguntas del inicio con los botones. Toma unos minutos y al final recibes tu plan de la semana.
4. Desde ese momento, el bot te escribe cuando toca entrenar o registrar, sin pasarse del límite que elegiste.

## 2. Teclado de abajo

| Botón | Qué hace |
|---|---|
| 🏋️ **Hoy** | Lo mismo que `/hoy`: tu sesión o tu misión del día. |
| 🍽️ **Comida** | Registra lo que comiste. Las comidas frecuentes se guardan con un toque. Si no, eliges porciones con la mano como medida: palma para proteína, mano ahuecada para carbohidratos, puño para verduras y pulgar para grasas. También puedes usar una plantilla, repetir lo de ayer o editar tus frecuentes. |
| 📈 **Progreso** | Lo mismo que `/progreso`. |

## 3. Comandos

Están en el botón de menú del chat, o puedes escribirlos.

| Comando | Para qué sirve |
|---|---|
| `/start` | Empieza el inicio o lo retoma donde lo dejaste. Te pide confirmar que tienes 18 años o más, tu autorización para guardar datos, tu objetivo, tu experiencia, los días y la franja en que puedes entrenar, el lugar, los minutos por sesión y unas preguntas de seguridad. El peso y la estatura son opcionales. Cuando el inicio ya está completo, usa los botones de abajo. |
| `/hoy` | Muestra lo que toca hoy. Si es día de entreno, eliges la versión Gym, Casa o Exprés de 15 minutos y confirmas cada serie con un toque. Si es día de descanso, el día cuenta con tu comida o con unos minutos de movilidad. Con [Hoy no puedo] puedes hacer la exprés, mover la sesión a otro día o descansar, sin deuda. |
| `/plan` | Muestra tu plan de la semana: qué sesión toca cada día y cuáles son de descanso. El plan sale de tus días disponibles, tu nivel y tu objetivo. Si quieres cambiar los días, usa `/ajustes`. |
| `/progreso` | Muestra tus días que cuentan, tu racha, tu nivel y cómo va tu objetivo. Desde aquí registras tu peso con botones de más y menos, y abres tu bitácora de logros. |
| `/logros` | Abre tu bitácora con tus logros y tus récords personales, de los más antiguos a los más recientes. Cada récord muestra la carga y las repeticiones con que lo lograste. |
| `/ajustes` | Abre el menú de ajustes. En **Mensajes** cambias cuántos mensajes recibes, las horas de silencio y qué tipos de mensaje quieres. En **Días de entreno** cambias tus días y el plan nuevo empieza el lunes siguiente. En **Objetivo** eliges otro objetivo y tu historial se conserva. |
| `/pausa` | Detiene los mensajes que el bot te envía por su cuenta durante 1, 3, 7 o 14 días. Los comandos y los botones siguen funcionando. Si quieres volver antes, envía `/pausa` otra vez y toca [Reanudar]. |
| `/exportar` | Te envía por Telegram un archivo ZIP con todos tus datos: sesiones, series, comidas, días, logros y mediciones, en CSV y en JSON. Primero te pide confirmar. El archivo no se guarda en el servidor; guárdalo en un lugar seguro, porque es información personal. |
| `/privacidad` | Muestra qué datos se guardan y para qué, y tu autorización actual. Desde aquí puedes darla o retirarla. Si la retiras, el bot deja de pedirte datos sensibles, pero lo ya guardado sigue ahí hasta que uses `/borrar_datos`. |
| `/borrar_datos` | Borra todos tus datos de Gym Bro: plan, entrenos, comidas, progreso y logros. Pide dos confirmaciones y no se puede deshacer. El chat de Telegram no se borra; para eso, elimínalo desde tu lista de chats. Después puedes empezar de cero con `/start`. |
| `/lab` | Solo para el fundador; no aparece en el menú. Muestra las métricas de la semana en curso: días que cuentan (M01), tasa de acción de los mensajes (M03), toques por serie y segundos por comida (M04) y violaciones del motor de mensajes (G06). Para cualquier otra cuenta, responde como un mensaje fuera de tema. |

## 4. Bueno saber

- **Un día cuenta** si entrenas, si haces la movilidad en un día de descanso o si cumples la mitad de tu comida. Fallar un día nunca te quita lo que ya llevas.
- **Lo de ayer se puede registrar** hasta las 12:00 del día siguiente: el bot te pregunta si hiciste la sesión de ayer.
- **El bot no conversa.** Si escribes algo que no entiende, te muestra los botones de Hoy, Comida y Progreso.
