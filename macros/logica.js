// Victoria · combos de Navidad. Sin IA.
// Recorre un solo camino feliz: botón → "Dalee, te paso el detalle!" → placa del combo que tocó →
// "Te gustaría encargar un combo?" → sigue Santiago.
// Si el chat se sale de ese camino, no contesta nada y lo ve Santiago.

const VICTORIA_ID = 6; // agente Victoria en Chatwoot
const ATRIBUTO = 'victoria'; // atributo de la conversación donde Victoria anota qué ya mandó
// La pregunta después de las placas ahora es "Te gustaría encargar un combo?": si dice que sí, sigue
// Santiago. Con true, un "sí" a esa pregunta manda la macro "fotos" (como era antes).
const OFRECER_FOTOS = false;

// Piezas = macros de Chatwoot, por nombre. Para cambiar lo que dicen, se editan en Chatwoot.
const PIEZAS = {
  intro: 'intro', // "Dalee, te paso el detalle!"
  catalogo: 'catalogo', // link del catálogo + aviso de que los combos no están ahí
  ropa: 'placa-ropa', // placa "De fiestas con Kobu"
  camas: 'placa-camas', // placa "Navidad con Kobu"
  pregunta: 'pregunta-fotos', // "Te gustaría encargar un combo? Lo despachamos el lunes!"
  fotos: 'fotos', // tanda de ropa + tanda de camas + "Cuál te copó más?"
};

const normal = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const palabras = s => normal(s).replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();

// ¿Qué botón es este texto? "Ver catálogo" → cat; "Ver camas + ropa" → camas; "Ver ropa y accesorios" → ropa.
function botonDeTexto(texto) {
  const t = normal(texto);
  if (!t || t.length > 40) return null;
  if (t.includes('catalogo')) return 'cat';
  if (t.includes('cama')) return 'camas';
  if (t.includes('ropa')) return 'ropa';
  return null;
}

// Un saludo suelto ("hola", "buenas", "buen día"...) no cambia nada.
function esSaludo(texto) {
  return /^(hola+|holis|buenas+|buen dia|buenos dias|buenas tardes|buenas noches)( (hola+|buenas+|buen dia|buenos dias|buenas tardes|buenas noches|que tal|como estas))*$/.test(palabras(texto));
}

// ¿Dijo que sí? Solo frases cortas hechas de estas palabras, y al menos una tiene que ser un sí.
const SI = /^(s+i+|dale+|quiero|ok|oka|okey|obvio|claro|fotos|mostrame|mandame|pasame|porfa|bueno|genial|perfecto|interesa|deuna)$/;
const RELLENO = /^(si|me|ver|las|la|unas|mas|por|favor|de|una|gracias|graciass|please|plis|y|a|ver)$/;
function esSi(texto) {
  const t = palabras(texto).replace(/\bde una\b/g, 'deuna');
  if (!t || t.length > 40) return false;
  const ps = t.split(' ');
  return ps.some(p => SI.test(p)) && ps.every(p => SI.test(p) || RELLENO.test(p));
}

// Un botón de plantilla llega como mensaje del cliente que responde a uno nuestro (in_reply_to).
function boton(m) {
  if (m.message_type !== 0 || m.private) return null;
  if (!(m.content_attributes || {}).in_reply_to) return null;
  return botonDeTexto(m.content);
}

const soloTexto = m => m.message_type === 0 && !(m.attachments || []).length;

// Filtrar (al llegar el aviso de Chatwoot): solo esperan los 30 s los mensajes que pueden ser parte del camino.
function filtrar(body) {
  const b = body || {};
  if (b.event !== 'message_created' || b.message_type !== 'incoming' || b.private || !b.conversation) return null;
  if (!botonDeTexto(b.content) && !esSaludo(b.content) && !esSi(b.content)) return null;
  return { conversation_id: b.conversation.id, message_id: b.id };
}

// Estado guardado: "<id de la plantilla>:<lo que ya mandó>", ej. "38528:ropa,catalogo".
// Si el cliente toca un botón de otra plantilla (una nueva), Victoria arranca de cero.
function leerEstado(attrs) {
  const v = String((attrs || {})[ATRIBUTO] || '');
  const i = v.indexOf(':');
  return i < 0 ? { ancla: '', items: [] } : { ancla: v.slice(0, i), items: v.slice(i + 1).split(',').filter(Boolean) };
}

// Decidir (30 s después): mira el chat y lo que Victoria ya mandó, y devuelve qué piezas mandar, o nada.
// Manda solo los combos que tocó (los dos si tocó los dos). "Ver catálogo" manda el catálogo y los 2 combos.
function decidir(payload, messageId, attrs) {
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

  const guardado = leerEstado(attrs);
  const tocados = tanda.filter(boton);
  const ancla = tocados.length ? String(tocados[tocados.length - 1].content_attributes.in_reply_to) : guardado.ancla;
  const yaMando = new Set(ancla === guardado.ancla ? guardado.items : []);
  const deVictoria = !!(nuestro.sender && nuestro.sender.id === VICTORIA_ID);
  if (yaMando.size && !deVictoria) return { nada: 'alguien del equipo escribió en el chat: Victoria ya no se mete' };
  if (!yaMando.size && deVictoria) return { nada: 'Victoria escribió pero no hay estado: no se arriesga' };
  const esperaSi = OFRECER_FOTOS && deVictoria && (yaMando.has('ropa') || yaMando.has('camas')) && !yaMando.has('fotos');

  const botones = [];
  let si = false;
  for (const m of tanda) {
    const b = boton(m);
    if (b) botones.push(b);
    else if (soloTexto(m) && esSaludo(m.content)) continue;
    else if (esperaSi && soloTexto(m) && esSi(m.content)) si = true;
    else return { nada: 'el cliente escribió algo fuera del camino' };
  }
  if (!botones.length && !si) return { nada: 'solo saludó' };

  const piezas = [];
  const nuevo = new Set(yaMando);
  const cat = botones.includes('cat');
  const combos = [...new Set(botones.filter(b => b !== 'cat'))];
  if (cat) for (const c of ['ropa', 'camas']) if (!combos.includes(c)) combos.push(c);
  if (cat && !nuevo.has('catalogo')) { piezas.push(PIEZAS.catalogo); nuevo.add('catalogo'); }
  const faltan = combos.filter(c => !nuevo.has(c));
  if (faltan.length) {
    if (!cat && !nuevo.has('ropa') && !nuevo.has('camas')) piezas.push(PIEZAS.intro);
    for (const c of faltan) { piezas.push(PIEZAS[c]); nuevo.add(c); }
    piezas.push(PIEZAS.pregunta);
  }
  if (si && !nuevo.has('fotos')) { piezas.push(PIEZAS.fotos); nuevo.add('fotos'); }
  if (!piezas.length) return { nada: 'ya tiene todo lo que pidió' };
  return { piezas, estado: `${ancla}:${[...nuevo].join(',')}` };
}

// Atributos de la conversación con el estado nuevo, sin pisar los que ya tenga.
function guardarEstado(attrs, estado) {
  return { ...(attrs || {}), [ATRIBUTO]: estado };
}

// Pasos, uno por uno: cada texto y cada foto de cada pieza, en orden. Solo "mandar mensaje" y
// "mandar adjunto"; el resto de las acciones de la macro no se hacen.
// Completa {{conversation.display_id}} (Chatwoot lo hace solo cuando la macro se corre a mano) y
// limpia las "\" de salto de línea que deja el editor de Chatwoot.
function pasos(macros, piezas, conversacion) {
  const lista = (macros && macros.payload) || macros || [];
  const porNombre = Object.fromEntries(lista.map(m => [normal(m.name), m]));
  const out = [];
  for (const nombre of piezas) {
    const m = porNombre[normal(nombre)];
    if (!m) throw new Error(`Falta la macro "${nombre}" en Chatwoot`);
    const archivos = Object.fromEntries((m.files || []).map(f => [String(f.blob_id), f]));
    for (const a of m.actions || []) {
      const p = (a.action_params || [])[0];
      if (a.action_name === 'send_message' && p) {
        const texto = String(p).replace(/\\\n/g, '\n').replace(/\{\{\s*conversation\.display_id\s*\}\}/g, String(conversacion));
        out.push({ tipo: 'texto', texto, conversacion });
      }
      if (a.action_name === 'send_attachment' && archivos[String(p)]) out.push({ tipo: 'foto', url: archivos[String(p)].file_url, nombre: archivos[String(p)].filename, conversacion });
    }
  }
  return out;
}

const ENTREGA_MAX = 20; // segundos: si WhatsApp no confirma la foto en este tiempo, se sigue igual
// ¿Ya llegó la foto? Lista si WhatsApp la entregó (o la leyó), si falló, o si pasó el tope.
function entregada(payload, msgId, desde, ahora) {
  const m = (payload || []).find(x => x.id === msgId);
  const estado = m ? m.status : null;
  return ['delivered', 'read', 'failed'].includes(estado) || ahora - desde > ENTREGA_MAX;
}

if (typeof module !== 'undefined') module.exports = { OFRECER_FOTOS, soloTexto, normal, palabras, SI, RELLENO, pasos, entregada, ENTREGA_MAX, esSaludo, esSi, botonDeTexto, boton, filtrar, decidir, guardarEstado, leerEstado, PIEZAS, VICTORIA_ID, ATRIBUTO };
