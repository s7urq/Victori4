// Victoria v1: responde con una macro de Chatwoot cuando el cliente toca un botón de una plantilla.
// Sin IA. Si no es exactamente eso, no hace nada.

const VICTORIA_ID = 6; // agente Victoria en Chatwoot
const MACROS = { cat: 3, combo: 1 }; // ids de las macros "cat" y "combo" en Chatwoot

const normal = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// ¿Qué botón es este texto? "Ver catálogo" → cat; "Quiero el combo", "Ver combo de 15 camas" → combo.
function botonDeTexto(texto) {
  const t = normal(texto);
  if (!t || t.length > 40) return null;
  if (t.includes('catalogo')) return 'cat';
  if (t.includes('combo')) return 'combo';
  return null;
}

// Un saludo suelto ("hola", "buenas", "buen día"...) no cambia nada: no frena la macro.
function esSaludo(texto) {
  const t = normal(texto).replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(hola+|holis|buenas+|buen dia|buenos dias|buenas tardes|buenas noches)( (hola+|buenas+|buen dia|buenos dias|buenas tardes|buenas noches|que tal|como estas))*$/.test(t);
}

// Un botón de plantilla llega como mensaje del cliente que responde a uno nuestro (in_reply_to).
function boton(m) {
  if (m.message_type !== 0 || m.private) return null;
  if (!(m.content_attributes || {}).in_reply_to) return null;
  return botonDeTexto(m.content);
}

// Filtrar (al llegar el aviso de Chatwoot): solo los mensajes que parecen botón (o un saludo) esperan los 30 segundos.
function filtrar(body) {
  const b = body || {};
  if (b.event !== 'message_created' || b.message_type !== 'incoming' || b.private || !b.conversation) return null;
  if (!botonDeTexto(b.content) && !esSaludo(b.content)) return null;
  return { conversation_id: b.conversation.id, message_id: b.id };
}

// Decidir (30 segundos después): mira el chat y elige la macro, o nada.
function decidir(payload, messageId) {
  const msgs = (payload || []).filter(m => !m.private && (m.message_type === 0 || m.message_type === 1)).sort((a, b) => a.id - b.id);
  const entrantes = msgs.filter(m => m.message_type === 0);
  const ultimo = entrantes[entrantes.length - 1];
  if (!ultimo || ultimo.id !== messageId) return { nada: 'llegó otro mensaje después: decide ese' };
  let i = msgs.length - 1;
  while (i >= 0 && msgs[i].message_type === 0) i--;
  const nuestro = msgs[i];
  const tanda = msgs.slice(i + 1);
  if (!tanda.length) return { nada: 'ya le contestaron' };
  if (!nuestro) return { nada: 'no hay un mensaje nuestro antes' };
  if (nuestro.sender && nuestro.sender.id === VICTORIA_ID) return { nada: 'Victoria ya contestó antes' };
  const sinSaludos = tanda.filter(m => !(m.message_type === 0 && !(m.attachments || []).length && esSaludo(m.content)));
  if (!sinSaludos.length) return { nada: 'solo saludó' };
  const botones = sinSaludos.map(boton);
  if (botones.some(x => !x)) return { nada: 'el cliente escribió algo que no es un botón' };
  const macro = botones.includes('cat') ? 'cat' : 'combo';
  return { macro, macro_id: MACROS[macro] };
}

if (typeof module !== 'undefined') module.exports = { esSaludo, botonDeTexto, boton, filtrar, decidir, MACROS, VICTORIA_ID };
