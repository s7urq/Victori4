# Victoria

Automatización del WhatsApp de Kobu Mascotas sobre Chatwoot + n8n.
Se arma de cero, de a una pieza por vez.

## v1 · macros (`macros/`) · combos de Navidad

Sin IA. Recorre un solo camino feliz y, si el chat se sale de ahí, **no
contesta nada** (lo ve Santiago).

```
ENTRADA 1 · toca un combo                 ENTRADA 2 · toca "Ver catálogo"
("Ver ropa y accesorios" o                catalogo (link + aviso: los combos
 "Ver camas + ropa")                        no están en el catálogo)
intro ("Dalee, te paso el detalle!")      placa ropa + placa camas
placa SOLO del combo que tocó
(las 2 si tocó las 2 en los 30 s)
              └──────────────┬──────────────┘
   pregunta-fotos ("Despachamos todos los combos el lunes!" / "Te gustaría
                   encargar uno?" / "El precio especial dura hasta el sábado 5/12")
                             │
                   fin de Victoria: sigue Santiago

ENTRADA 3 · contesta el contestador automático del local
auto-intro ("Holaa, te dejo info de los combos!") → placa ropa + placa camas →
auto-cierre ("Despachamos todos los combos el lunes!" / "El precio especial…")
```

- **Pide un combo escribiendo:** después de recibir una placa ("y el de camas?",
  "pasame el otro", "los 2") o contestando a la plantilla sin tocar botón
  ("ropita"), cuenta como si hubiera tocado el botón. Solo frases cortas hechas
  de palabras conocidas: con cualquier otra cosa ("cuánto sale la cama grande?")
  es silencio. Texto de relleno junto a un botón ("Mostrame este también porfa")
  no corta el camino.
- **Contestador automático:** si a la plantilla solo le contestó el mensaje
  automático del local ("Gracias por comunicarte…", "En breve te
  respondemos"…), van los 2 combos con `auto-intro` y `auto-cierre`.
  `CONTESTAR_AUTOMATICAS = false` lo apaga.

- **Nunca repite:** anota en el atributo `victoria` de la conversación qué ya
  mandó, junto con el id de la plantilla (`38528:ropa,catalogo`), antes de
  empezar a mandar. Si toca el otro combo después, recibe solo esa placa y la
  pregunta. Si le llega una plantilla nueva, arranca de cero.
- **Silencio** si el cliente escribe algo que no es un botón, un saludo suelto,
  un pedido de combo corto o un contestador automático (una pregunta, un "no",
  un audio...), o si alguien del equipo escribió en el chat después de
  Victoria. Queda con su contador de no leídos.
- **Esperar 30 s** después de cada mensaje y decidir con el último.
- **Mandar, paso a paso:** cada texto y cada foto por separado, en orden;
  después de cada foto espera que WhatsApp la marque entregada (máx. 20 s).
  Completa `{{conversation.display_id}}` en el link del catálogo.
- **Solo algunos chats:** `SOLO_CHATS=1` al construir limita a Victoria a esos
  chats (para probar en vivo); vacío = todos.
- **Probar:** disparador manual que manda piezas al chat de prueba
  (`CHAT_PRUEBA`, `PIEZAS_PRUEBA`, `ESTADO_PRUEBA` al construir).
- **Marcar leído** los chats que Victoria contestó.

### Macros de Chatwoot (por nombre)

| Macro | Qué tiene |
|---|---|
| `intro` | "Dalee, te paso el detalle!" |
| `catalogo` | texto con el link `kobumascotas.com.ar/catalogo?c=ch{{conversation.display_id}}` + texto del aviso |
| `placa-ropa` | placa "De fiestas con Kobu" |
| `placa-camas` | placa "Navidad con Kobu" |
| `pregunta-fotos` | "Despachamos todos los combos el lunes!" / "De dónde sos? Así te digo cuándo te llegaría!" / "El precio especial dura hasta el sábado 5/12" |
| `auto-intro` | "Holaa, te dejo info de los combos!" |
| `auto-cierre` | "Despachamos todos los combos el lunes!" / "El precio especial dura hasta el sábado 5/12" |
| `fotos` | fotos de ropa, fotos de camas, "Cuál te copó más?" (hoy sin usar: `OFRECER_FOTOS = false`) |

Ids actuales: `catalogo` 4, `pregunta-fotos` 5, `placa-ropa` 6, `placa-camas` 7,
`fotos` 8, `intro` 9, `auto-intro` 10, `auto-cierre` 11. El último mensaje es
el del precio porque es el que queda en la vista previa del chat. Las creó la agente Victoria por API, así que son **personales de
Victoria** (una agente no puede crear macros globales).

Se buscan por nombre: si se borran y se rehacen con el mismo nombre, sigue
andando. Para cambiar lo que dicen, se editan en Chatwoot. Si falta alguna,
Victoria no manda nada en ese chat.

### Archivos

- `macros/logica.js`: toda la lógica (filtrar y decidir).
- `macros/construir.js`: arma el workflow de n8n con esa lógica adentro
  (`node macros/construir.js > macros/workflow.sdk.js`).
- `macros/pruebas/`: pruebas (`node --test macros/pruebas/*.test.js`).

### En n8n y Chatwoot

- Workflow **"Victoria v1 · navidad"** (`mBu2S8Xj72z6zLBt`), **publicado el
  04/12/2026 para todos los chats**. El 04/12 se les contestó también a los 10
  chats que habían tocado un botón antes de publicarla.
- Workflow **"Victoria v1 · macros"** (`EUrTUeEsoM0uABjH`): la versión vieja
  (Black Friday), **despublicada**. Usan el mismo webhook: no publicar las dos.
- Workflow **"Victoria · armar macros (temporal)"** (`1p75RALYo9PQ0kTC`),
  **despublicado**: webhook con el token de Victoria para subir fotos y editar
  macros por API. Publicarlo solo mientras se usa. Webhook `https://n8n.kobumascotas.com.ar/webhook/victoria-v1-macros`,
  registrado en Chatwoot como webhook id 3 (`victoria-v1-macros`, solo
  `message_created`).
- Para apagarla: despublicar el workflow en n8n. No hace falta tocar Chatwoot.
- Usa la credencial del token de la agente Victoria (header `api-access-token`).

## Legado

El repo `s7urq/kobu-agente` y los workflows viejos (Victoria 2 y 3, etc.)
quedan solo como referencia. No se reusa su flujo de respuestas.
