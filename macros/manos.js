// "Manos" del asistente: herramientas para la sesión que hace el seguimiento de los chats.
// Uso: node macros/manos.js > macros/manos.sdk.js
// No se publica: se corre desde la sesión con execute_workflow (modo manual, webhookData.body = pedido).
// Pedidos:
//   { accion: 'pendientes', etiqueta?: 'fiestas', todos?: false }  → chats donde el último mensaje es del cliente (o todos)
//   { accion: 'leer', chat }                                       → últimos ~20 mensajes del chat
//   { accion: 'texto', chat, textos: ['...', '...'] }              → manda esos textos, en orden (como Victoria)
//   { accion: 'nota', chat, nota }                                 → nota privada en el chat (no le llega al cliente)
//   { accion: 'macros', chat, piezas: ['placa-ropa', ...], estado? } → manda macros por nombre (fotos incluidas) vía Victoria

const BASE = 'https://chat.kobumascotas.com.ar/api/v1/accounts/2';
const CRED = JSON.stringify({ httpHeaderAuth: { id: 'kx3HBcHeBIwKp5Vt', name: 'Header Auth account' } });
const AUTH = "authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth'";
const S = JSON.stringify;
const regla = v => `{ outputKey: ${S(v)}, conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.body.accion }}'), operator: { type: 'string', operation: 'equals' }, rightValue: ${S(v)} }], combinator: 'and' } }`;
const code = (name, js) => `node({ type: 'n8n-nodes-base.code', version: 2, config: { name: ${S(name)}, parameters: { mode: 'runOnceForAllItems', jsCode: ${S(js)} } } })`;
const http = (name, method, url, extra = '') => `node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: ${S(name)}, onError: 'continueRegularOutput', parameters: { method: ${S(method)}, url: ${S(url)}, ${AUTH}${extra ? ', ' + extra : ', options: {}'} }, credentials: ${CRED} } })`;
const body = b => `sendBody: true, specifyBody: 'json', jsonBody: ${S(b)}`;
const lote = (n, ms) => `options: { batching: { batch: { batchSize: ${n}, batchInterval: ${ms} } } }`;

const RESUMEN = `
const todos = !!$('Pedido').first().json.body.todos;
const chats = $('Chats').all();
const quien = m => m.message_type === 0 ? 'cliente' : ((m.sender || {}).name || 'nosotros');
const linea = m => quien(m) + ': ' + (m.content || (m.attachments || []).map(a => '[' + a.file_type + ']').join(' ') || '').replace(/\\s+/g, ' ').slice(0, 200) + ((m.content_attributes || {}).in_reply_to ? ' (botón)' : '');
const out = [];
$input.all().forEach((it, k) => {
  const c = chats[k].json;
  const msgs = ((it.json || {}).payload || []).filter(m => !m.private && (m.message_type === 0 || m.message_type === 1)).sort((a, b) => a.id - b.id);
  const u = msgs[msgs.length - 1];
  if (!u) return;
  const pendiente = u.message_type === 0;
  if (!pendiente && !todos) return;
  out.push({ json: { chat: c.id, nombre: c.nombre, pendiente, ultimo_de: quien(u), hace_min: Math.round((Date.now() / 1000 - u.created_at) / 60), victoria: c.victoria,
    ultimos: pendiente ? msgs.slice(-8).map(linea) : [linea(u)] } });
});
return [{ json: { cantidad: out.length, chats: out.sort((a, b) => a.json.hace_min - b.json.hace_min).map(o => o.json) } }];
`;
const MOSTRAR = `
const p = $input.first().json;
const msgs = (p.payload || []).filter(m => m.message_type === 0 || m.message_type === 1).sort((a, b) => a.id - b.id);
const c = (p.meta || {}).contact || {};
return [{ json: { chat: $('Pedido').first().json.body.chat, nombre: c.name, etiquetas: (p.meta || {}).labels, mensajes: msgs.map(m => ({ id: m.id, hora: new Date(m.created_at * 1000).toISOString(), de: m.message_type === 0 ? 'cliente' : ((m.sender || {}).name || 'nosotros') + (m.private ? ' (nota)' : ''), texto: m.content, adjuntos: (m.attachments || []).map(a => a.file_type), boton: !!(m.content_attributes || {}).in_reply_to, estado: m.status })) } }];
`;
const ARMAR = `
const b = $('Pedido').first().json.body;
const attrs = { ...($input.first().json.custom_attributes || {}) };
if (b.estado) attrs.victoria = b.estado;
return [{ json: { conversation_id: Number(b.chat), piezas: b.piezas || [], atributos: attrs } }];
`;

console.log(`import { workflow, node, trigger, switchCase, expr } from '@n8n/workflow-sdk';

const pedido = trigger({ type: 'n8n-nodes-base.webhook', version: 2.1, config: { name: 'Pedido', parameters: { httpMethod: 'POST', path: 'victoria-manos-sin-publicar', responseMode: 'lastNode', options: {} } } });
const ruta = switchCase({ version: 3.2, config: { name: 'Acción', parameters: { rules: { values: [${['pendientes', 'leer', 'texto', 'nota', 'macros'].map(regla).join(', ')}] }, options: {} } } });
const paginas = ${code('Páginas', "return Array.from({ length: 16 }, (_, i) => ({ json: { page: i + 1, etiqueta: $input.first().json.body.etiqueta || 'fiestas' } }));\n")};
const listar = ${http('Listar chats', 'GET', `={{ '${BASE}/conversations?status=all&assignee_type=all&labels[]=' + $json.etiqueta + '&page=' + $json.page }}`)};
const chats = ${code('Chats', "const v = new Map();\nfor (const it of $input.all()) for (const c of ((it.json.data || {}).payload || [])) if (!v.has(c.id)) v.set(c.id, { id: c.id, nombre: (c.meta && c.meta.sender && c.meta.sender.name) || '', estado: c.status, victoria: (c.custom_attributes || {}).victoria || '' });\nreturn [...v.values()].map(json => ({ json }));\n")};
const leerTodos = ${http('Leer chats', 'GET', `={{ '${BASE}/conversations/' + $json.id + '/messages' }}`, lote(5, 300))};
const resumen = ${code('Resumen', RESUMEN)};
const leerUno = ${http('Leer uno', 'GET', `={{ '${BASE}/conversations/' + $json.body.chat + '/messages' }}`)};
const mostrar = ${code('Mostrar', MOSTRAR)};
const textos = ${code('Textos', "const b = $input.first().json.body;\nreturn (b.textos || []).filter(Boolean).map(texto => ({ json: { chat: b.chat, texto } }));\n")};
const mandar = ${http('Mandar textos', 'POST', `={{ '${BASE}/conversations/' + $json.chat + '/messages' }}`, body("={{ JSON.stringify({ content: $json.texto, message_type: 'outgoing', private: false }) }}") + ', ' + lote(1, 1500))};
const nota = ${http('Nota privada', 'POST', `={{ '${BASE}/conversations/' + $json.body.chat + '/messages' }}`, body("={{ JSON.stringify({ content: $json.body.nota, message_type: 'outgoing', private: true }) }}") + ', options: {}')};
const leerConv = ${http('Leer conversación', 'GET', `={{ '${BASE}/conversations/' + $json.body.chat }}`)};
const armar = ${code('Armar', ARMAR)};
const victoria = node({ type: 'n8n-nodes-base.executeWorkflow', version: 1.3, config: { name: 'Victoria manda', parameters: { mode: 'once', source: 'database', workflowId: { __rl: true, mode: 'id', value: 'mBu2S8Xj72z6zLBt' }, options: { waitForSubWorkflow: true } } } });

export default workflow('victoria-manos', 'Victoria · manos del asistente')
  .add(pedido).to(ruta
    .onCase(0, paginas.to(listar.to(chats.to(leerTodos.to(resumen)))))
    .onCase(1, leerUno.to(mostrar))
    .onCase(2, textos.to(mandar))
    .onCase(3, nota)
    .onCase(4, leerConv.to(armar.to(victoria))));`);
