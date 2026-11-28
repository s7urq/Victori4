const test = require('node:test');
const assert = require('node:assert');
const { filtrar, decidir, esSaludo, pasos, entregada } = require('../logica');

const SANTIAGO = { id: 2, type: 'user' }, VICTORIA = { id: 6, type: 'user' };
const plantilla = (id, sender = SANTIAGO) => ({ id, message_type: 1, private: false, content: 'Hola! Por este Black Friday...', content_attributes: {}, sender });
const boton = (id, content, reply) => ({ id, message_type: 0, private: false, content, content_attributes: { in_reply_to: reply } });
const texto = (id, content) => ({ id, message_type: 0, private: false, content, content_attributes: {} });
const actividad = id => ({ id, message_type: 2, private: false, content: 'Santiago agregó black-friday', content_attributes: {} });

test('chat 902 real: tocó Ver catálogo y Ver combo de 15 camas → cat', () => {
  const p = [actividad(37269), plantilla(37270), boton(37785, 'Ver catálogo', 37270), boton(37786, 'Ver combo de 15 camas', 37270)];
  assert.deepStrictEqual(decidir(p, 37786), { macro: 'cat', macro_id: 3 });
  assert.ok(decidir(p, 37785).nada); // el primero no decide: llegó otro después
});

test('Quiero el combo → combo', () => {
  assert.deepStrictEqual(decidir([plantilla(10), boton(11, 'Quiero el combo', 10)], 11), { macro: 'combo', macro_id: 1 });
});

test('Ver combo de 15 camas → combo', () => {
  assert.deepStrictEqual(decidir([plantilla(10), boton(11, 'Ver combo de 15 camas', 10)], 11).macro, 'combo');
});

test('botón y después escribió algo → nada', () => {
  assert.ok(decidir([plantilla(10), boton(11, 'Ver catálogo', 10), texto(12, 'cuánto sale?')], 12).nada);
});

test('escribió "ver catálogo" a mano (no es botón) → nada', () => {
  assert.ok(decidir([plantilla(10), texto(11, 'Ver catálogo')], 11).nada);
});

test('Victoria ya contestó antes → nada (no repite)', () => {
  assert.ok(decidir([plantilla(10), boton(11, 'Ver catálogo', 10), plantilla(12, VICTORIA), boton(13, 'Ver catálogo', 10)], 13).nada);
});

test('Santiago ya contestó a mano después del botón → nada', () => {
  const p = [plantilla(10), boton(11, 'Ver catálogo', 10), plantilla(12)];
  assert.ok(decidir(p, 11).nada);
});

test('las notas privadas no cuentan', () => {
  const p = [plantilla(10), { ...texto(11, 'nota'), message_type: 1, private: true, sender: SANTIAGO }, boton(12, 'Quiero el combo', 10)];
  assert.strictEqual(decidir(p, 12).macro, 'combo');
});

test('filtrar: solo mensajes entrantes que parecen botón', () => {
  const b = (o) => ({ event: 'message_created', message_type: 'incoming', private: false, conversation: { id: 5 }, id: 9, ...o });
  assert.deepStrictEqual(filtrar(b({ content: 'Ver catálogo' })), { conversation_id: 5, message_id: 9 });
  assert.strictEqual(filtrar(b({ content: 'hola, precio?' })), null);
  assert.strictEqual(filtrar(b({ content: 'Ver catálogo', message_type: 'outgoing' })), null);
  assert.strictEqual(filtrar(b({ content: 'Ver catálogo', private: true })), null);
  assert.strictEqual(filtrar(b({ content: 'Hola! Quiero el combo Llegó para quedarse' })), null); // anuncio, no botón
});

test('chat 274 real: "Hola!" y el botón → combo', () => {
  assert.deepStrictEqual(decidir([plantilla(37415), texto(37429, 'Hola!'), boton(37430, 'Ver combo de 15 camas', 37415)], 37430), { macro: 'combo', macro_id: 1 });
});

test('botón y después "buenas" → igual va la macro', () => {
  assert.strictEqual(decidir([plantilla(10), boton(11, 'Ver catálogo', 10), texto(12, 'Buenas!! 😊')], 12).macro, 'cat');
});

test('solo saluda, sin botón → nada', () => {
  assert.ok(decidir([plantilla(10), texto(11, 'Hola')], 11).nada);
});

test('saludo más una pregunta → nada', () => {
  assert.ok(decidir([plantilla(10), texto(11, 'Hola'), boton(12, 'Ver catálogo', 10), texto(13, 'hola, cuánto sale?')], 13).nada);
});

test('esSaludo', () => {
  for (const t of ['Hola!', 'holaa', 'Buenas', 'Buen día', 'Hola buenas tardes', 'Hola, qué tal?', 'buenas noches 🙌']) assert.ok(esSaludo(t), t);
  for (const t of ['Hola, cuánto sale?', 'no tengo local', 'hola quiero el combo', '']) assert.ok(!esSaludo(t), t);
});

test('filtrar deja pasar el saludo (puede venir después del botón)', () => {
  assert.deepStrictEqual(filtrar({ event: 'message_created', message_type: 'incoming', private: false, conversation: { id: 5 }, id: 9, content: 'Hola!' }), { conversation_id: 5, message_id: 9 });
});

test('pasos: macro combo real → texto, foto, texto, texto (en orden)', () => {
  const macro = { payload: { id: 1, name: 'combo', actions: [
    { action_name: 'send_message', action_params: ['Buenas!'] },
    { action_name: 'send_attachment', action_params: [9070] },
    { action_name: 'send_message', action_params: ['Este es el combo!'] },
    { action_name: 'send_message', action_params: ['Querés ver fotos de cada modelo?'] },
    { action_name: 'add_label', action_params: ['x'] },
  ], files: [{ blob_id: 9070, file_url: 'https://chat/foto.jpg', filename: 'foto.jpg' }, { blob_id: 8874, file_url: 'https://chat/vieja.png', filename: 'vieja.png' }] } };
  assert.deepStrictEqual(pasos(macro, 5), [
    { tipo: 'texto', texto: 'Buenas!', conversacion: 5 },
    { tipo: 'foto', url: 'https://chat/foto.jpg', nombre: 'foto.jpg', conversacion: 5 },
    { tipo: 'texto', texto: 'Este es el combo!', conversacion: 5 },
    { tipo: 'texto', texto: 'Querés ver fotos de cada modelo?', conversacion: 5 },
  ]);
});

test('entregada: espera hasta delivered/read/failed o 20 s', () => {
  const p = e => [{ id: 7, status: e }];
  assert.strictEqual(entregada(p('sent'), 7, 100, 105), false);
  assert.strictEqual(entregada(p('delivered'), 7, 100, 105), true);
  assert.strictEqual(entregada(p('read'), 7, 100, 105), true);
  assert.strictEqual(entregada(p('failed'), 7, 100, 105), true);
  assert.strictEqual(entregada(p('sent'), 7, 100, 121), true);
  assert.strictEqual(entregada(null, 7, 100, 105), false);
});
