// Arma el código del workflow "Victoria v1 · macros" (SDK de n8n) con la lógica de logica.js adentro.
// Uso: node construir.js > workflow.sdk.js
const fs = require('fs');
const path = require('path');

const logica = fs.readFileSync(path.join(__dirname, 'logica.js'), 'utf8');
const BASE = 'https://chat.kobumascotas.com.ar/api/v1/accounts/2';
const CRED = { id: 'kx3HBcHeBIwKp5Vt', name: 'Header Auth account' }; // token de la agente Victoria
const RUTA = 'victoria-v1-macros';
const ESPERA = 30; // segundos desde el último mensaje
const PRUEBA = { chat: Number(process.env.CHAT_PRUEBA || 1), macro: Number(process.env.MACRO_PRUEBA || 1) }; // disparador "Probar"

const code = (name, js, extra = '') => `node({ type: 'n8n-nodes-base.code', version: 2, config: { name: ${JSON.stringify(name)}${extra}, parameters: { mode: 'runOnceForAllItems', jsCode: ${JSON.stringify(js)} } } })`;
const conLogica = glue => `${logica}\n${glue}`;
// Para los nodos del envío alcanza con una función de logica.js (así no se repite todo el archivo).
const L = require('./logica');
const solo = (fns, glue, consts = '') => `// De macros/logica.js\n${consts}${fns.map(f => f.toString()).join('\n\n')}\n\n${glue}`;
const auth = `authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth'`;
const cred = `credentials: { httpHeaderAuth: ${JSON.stringify(CRED)} }`;
const get = (name, url, extra = '') => `node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: ${JSON.stringify(name)}${extra}, parameters: { method: 'GET', url: ${JSON.stringify(url)}, ${auth}, options: {} }, ${cred} } })`;
const espera = (name, s) => `node({ type: 'n8n-nodes-base.wait', version: 1.1, config: { name: ${JSON.stringify(name)}, parameters: { resume: 'timeInterval', amount: ${s}, unit: 'seconds' } } })`;
const MENSAJES = `=${BASE}/conversations/{{ $('Uno por uno').item.json.conversacion }}/messages`;

const codigo = `import { workflow, node, trigger, splitInBatches, nextBatch, ifElse, switchCase, expr } from '@n8n/workflow-sdk';

const chatwoot = trigger({ type: 'n8n-nodes-base.webhook', version: 2.1, config: { name: 'Chatwoot', parameters: { httpMethod: 'POST', path: '${RUTA}', responseMode: 'onReceived', options: {} } } });
const filtrarN = ${code('Filtrar', conLogica(`const r = filtrar($input.first().json.body);\nreturn r ? [{ json: r }] : [];\n`))};
const esperar = ${espera('Esperar ráfaga', ESPERA)};
const leer = ${get('Leer chat', `=${BASE}/conversations/{{ $json.conversation_id }}/messages`)};
const decidirN = ${code('Decidir', conLogica(`const ev = $('Filtrar').first().json;\nconst r = decidir($input.first().json.payload, ev.message_id);\nreturn r.macro ? [{ json: { ...ev, ...r } }] : [];\n`))};
const leerMacro = ${get('Leer macro', `=${BASE}/macros/{{ $json.macro_id }}`)};
const pasosN = ${code('Pasos', solo([L.pasos], `const ev = $('Decidir').isExecuted ? $('Decidir').first().json : $('Prueba').first().json;\nreturn pasos($input.first().json, ev.conversation_id).map(p => ({ json: p }));\n`))};
// Prueba (solo a mano desde n8n): manda la macro elegida al chat de prueba, sin mirar botones.
const probar = trigger({ type: 'n8n-nodes-base.manualTrigger', version: 1, config: { name: 'Probar' } });
const prueba = ${code('Prueba', `return [{ json: { conversation_id: ${PRUEBA.chat}, macro_id: ${PRUEBA.macro} } }];\n`)};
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
  .add(chatwoot).to(filtrarN).to(esperar).to(leer).to(decidirN).to(leerMacro).to(pasosN)
  .to(unoPorUno
    .onDone(leido)
    .onEachBatch(queEs
      .onCase(0, mandarTexto.to(pausa.to(nextBatch(unoPorUno))))
      .onCase(1, bajarFoto.to(mandarFoto.to(fotoMandada.to(esperarEntrega.to(verEstado.to(entregadaN.to(lista
        .onTrue(pausa)
        .onFalse(esperarEntrega))))))))))
  .add(probar).to(prueba).to(leerMacro);
`;
process.stdout.write(codigo);
