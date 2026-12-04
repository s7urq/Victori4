// Arma el código del workflow "Victoria v1 · macros" (SDK de n8n) con la lógica de logica.js adentro.
// Ahora: combos de Navidad, armados con piezas (macros de Chatwoot por nombre).
// Uso: node construir.js > workflow.sdk.js

const BASE = 'https://chat.kobumascotas.com.ar/api/v1/accounts/2';
const CRED = { id: 'kx3HBcHeBIwKp5Vt', name: 'Header Auth account' }; // token de la agente Victoria
const RUTA = 'victoria-v1-macros';
const ESPERA = 30; // segundos desde el último mensaje
// Solo estos chats (para probar antes de abrirla a todos). Vacío = todos.
const SOLO_CHATS = (process.env.SOLO_CHATS || '').split(',').filter(Boolean).map(Number);
// Disparador "Probar": manda estas piezas al chat de prueba y le deja este estado (vacío = arranca de cero).
const PRUEBA = {
  chat: Number(process.env.CHAT_PRUEBA || 1),
  piezas: (process.env.PIEZAS_PRUEBA || 'catalogo,placa-ropa,placa-camas,pregunta-fotos,fotos').split(','),
  estado: process.env.ESTADO_PRUEBA || '',
};

const code = (name, js, extra = '') => `node({ type: 'n8n-nodes-base.code', version: 2, config: { name: ${JSON.stringify(name)}${extra}, parameters: { mode: 'runOnceForAllItems', jsCode: ${JSON.stringify(js)} } } })`;
// Cada nodo lleva solo las funciones de logica.js que usa (así no se repite todo el archivo).
const L = require('./logica');
const solo = (fns, glue, consts = '') => `// De macros/logica.js\n${consts}${fns.map(f => f.toString()).join('\n\n')}\n\n${glue}`;
// Lo mínimo que usan Filtrar y Pasos.
const BASICO = `const normal = ${L.normal.toString()};\nconst palabras = ${L.palabras.toString()};\n`;
const DECIDIR = `const VICTORIA_ID = ${L.VICTORIA_ID};\nconst OFRECER_FOTOS = ${L.OFRECER_FOTOS};\nconst ATRIBUTO = ${JSON.stringify(L.ATRIBUTO)};\nconst PIEZAS = ${JSON.stringify(L.PIEZAS)};\nconst soloTexto = ${L.soloTexto.toString()};\nconst leerEstado = ${L.leerEstado.toString()};\n`;
const SIES = `const SI = ${L.SI};\nconst RELLENO = ${L.RELLENO};\n`;
// Pedidos de combo escritos y respuestas automáticas de los locales.
const PIDE = `const PIDE = { ${Object.entries(L.PIDE).map(([k, r]) => `${k}: ${r}`).join(', ')} };\nconst RELLENO_PIDE = ${L.RELLENO_PIDE};\nconst AUTO = ${L.AUTO};\nconst CONTESTAR_AUTOMATICAS = ${L.CONTESTAR_AUTOMATICAS};\nconst esAutomatica = ${L.esAutomatica.toString()};\n`;
const auth = `authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth'`;
const cred = `credentials: { httpHeaderAuth: ${JSON.stringify(CRED)} }`;
const get = (name, url, extra = '') => `node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: ${JSON.stringify(name)}${extra}, parameters: { method: 'GET', url: ${JSON.stringify(url)}, ${auth}, options: {} }, ${cred} } })`;
const espera = (name, s) => `node({ type: 'n8n-nodes-base.wait', version: 1.1, config: { name: ${JSON.stringify(name)}, parameters: { resume: 'timeInterval', amount: ${s}, unit: 'seconds' } } })`;
const MENSAJES = `=${BASE}/conversations/{{ $('Uno por uno').item.json.conversacion }}/messages`;

const codigo = `import { workflow, node, trigger, splitInBatches, nextBatch, ifElse, switchCase, expr } from '@n8n/workflow-sdk';

const chatwoot = trigger({ type: 'n8n-nodes-base.webhook', version: 2.1, config: { name: 'Chatwoot', parameters: { httpMethod: 'POST', path: '${RUTA}', responseMode: 'onReceived', options: {} } } });
const filtrarN = ${code('Filtrar', solo([L.botonDeTexto, L.esSaludo, L.esSi, L.pideCombo, L.filtrar], `const SOLO_CHATS = ${JSON.stringify(SOLO_CHATS)}; // vacío = todos los chats\nconst r = filtrar($input.first().json.body);\nif (r && SOLO_CHATS.length && !SOLO_CHATS.includes(r.conversation_id)) return [];\nreturn r ? [{ json: r }] : [];\n`, BASICO + SIES + PIDE))};
const esperar = ${espera('Esperar ráfaga', ESPERA)};
const leer = ${get('Leer chat', `=${BASE}/conversations/{{ $json.conversation_id }}/messages`)};
const leerConv = ${get('Leer conversación', `=${BASE}/conversations/{{ $('Filtrar').first().json.conversation_id }}`)};
const decidirN = ${code('Decidir', solo([L.botonDeTexto, L.esSaludo, L.esSi, L.boton, L.esRelleno, L.pideCombo, L.decidir, L.guardarEstado], `const ev = $('Filtrar').first().json;\nconst conv = $input.first().json;\nconst r = decidir($('Leer chat').first().json.payload, ev.message_id, conv.custom_attributes);\nreturn r.piezas ? [{ json: { ...ev, piezas: r.piezas, atributos: guardarEstado(conv.custom_attributes, r.estado) } }] : [];\n`, BASICO + SIES + PIDE + DECIDIR))};
const leerMacros = ${get('Leer macros', `=${BASE}/macros`)};
const pasosN = ${code('Pasos', solo([L.pasos], `const ev = $('Decidir').isExecuted ? $('Decidir').first().json : $('Prueba').first().json;\nreturn pasos($input.first().json, ev.piezas, ev.conversation_id).map(p => ({ json: p }));\n`, BASICO))};
// Antes de mandar nada, Victoria anota qué va a mandar (así un botón que llega a mitad del envío no repite).
const guardar = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Guardar estado', executeOnce: true, parameters: { method: 'POST', url: "=${BASE}/conversations/{{ $('Pasos').first().json.conversacion }}/custom_attributes", ${auth}, sendBody: true, specifyBody: 'json', jsonBody: "={{ JSON.stringify({ custom_attributes: ($('Decidir').isExecuted ? $('Decidir') : $('Prueba')).first().json.atributos }) }}", options: {} }, ${cred} } });
const retomar = ${code('Retomar pasos', `return $('Pasos').all();\n`)};
// Prueba (solo a mano desde n8n): manda la macro elegida al chat de prueba, sin mirar botones.
const probar = trigger({ type: 'n8n-nodes-base.manualTrigger', version: 1, config: { name: 'Probar' } });
const prueba = ${code('Prueba', `return [{ json: { conversation_id: ${PRUEBA.chat}, piezas: ${JSON.stringify(PRUEBA.piezas)}, atributos: { victoria: ${JSON.stringify(PRUEBA.estado)} } } }];\n`)};
const unoPorUno = splitInBatches({ version: 3, config: { name: 'Uno por uno', parameters: { batchSize: 1, options: {} } } });
const queEs = switchCase({ version: 3.2, config: { name: '¿Texto o foto?', parameters: { rules: { values: [
  { outputKey: 'texto', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.tipo }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'texto' }], combinator: 'and' } },
  { outputKey: 'foto', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.tipo }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'foto' }], combinator: 'and' } },
] }, options: {} } } });
const mandarTexto = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Mandar texto', onError: 'continueRegularOutput', parameters: { method: 'POST', url: ${JSON.stringify(MENSAJES)}, ${auth}, sendBody: true, specifyBody: 'json', jsonBody: "={{ JSON.stringify({ content: $('Uno por uno').item.json.texto, message_type: 'outgoing', private: false }) }}", options: {} }, ${cred} } });
const pausa = ${espera('Pausa', 1)};
const bajarFoto = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Bajar foto', onError: 'continueRegularOutput', parameters: { method: 'GET', url: "={{ $json.url }}", options: { response: { response: { responseFormat: 'file' } } } } } });
const mandarFoto = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Mandar foto', onError: 'continueRegularOutput', parameters: { method: 'POST', url: ${JSON.stringify(MENSAJES)}, ${auth}, sendBody: true, contentType: 'multipart-form-data', bodyParameters: { parameters: [
  { name: 'message_type', value: 'outgoing' }, { name: 'private', value: 'false' },
  { parameterType: 'formBinaryData', name: 'attachments[]', inputDataFieldName: 'data' },
] }, options: {} }, ${cred} } });
const fotoMandada = ${code('Foto mandada', `const m = $input.first().json;\nreturn [{ json: { msg_id: m.id || null, desde: m.created_at || Math.floor(Date.now() / 1000) } }];\n`)};
const esperarEntrega = ${espera('Esperar entrega', 1.5)};
const verEstado = ${get('Ver estado', MENSAJES, ", onError: 'continueRegularOutput'")};
const entregadaN = ${code('¿Entregada?', solo([L.entregada], `const p = $('Esperar entrega').item.json;\nconst lista = !p.msg_id || entregada($input.first().json.payload, p.msg_id, p.desde, Date.now() / 1000);\nreturn [{ json: { ...p, lista } }];\n`, `const ENTREGA_MAX = ${L.ENTREGA_MAX};\n\n`))};
const lista = ifElse({ version: 2.2, config: { name: '¿Lista?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' }, conditions: [{ leftValue: expr('{{ $json.lista }}'), operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' } } } });
const leido = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Marcar leído', executeOnce: true, parameters: { method: 'POST', url: "=${BASE}/conversations/{{ $('Pasos').first().json.conversacion }}/update_last_seen", ${auth}, options: {} }, ${cred} } });

export default workflow('victoria-v1-macros', 'Victoria v1 · macros')
  .add(chatwoot).to(filtrarN).to(esperar).to(leer).to(leerConv).to(decidirN).to(leerMacros).to(pasosN).to(guardar).to(retomar)
  .to(unoPorUno
    .onDone(leido)
    .onEachBatch(queEs
      .onCase(0, mandarTexto.to(pausa.to(nextBatch(unoPorUno))))
      .onCase(1, bajarFoto.to(mandarFoto.to(fotoMandada.to(esperarEntrega.to(verEstado.to(entregadaN.to(lista
        .onTrue(pausa)
        .onFalse(esperarEntrega))))))))))
  .add(probar).to(prueba).to(leerMacros);
`;
process.stdout.write(codigo);
