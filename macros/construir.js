// Arma el código del workflow "Victoria v1 · macros" (SDK de n8n) con la lógica de logica.js adentro.
// Uso: node construir.js > workflow.sdk.js
const fs = require('fs');
const path = require('path');

const logica = fs.readFileSync(path.join(__dirname, 'logica.js'), 'utf8');
const BASE = 'https://chat.kobumascotas.com.ar/api/v1/accounts/2';
const CRED = { id: 'kx3HBcHeBIwKp5Vt', name: 'Header Auth account' }; // token de la agente Victoria
const RUTA = 'victoria-v1-macros';
const ESPERA = 30; // segundos desde el último mensaje

const filtrarJs = `${logica}\nconst r = filtrar($input.first().json.body);\nreturn r ? [{ json: r }] : [];\n`;
const decidirJs = `${logica}\nconst ev = $('Filtrar').first().json;\nconst r = decidir($input.first().json.payload, ev.message_id);\nreturn r.macro ? [{ json: { ...ev, ...r } }] : [];\n`;

const http = (name, method, url, body) => `node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: ${JSON.stringify(name)}, parameters: { method: '${method}', url: ${JSON.stringify(url)}, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth'${body ? `, sendBody: true, specifyBody: 'json', jsonBody: ${JSON.stringify(body)}` : ''}, options: {} }, credentials: { httpHeaderAuth: ${JSON.stringify(CRED)} } } })`;

const codigo = `import { workflow, node, trigger } from '@n8n/workflow-sdk';

const chatwoot = trigger({ type: 'n8n-nodes-base.webhook', version: 2.1, config: { name: 'Chatwoot', parameters: { httpMethod: 'POST', path: '${RUTA}', responseMode: 'onReceived', options: {} } } });
const filtrarN = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Filtrar', parameters: { mode: 'runOnceForAllItems', jsCode: ${JSON.stringify(filtrarJs)} } } });
const esperar = node({ type: 'n8n-nodes-base.wait', version: 1.1, config: { name: 'Esperar ráfaga', parameters: { resume: 'timeInterval', amount: ${ESPERA}, unit: 'seconds' } } });
const leer = ${http('Leer chat', 'GET', `=${BASE}/conversations/{{ $json.conversation_id }}/messages`)};
const decidirN = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Decidir', parameters: { mode: 'runOnceForAllItems', jsCode: ${JSON.stringify(decidirJs)} } } });
const mandar = ${http('Mandar macro', 'POST', `=${BASE}/macros/{{ $json.macro_id }}/execute`, '={{ JSON.stringify({ conversation_ids: [$json.conversation_id] }) }}')};
const leido = ${http('Marcar leído', 'POST', `=${BASE}/conversations/{{ $('Decidir').first().json.conversation_id }}/update_last_seen`)};

export default workflow('victoria-v1-macros', 'Victoria v1 · macros')
  .add(chatwoot).to(filtrarN).to(esperar).to(leer).to(decidirN).to(mandar).to(leido);
`;
process.stdout.write(codigo);
