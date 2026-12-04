const test = require('node:test');
const assert = require('node:assert');
const { filtrar, decidir, esSaludo, esSi, botonDeTexto, pasos, entregada, guardarEstado } = require('../logica');

const SANTIAGO = { id: 2, type: 'user' }, VICTORIA = { id: 6, type: 'user' };
const nuestro = (id, sender = SANTIAGO, content = 'Hola! Armamos 2 combos de Navidad...') => ({ id, message_type: 1, private: false, content, content_attributes: {}, sender });
const victoria = (id, content = 'Querés ver más fotos de lo que traen?') => nuestro(id, VICTORIA, content);
const boton = (id, content, reply = 10) => ({ id, message_type: 0, private: false, content, content_attributes: { in_reply_to: reply } });
const texto = (id, content) => ({ id, message_type: 0, private: false, content, content_attributes: {} });
const audio = id => ({ id, message_type: 0, private: false, content: null, content_attributes: {}, attachments: [{ file_type: 'audio' }] });
const est = s => ({ victoria: s });

const ROPA = 'Ver ropa y accesorios', CAMAS = 'Ver camas + ropa', CAT = 'Ver catálogo';

test('botones de la plantilla', () => {
  assert.strictEqual(botonDeTexto(ROPA), 'ropa');
  assert.strictEqual(botonDeTexto(CAMAS), 'camas');
  assert.strictEqual(botonDeTexto(CAT), 'cat');
  assert.strictEqual(botonDeTexto('Hola! Quiero saber de las camas que tienen para perros grandes'), null);
});

// ── Entrada 1: combos (solo lo que tocó) ──
const INTRO = 'intro', PREG = 'pregunta-fotos';
test('toca ropa → intro, placa ropa, pregunta', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, ROPA)], 11, {}), { piezas: [INTRO, 'placa-ropa', PREG], estado: '10:ropa' });
});

test('toca camas → intro, placa camas, pregunta', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, CAMAS)], 11, {}).piezas, [INTRO, 'placa-camas', PREG]);
});

test('toca los dos en los 30 s → las 2 placas, en el orden en que tocó, una sola intro y una pregunta', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, CAMAS), boton(12, ROPA)], 12, {}), { piezas: [INTRO, 'placa-camas', 'placa-ropa', PREG], estado: '10:camas,ropa' });
});

test('toca el mismo botón dos veces → una sola placa', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, ROPA), boton(12, ROPA)], 12, {}).piezas, [INTRO, 'placa-ropa', PREG]);
});

test('tocó ropa, recibió todo, toca camas después → solo la placa de camas y la pregunta', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20, 'Te gustaría encargar un combo?'), boton(22, CAMAS)];
  assert.deepStrictEqual(decidir(p, 22, est('10:ropa')), { piezas: ['placa-camas', PREG], estado: '10:ropa,camas' });
});

test('toca otra vez el mismo combo después → nada (no repite)', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), boton(22, ROPA)];
  assert.ok(decidir(p, 22, est('10:ropa')).nada);
});

test('si toca dos botones seguidos, el primero no decide: decide el último', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), boton(12, CAMAS)], 11, {}).nada);
});

test('plantilla nueva (otro mensaje nuestro) → arranca de cero aunque haya estado viejo', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), nuestro(30), boton(31, ROPA, 30)];
  assert.deepStrictEqual(decidir(p, 31, est('10:ropa')), { piezas: [INTRO, 'placa-ropa', PREG], estado: '30:ropa' });
});

test('estado con el formato viejo ("placas") → arranca de cero con la plantilla nueva', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, ROPA)], 11, est('placas')).piezas, [INTRO, 'placa-ropa', PREG]);
});

// ── Entrada 2: catálogo ──
test('toca catálogo → catálogo (con aviso) + las 2 placas + pregunta, sin intro', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, CAT)], 11, {}), { piezas: ['catalogo', 'placa-ropa', 'placa-camas', PREG], estado: '10:catalogo,ropa,camas' });
});

test('catálogo + camas juntos → catálogo, y las placas empiezan por camas', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, CAT), boton(12, CAMAS)], 12, {}).piezas, ['catalogo', 'placa-camas', 'placa-ropa', PREG]);
});

test('ropa primero y catálogo después → catálogo + la placa que falta + pregunta', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), boton(21, CAT)];
  assert.deepStrictEqual(decidir(p, 21, est('10:ropa')), { piezas: ['catalogo', 'placa-camas', PREG], estado: '10:ropa,catalogo,camas' });
});

test('catálogo primero y combo después → nada (ya tiene las placas)', () => {
  const p = [nuestro(10), boton(11, CAT), victoria(20), boton(21, ROPA)];
  assert.ok(decidir(p, 21, est('10:catalogo,ropa,camas')).nada);
});

// ── Después de la pregunta: sigue Santiago ──
test('contesta "sí" a la pregunta de encargar → nada, sigue Santiago', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20, 'Te gustaría encargar un combo?'), texto(21, 'Sí!')];
  assert.ok(decidir(p, 21, est('10:ropa')).nada);
});

// ── Fuera del camino: silencio ──
test('pregunta algo → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'cuánto sale el envío?')], 21, est('10:ropa')).nada);
});

test('pregunta algo y después toca otro botón → nada (ya se salió)', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'hacen factura?'), boton(22, CAMAS)];
  assert.ok(decidir(p, 22, est('10:ropa')).nada);
});

test('manda un audio → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), victoria(20), audio(21), boton(22, CAMAS)], 22, est('10:ropa')).nada);
});

test('Santiago escribió después de Victoria → Victoria ya no se mete', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), nuestro(21, SANTIAGO, 'Hola! cualquier duda me decís'), boton(22, CAMAS)];
  assert.ok(decidir(p, 22, est('10:ropa')).nada);
});

test('botón y después escribió algo → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), texto(12, 'cuánto sale?')], 12, {}).nada);
});

test('escribió "ver catálogo" a mano (no es botón) → nada', () => {
  assert.ok(decidir([nuestro(10), texto(11, 'Ver catálogo')], 11, {}).nada);
});

test('las notas privadas no cuentan', () => {
  const p = [nuestro(10), { ...texto(11, 'nota'), message_type: 1, private: true, sender: SANTIAGO }, boton(12, ROPA)];
  assert.deepStrictEqual(decidir(p, 12, {}).piezas, [INTRO, 'placa-ropa', PREG]);
});

// ── Saludos ──
test('"Hola!" y el botón → igual va', () => {
  assert.deepStrictEqual(decidir([nuestro(10), texto(11, 'Hola!'), boton(12, CAMAS)], 12, {}).piezas, [INTRO, 'placa-camas', PREG]);
});

test('botón y después "buenas" → igual va', () => {
  assert.deepStrictEqual(decidir([nuestro(10), boton(11, ROPA), texto(12, 'Buenas!! 😊')], 12, {}).piezas, [INTRO, 'placa-ropa', PREG]);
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

// ── Pide un combo escribiendo ──
const { pideCombo } = require('../logica');
test('pideCombo: frases cortas que piden un combo', () => {
  assert.deepStrictEqual(pideCombo('ropita'), ['ropa']);
  assert.deepStrictEqual(pideCombo('Y el de camas?'), ['camas']);
  assert.deepStrictEqual(pideCombo('pasame el otro porfa'), ['otro']);
  assert.deepStrictEqual(pideCombo('los 2'), ['ambos']);
  assert.deepStrictEqual(pideCombo('me interesa el combo de camitas'), ['camas']);
  assert.strictEqual(pideCombo('cuánto sale el envío de la cama?'), null);
  assert.strictEqual(pideCombo('no, la ropa no'), null);
  assert.strictEqual(pideCombo('gracias'), null);
});

test('recibió ropa y escribe "y el de camas?" → placa de camas y pregunta', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'y el de camas?')];
  assert.deepStrictEqual(decidir(p, 21, est('10:ropa')), { piezas: ['placa-camas', PREG], estado: '10:ropa,camas' });
});

test('recibió camas y pide "el otro" → placa de ropa', () => {
  const p = [nuestro(10), boton(11, CAMAS), victoria(20), texto(21, 'pasame el otro')];
  assert.deepStrictEqual(decidir(p, 21, est('10:camas')).piezas, ['placa-ropa', PREG]);
});

test('pide el mismo combo que ya recibió → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'ropa')], 21, est('10:ropa')).nada);
});

test('responde "ropita" a la plantilla sin tocar botón → intro, placa ropa, pregunta', () => {
  assert.deepStrictEqual(decidir([nuestro(10), texto(11, 'ropita')], 11, {}), { piezas: ['intro', 'placa-ropa', PREG], estado: '10:ropa' });
});

test('"el otro" sin haber recibido nada → nada', () => {
  assert.ok(decidir([nuestro(10), texto(11, 'el otro')], 11, {}).nada);
});

test('pide combo escribiendo pero Santiago escribió último → nada', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), nuestro(21, SANTIAGO, 'Cualquier cosa avisame'), texto(22, 'y camas?')];
  assert.ok(decidir(p, 22, est('10:ropa')).nada);
});

test('texto que pide combo a un mensaje nuestro que no es la plantilla → nada', () => {
  assert.ok(decidir([nuestro(10, SANTIAGO, 'Hola! cómo va?'), texto(11, 'ropa')], 11, {}).nada);
});

test('filtrar deja pasar pedidos de combo escritos', () => {
  const b = o => ({ event: 'message_created', message_type: 'incoming', private: false, conversation: { id: 5 }, id: 9, ...o });
  assert.ok(filtrar(b({ content: 'ropita' })));
  assert.ok(filtrar(b({ content: 'y el otro?' })));
});

// ── Respuesta automática del local ──
const { esAutomatica } = require('../logica');
test('contestador automático a la plantilla → intro distinta, las 2 placas y cierre sin pregunta', () => {
  const p = [nuestro(10), texto(11, '👋 ¡Hola! Gracias por comunicarte con Aura 💜 En breve te respondemos')];
  assert.deepStrictEqual(decidir(p, 11, {}), { piezas: ['auto-intro', 'placa-ropa', 'placa-camas', 'auto-cierre'], estado: '10:auto,ropa,camas' });
});
test('contestador y después "Holisss" → igual va', () => {
  const p = [nuestro(10), texto(11, 'Gracias por comunicarte con perruqueria kat. Horarios de martes a sábado'), texto(12, 'Holisss')];
  assert.ok(decidir(p, 12, {}).piezas);
});
test('contestador y después una pregunta → nada', () => {
  assert.ok(decidir([nuestro(10), texto(11, 'En breve te respondemos'), texto(12, 'cuánto sale el envío?')], 12, {}).nada);
});
test('contestador y botón → va el camino del botón', () => {
  const p = [nuestro(10), texto(11, 'Gracias por comunicarte con nosotros!'), boton(12, ROPA)];
  assert.deepStrictEqual(decidir(p, 12, {}).piezas, ['intro', 'placa-ropa', PREG]);
});
test('contestador después de que Victoria ya mandó → nada', () => {
  assert.ok(decidir([nuestro(10), boton(11, ROPA), victoria(20), texto(21, 'Gracias por comunicarte!')], 21, est('10:ropa')).nada);
});
test('esAutomatica', () => {
  assert.ok(esAutomatica('En este momento el local se encuentra cerrado Nuestro horario habitual de atención es...'));
  assert.ok(esAutomatica('Hola! Te comunicaste con "Vet. 7 Vidas"! Te Responderé lo antes posible'));
  assert.ok(!esAutomatica('Hola, me interesa el combo'));
});
test('botón + "Mostrame este también porfa" → va', () => {
  const p = [nuestro(10), boton(11, ROPA), victoria(20), boton(21, CAMAS), texto(22, 'Mostrame este también porfa')];
  assert.deepStrictEqual(decidir(p, 22, est('10:ropa')).piezas, ['placa-camas', PREG]);
});
