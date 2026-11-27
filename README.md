# Victoria

Automatización del WhatsApp de Kobu Mascotas sobre Chatwoot + n8n.
Se arma de cero, de a una pieza por vez.

## v1 · macros (`macros/`)

Sin IA. Hace una sola cosa:

> Si el cliente toca un botón de una plantilla, Victoria le contesta con la
> macro de Chatwoot que corresponde. Si no es eso, no hace nada.

| El cliente toca | Victoria corre la macro |
|---|---|
| un botón que dice "catálogo" (ej. *Ver catálogo*) | **cat** |
| un botón que dice "combo" (ej. *Quiero el combo*, *Ver combo de 15 camas*) | **combo** |
| los dos | **cat** (ya trae el combo) |

Cómo funciona:

```
Chatwoot → Filtrar → Esperar 30 s → Leer chat → Decidir → Mandar macro → Marcar leído
```

- **Filtrar:** solo pasan los mensajes del cliente que parecen botón. Todo lo
  demás se descarta al instante.
- **Esperar 30 s:** junta lo que el cliente mande en ese rato.
- **Decidir:** contesta solo si, pasados los 30 s:
  - el último mensaje del chat es el botón (si escribió algo después, nada);
  - todo lo que mandó desde nuestro último mensaje son botones (si escribió
    texto, nada). Un saludo suelto ("hola", "buenas", "buen día") no cuenta:
    "Hola!" + botón igual recibe la macro;
  - nuestro último mensaje no es de Victoria (no repite).
- **Mandar macro:** corre la macro de Chatwoot tal cual está (textos y fotos).
  Para cambiar lo que dice, se edita la macro en Chatwoot; no hay que tocar n8n.
- **Marcar leído:** el chat queda sin no leídos. Los que Victoria no contestó
  siguen con su contador para que los vea Santiago.

No asigna, no etiqueta, no toma ni pasa chats.

### Archivos

- `macros/logica.js`: toda la lógica (filtrar y decidir).
- `macros/construir.js`: arma el workflow de n8n con esa lógica adentro
  (`node macros/construir.js > macros/workflow.sdk.js`).
- `macros/pruebas/`: pruebas (`node --test macros/pruebas/*.test.js`).

### En n8n y Chatwoot

- Workflow **"Victoria v1 · macros"** (`EUrTUeEsoM0uABjH`), **publicado el
  27/11/2026**. Webhook `https://n8n.kobumascotas.com.ar/webhook/victoria-v1-macros`,
  registrado en Chatwoot como webhook id 3 (`victoria-v1-macros`, solo
  `message_created`).
- Para apagarla: despublicar el workflow en n8n. No hace falta tocar Chatwoot.
- Usa la credencial del token de la agente Victoria (header `api-access-token`).
- Macros de Chatwoot: `combo` (id 1) y `cat` (id 3). Si se borran y se
  rehacen, cambian los ids: actualizar `MACROS` en `logica.js`.

## Legado

El repo `s7urq/kobu-agente` y los workflows viejos (Victoria 2 y 3, etc.)
quedan solo como referencia. No se reusa su flujo de respuestas.
