const test = require('node:test');
const assert = require('node:assert');
const { OFRECER_FOTOS, filtrar, decidir, esSaludo, esSi, botonDeTexto, pasos, entregada, guardarEstado } = require('../logica');

const SANTIAGO = { id: 2, type: 'user' }, VICTORIA = { id: 6, type: 'user' };
const nuestro = (id, sender = SANTIAGO, content = 'Hola! Armamos 2 combos de Navidad...') => ({ id, message_type: 1, private: false, content, content_attributes: {}, sender });
const victoria = (id, content = 'Querés ver más fotos de lo que traen?') => nuestro(id, VICTORIA, content);
const boton = (id, content, reply = 10) => ({ id, message_type: 0, private: false, content, content_attributes: { in_reply_to: reply } });
const texto = (id, content) => ({ id, message_type: 0, private: false, content, content_attributes: {} });
const audio = id => ({ id, message_type: 0, private: false, content: null, content_attributes: {}, attachments: [{ file_type: 'audio' }] });
const est = s => ({ victoria: s });

const ROPA = 'Ver ropa y accesorios', CAMAS = 'Ver camas + ropa', CAT = 'Ver catálogo';
const PLACAS_ROPA = ['placa-ropa', 'placa-camas', 'pregunta-fotos'];
const PLACAS_CAMAS = ['placa-camas', 'placa-ropa', 'pregunta-fotos'];

test('botones de la plantilla', () => {
  assert.strictEqual(botonDeTexto(ROPA), 'ropa');
  assert.strictEqual(botonDeTexto(CAMAS), 'camas');
  assert.strictEqual(botonDeTexto(CAT), 'cat');
  assert.strictEqual(botonDeTexto('Hola! Quiero saber de las camas que tienen para perros grandes'), null);
});

// ── Entrada 1: combos ──
test('toca ropa → placa ropa, placa camas, pregunta', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, ROPA)], 11, {}), { piezas: PLACAS_ROPA, estado: 'placas' });
});

test('toca camas → placa camas primero', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, CAMAS)], 11, {}).piezas, PLACAS_CAMAS);
});

test('toca los dos combos juntos → placas una sola vez, en el orden en que tocó', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, CAMAS), boton(12, ROPA)], 12, {}).piezas, PLACAS_CAMAS);
});

test('tocó un combo, ya recibió las placas, toca el otro → nada (ya lo tiene)', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20, 'placa'), victoria(21), boton(22, CAMAS)];
  assert.ok(decidir(p, 22, est('placas')).nada);
});

test('si toca dos botones seguidos, el primero no decide: decide el último', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), boton(12, CAMAS)], 11, {}).nada);
});

// ── Entrada 2: catálogo ──
test('toca catálogo → catálogo (con aviso) + placas + pregunta', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, CAT)], 11, {}), { piezas: ['catalogo', ...PLACAS_ROPA], estado: 'catalogo,placas' });
});

test('catálogo + camas juntos → catálogo, y las placas empiezan por camas', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, CAT), boton(12, CAMAS)], 12, {}).piezas, ['catalogo', ...PLACAS_CAMAS]);
});

test('combo primero y catálogo después → solo el catálogo', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), boton(21, CAT)];
  assert.deepStrictEqual(decidir(p, 21, est('placas')), { piezas: ['catalogo'], estado: 'placas,catalogo' });
});

test('catálogo primero y combo después → nada (ya tiene las placas)', () => {
  const p = [nuestro(10), boton(11, CAT), victoria(20), boton(21, ROPA)];
  assert.ok(decidir(p, 21, est('catalogo,placas')).nada);
});

// ── Las fotos (solo si OFRECER_FOTOS) ──
test('con la pregunta de encargar: "sí" → nada, sigue Santiago', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20, 'Te gustaría encargar un combo?'), texto(21, 'Sí!')];
  if (!OFRECER_FOTOS) assert.ok(decidir(p, 21, est('placas')).nada);
});

const conFotos = OFRECER_FOTOS ? test : test.skip;
conFotos('dice "sí" después de la pregunta → fotos', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'Sí!')];
  assert.deepStrictEqual(decidir(p, 21, est('placas')), { piezas: ['fotos'], estado: 'placas,fotos' });
});

test('"sí" cuando no le preguntamos → nada', () => {
  assert.ok(decidir([nuestro(10), texto(11, 'si')], 11, {}).nada);
});

conFotos('"sí" otra vez después de las fotos → nada (no repite)', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'si'), victoria(30, 'Cuál te copó más?'), texto(31, 'si')];
  assert.ok(decidir(p, 31, est('placas,fotos')).nada);
});

test('contesta "cuál te copó más?" → nada (sigue Santiago)', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'si'), victoria(30, 'Cuál te copó más?'), texto(31, 'el de camas')];
  assert.ok(decidir(p, 31, est('placas,fotos')).nada);
});

test('después de las fotos toca catálogo → catálogo', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'si'), victoria(30, 'Cuál te copó más?'), boton(31, CAT)];
  assert.deepStrictEqual(decidir(p, 31, est('placas,fotos')).piezas, ['catalogo']);
});

// ── Fuera del camino: silencio ──
test('pregunta algo en vez de decir sí → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'cuánto sale el envío?')], 21, est('placas')).nada);
});

test('pregunta algo y después dice sí → nada (ya se salió)', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'hacen factura?'), texto(22, 'si')];
  assert.ok(decidir(p, 22, est('placas')).nada);
});

test('dice "no" → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'no, gracias')], 21, est('placas')).nada);
});

test('manda un audio → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), victoria(20), audio(21), texto(22, 'si')], 22, est('placas')).nada);
});

test('Santiago escribió después de Victoria → Victoria ya no se mete', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), nuestro(21, SANTIAGO, 'Hola! cualquier duda me decís'), texto(22, 'si')];
  assert.ok(decidir(p, 22, est('placas')).nada);
  const p2 = [...p.slice(0, 4), boton(22, CAT)];
  assert.ok(decidir(p2, 22, est('placas')).nada);
});

test('botón y después escribió algo → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), texto(12, 'cuánto sale?')], 12, {}).nada);
});

test('escribió "ver catálogo" a mano (no es botón) → nada', () => {
  assert.ok(decidir([nuestro(10), texto(11, 'Ver catálogo')], 11, {}).nada);
});

test('las notas privadas no cuentan', () => {
  const p = [nuestro(10), { ...texto(11, 'nota'), message_type: 1, private: true, sender: SANTIAGO }, boton(12, ROPA)];
  assert.deepStrictEqual(decidir(p, 12, {}).piezas, PLACAS_ROPA);
});

// ── Saludos ──
test('"Hola!" y el botón → igual va', () => {
  assert.deepStrictEqual(decidir([nuestro(10), texto(11, 'Hola!'), boton(12, CAMAS)], 12, {}).piezas, PLACAS_CAMAS);
});

test('botón y después "buenas" → igual va', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, ROPA), texto(12, 'Buenas!! 😊')], 12, {}).piezas, PLACAS_ROPA);
});

test('solo saluda, sin botón → nada', () => {
  assert.ok(decidir([nuestro(10), texto(11, 'Hola')], 11, {}).nada);
});

test('esSaludo', () => {
  for (const t of ['Hola!', 'holaa', 'Buenas', 'Buen día', 'Hola buenas tardes', 'Hola, qué tal?', 'buenas noches 🙌']) assert.ok(esSaludo(t), t);
  for (const t of ['Hola, cuánto sale?', 'no tengo local', 'hola quiero el combo', '']) assert.ok(!esSaludo(t), t);
});

test('esSi', () => {
  for (const t of ['si', 'Sí!', 'siii', 'Dale', 'dale!!', 'Si porfa', 'sí, dale', 'Quiero', 'ok', 'Obvio', 'mostrame', 'Si quiero ver', 'De una', 'si por favor 🙏', 'Sí gracias']) assert.ok(esSi(t), t);
  for (const t of ['no', 'no gracias', 'cuánto sale?', 'si, cuánto sale el envío?', 'quiero el de camas', 'gracias', 'hola', '']) assert.ok(!esSi(t), t);
});

// ── Filtrar ──
test('filtrar: solo botones, saludos y síes', () => {
  const b = o => ({ event: 'message_created', message_type: 'incoming', private: false, conversation: { id: 5 }, id: 9, ...o });
  assert.deepStrictEqual(filtrar(b({ content: CAT })), { conversation_id: 5, message_id: 9 });
  assert.ok(filtrar(b({ content: CAMAS })));
  assert.ok(filtrar(b({ content: 'Hola!' })));
  assert.ok(filtrar(b({ content: 'Dale' })));
  assert.strictEqual(filtrar(b({ content: 'hola, precio?' })), null);
  assert.strictEqual(filtrar(b({ content: CAT, message_type: 'outgoing' })), null);
  assert.strictEqual(filtrar(b({ content: CAT, private: true })), null);
});

// ── Estado y pasos ──
test('guardarEstado no pisa otros atributos', () => {
  assert.deepStrictEqual(guardarEstado({ origen: 'ads', victoria: 'placas' }, 'placas,fotos'), { origen: 'ads', victoria: 'placas,fotos' });
});

const MACROS = { payload: [
  { id: 11, name: 'catalogo', actions: [
    { action_name: 'send_message', action_params: ['📖 Acá está el catálogo:\\\n\\\n*kobumascotas.com.ar/catalogo?c=ch{{conversation.display_id}}*'] },
    { action_name: 'send_message', action_params: ['Los 2 combos de Navidad *no están en el catálogo!*'] },
  ], files: [] },
  { id: 12, name: 'placa-ropa', actions: [{ action_name: 'send_attachment', action_params: [1] }, { action_name: 'add_label', action_params: ['x'] }], files: [{ blob_id: 1, file_url: 'https://chat/ropa.jpg', filename: 'ropa.jpg' }] },
  { id: 13, name: 'Placa-Camas', actions: [{ action_name: 'send_attachment', action_params: [2] }], files: [{ blob_id: 2, file_url: 'https://chat/camas.jpg', filename: 'camas.jpg' }] },
  { id: 14, name: 'pregunta-fotos', actions: [{ action_name: 'send_message', action_params: ['Querés ver más fotos de lo que traen?'] }], files: [] },
] };

test('pasos: arma las piezas en orden, completa el número de chat y limpia las "\\"', () => {
  assert.deepStrictEqual(pasos(MACROS, ['catalogo', 'placa-camas', 'placa-ropa', 'pregunta-fotos'], 274), [
    { tipo: 'texto', texto: '📖 Acá está el catálogo:\n\n*kobumascotas.com.ar/catalogo?c=ch274*', conversacion: 274 },
    { tipo: 'texto', texto: 'Los 2 combos de Navidad *no están en el catálogo!*', conversacion: 274 },
    { tipo: 'foto', url: 'https://chat/camas.jpg', nombre: 'camas.jpg', conversacion: 274 },
    { tipo: 'foto', url: 'https://chat/ropa.jpg', nombre: 'ropa.jpg', conversacion: 274 },
    { tipo: 'texto', texto: 'Querés ver más fotos de lo que traen?', conversacion: 274 },
  ]);
});

test('pasos: si falta una macro, falla (no manda medio camino)', () => {
  assert.throws(() => pasos(MACROS, ['placa-ropa', 'fotos'], 1), /fotos/);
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
