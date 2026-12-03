// Comprobador de precios · lectura de líneas y comparación
// Módulo sin dependencias: se usa en el navegador y se puede probar con Node.

// ---------- Números en formato español ----------
export function parseNum(s) {
  if (s == null) return NaN;
  let t = String(s).trim().replace(/[^\d.,\-]/g, '');
  if (!t) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const x = parseFloat(t);
  return isFinite(x) ? x : NaN;
}

// Limpia ruido del OCR alrededor de un número: "1,00}" "2,00." "(132,00"
function limpiarToken(tok) { return tok.replace(/^[^\d]+/, '').replace(/[^\d]+$/, ''); }
const RE_DEC = /^\d{1,3}(?:\.\d{3})*,\d{1,4}$|^\d+,\d{1,4}$|^\d+\.\d{2}$/;
const RE_INT = /^\d{1,3}$/;

// ---------- Códigos de artículo ----------
export function normCodigo(c) {
  return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
}
function esCodigo(tok) {
  const seg = tok.replace(/@/g, '9').replace(/§/g, '5').split(/[^A-Za-z0-9\-\/.]+/).sort((a, b) => b.length - a.length)[0] || '';
  const t = seg.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
  if (t.length < 5 || t.length > 22) return null;
  if (!/^[A-Za-z0-9\-\/.]+$/.test(t)) return null;
  const letras = (t.match(/[A-Za-z]/g) || []).length, digitos = (t.match(/\d/g) || []).length;
  if (letras < 2 || digitos < 1) return null;
  if (/^(FVSL|TBAI|DN|ESP|PN)\d/i.test(t) && t.length < 9) return null;
  return t.toUpperCase();
}


const fmt = v => String(Math.round(v * 1000) / 1000).replace('.', ',');
// ¿Puede el OCR haber confundido a con b? (un dígito distinto, o una coma perdida)
function parecidoOCR(a, b) {
  if (!isFinite(a) || !isFinite(b)) return false;
  const sa = Math.round(a * 100).toString(), sb = Math.round(b * 100).toString();
  if (Math.round(a * 100) === Math.round(b * 10000) || Math.round(b * 100) === Math.round(a * 10000)) return true;
  if (sa.length !== sb.length) return false;
  let dif = 0; for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) dif++;
  return dif <= 1;
}
// Restos del OCR al final de la descripción (marcas a bolígrafo, símbolos)
function esBasura(t) {
  if (/[§£{}|¥]/.test(t) || t.length === 1) return true;
  if (/^[O0][0-9S8§&]$/.test(t)) return true;
  const letras = (t.match(/[A-Za-zÁÉÍÓÚÑáéíóúñ]/g) || []).length, dig = (t.match(/\d/g) || []).length;
  return dig === 0 && letras <= 2;
}

// ---------- Extracción de una línea ----------
// Devuelve {codigo, descripcion, cantidad, precio, dto, importe, ok, corregido, aviso} o null
export function parseLinea(linea) {
  const toks = linea.replace(/\s+/g, ' ').trim().split(' ');
  if (toks.length < 4) return null;
  // Código partido por el OCR en letras + números: "CHHIACD 10000"
  for (let i = 0; i < Math.min(3, toks.length - 1); i++)
    if (/^[A-Za-z]{5,}$/.test(toks[i]) && /^\d{3,}$/.test(toks[i + 1]) && /^[A-Za-zÁÉÍÓÚÑ]/.test(toks[i + 2] || '') && toks[i] === toks[i].toUpperCase()) { toks[i] += toks[i + 1]; toks.splice(i + 1, 1); break; }
  // Código: entre los 3 primeros tokens
  let ic = -1, codigo = null;
  for (let i = 0; i < Math.min(3, toks.length); i++) {
    const c = esCodigo(toks[i]); if (c) { ic = i; codigo = c; break; }
    if (/^[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}/.test(toks[i])) break;   // ya empieza la descripción: no hay código
  }
  if (ic < 0) {
    // Texto ajeno delante (p. ej. el registro mercantil impreso en vertical): buscar un código más adelante
    for (let i = toks.length - 1; i >= 3; i--) {
      const c = esCodigo(toks[i]);
      if (c && /^[A-Z0-9]+$/.test(c) && /^[A-Za-zÁÉÍÓÚÑ]/.test(toks[i + 1] || '')) { ic = i; codigo = c; }
    }
  }
  const sinCodigo = ic < 0;
  if (sinCodigo) { codigo = ''; if (/\b(TOTAL|BASE|IVA|I\.V\.A|SUMA|IMPONIBLE|RECARGO|VENCIMIENTO|SIGUE|DTO\.?\s*PP)\b/i.test(linea)) return null; }
  // Código partido por el OCR: "CHHIACD 10000"
  if (/^\d{3,}$/.test(toks[ic + 1] || '') && /[A-Z]$/.test(codigo)) { codigo += toks[ic + 1]; toks.splice(ic + 1, 1); }
  // Unir números partidos: "4.207," "80"
  for (let i = ic + 1; i < toks.length - 1; i++) if (/\d,$/.test(toks[i]) && /^\d{2,3}$/.test(toks[i + 1])) { toks[i] += toks[i + 1]; toks.splice(i + 1, 1); }
  // Tokens numéricos tras el código
  const nums = [];
  for (let i = ic + 1; i < toks.length; i++) {
    const t = limpiarToken(toks[i]);
    if (RE_DEC.test(t)) nums.push({ i, v: parseNum(t), dec: true, raw: t });
    else if (RE_INT.test(t) && t === toks[i].replace(/[|}{)(\]\[]/g, '')) nums.push({ i, v: parseInt(t, 10), dec: false, raw: t });
  }
  const decs = nums.filter(n => n.dec);
  if (decs.length < 2) return null;
  const imp = decs[decs.length - 1];
  const antes = nums.filter(n => n.i < imp.i);
  const tol = v => Math.max(0.02, Math.abs(v) * 0.005);
  let mejor = null;
  // Buscar combinación qty · precio · (1-dto) = importe
  for (let p = antes.length - 1; p >= 0; p--) {
    const pr = antes[p]; if (!pr.dec) continue;
    const entre = antes.filter(n => n.i > pr.i && !n.dec && n.v <= 100);
    const dtos = [0, ...entre.map(n => n.v)];
    for (let q = p - 1; q >= 0; q--) {
      const qt = antes[q];
      for (const d of dtos) {
        const calc = qt.v * pr.v * (1 - d / 100);
        if (Math.abs(calc - imp.v) <= tol(imp.v)) { mejor = { qt, pr, d }; break; }
      }
      if (mejor) break;
      if (qt.dec) break; // solo miramos el decimal inmediatamente anterior (y enteros intermedios)
    }
    if (mejor) break;
    if (p < antes.length - 3) break;
  }
  let corregido = '', aviso = '';
  if (!mejor && sinCodigo) return null;   // sin código solo aceptamos líneas cuyo importe cuadra
  if (!mejor) {
    // Sin cuadre: tomar los dos decimales anteriores al importe y probar correcciones típicas del OCR
    const ds = antes.filter(n => n.dec);
    if (ds.length < 1) return null;
    const pr = ds[ds.length - 1];
    const qt = antes.filter(n => n.i < pr.i).pop() || { v: NaN, i: pr.i - 1 };
    const ints = antes.filter(n => !n.dec && n.i > pr.i && n.v <= 100);
    const d = ints.length ? ints[ints.length - 1].v : 0;
    mejor = { qt, pr, d };
    const nt = pr.v * (1 - d / 100);
    const qFix = nt > 0 ? Math.round(imp.v / nt * 100) / 100 : NaN;
    const qExacta = nt > 0 && Math.abs(imp.v / nt - qFix) <= Math.max(0.005, qFix * 0.002);
    const calc = Math.round(qt.v * nt * 100) / 100;
    // ¿Descuento mal leído o no leído? Probar descuentos habituales con la cantidad leída
    const DTOS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 100];
    const dOk = isFinite(qt.v) ? DTOS.find(dd => Math.abs(qt.v * pr.v * (1 - dd / 100) - imp.v) <= tol(imp.v)) : undefined;
    if (dOk !== undefined) {
      corregido = ints.length ? `descuento leído ${fmt(d)} → ${fmt(dOk)}` : `descuento no leído; deducido ${fmt(dOk)} %`; mejor.d = dOk;
      const q2 = Math.trunc(qt.v * 100) / 100;
      if (q2 !== qt.v && Math.abs(q2 * pr.v * (1 - dOk / 100) - imp.v) <= tol(imp.v)) mejor.qt = { ...qt, v: q2 };
    } else if (qExacta && qFix > 0 && !isFinite(qt.v)) {
      corregido = `cantidad no leída; deducida del importe: ${fmt(qFix)}`; mejor.qt = { ...qt, v: qFix };
    } else if (qExacta && qFix > 0 && parecidoOCR(qt.v, qFix)) {
      corregido = `cantidad leída ${fmt(qt.v)} → ${fmt(qFix)}`; mejor.qt = { ...qt, v: qFix };
    } else if (isFinite(calc) && calc > 0 && parecidoOCR(imp.v, calc)) {
      corregido = `importe leído ${fmt(imp.v)} → ${fmt(calc)}`; imp.v = calc;
    } else aviso = 'no cuadra cantidad × precio × (1 − dto) con el importe: revisar';
  } else if (Math.round(mejor.qt.v * 100) !== mejor.qt.v * 100) {
    // Cantidad con un decimal de más por ruido ("2,004" en lugar de "2,00")
    const q2 = Math.trunc(mejor.qt.v * 100) / 100;
    if (Math.abs(q2 * mejor.pr.v * (1 - mejor.d / 100) - imp.v) <= tol(imp.v)) mejor.qt = { ...mejor.qt, v: q2 };
  }
  const firstNumI = Math.min(mejor.qt.i ?? mejor.pr.i, mejor.pr.i);
  let desc = toks.slice(ic + 1, firstNumI).join(' ');
  if (sinCodigo) {
    // Quitar referencias o nº de línea al inicio ("1", "12.", "REF:")
    desc = desc.replace(/^(\d{1,3}[.)]?\s+)/, '');
    if ((desc.match(/[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}/g) || []).length < 1) return null;
  }
  const dt = desc.split(' ');
  while (dt.length > 1 && esBasura(dt[dt.length - 1])) dt.pop();
  desc = dt.join(' ').trim();
  return { codigo, descripcion: desc, cantidad: mejor.qt.v, precio: mejor.pr.v, dto: mejor.d, importe: imp.v,
           ok: !aviso, corregido, aviso };
}

export function parseTexto(texto) {
  const out = [];
  for (const l of String(texto).split(/\r?\n/)) { const r = parseLinea(l); if (r) out.push(r); }
  return out;
}

// ---------- Metadatos del documento ----------
export function detectarMeta(texto) {
  const t = String(texto);
  let fecha = (t.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/) || [])[0] || '';
  let numero = '';
  const mo = t.match(/\b(\d{2}-\d{3,5})\s+\d{1,2}\s+(\d{2}\/\d{2}\/\d{4})/); if (mo) { numero = mo[1]; fecha = mo[2]; }
  const mf = t.match(/\b([A-Z]{3,5}\d{4}\s\d{5,7})\b(?:\s+(\d{2}\/\d{2}\/\d{4}))?/);
  if (!numero && mf) { numero = mf[1]; if (mf[2]) fecha = mf[2]; }
  const esOferta = /\bOFERTA\b/i.test(t) && !/Factura/i.test(t);
  const base = (() => { const m = t.match(/BASE\s+IMPONIBLE[\s\S]{0,200}?(\d{1,3}(?:\.\d{3})*,\d{2})/i); return m ? parseNum(m[1]) : NaN; })();
  return { fecha, numero, tipo: esOferta ? 'oferta' : 'factura', base };
}
export function fechaISO(f) { const m = String(f).match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : (f || ''); }

// ---------- Emparejamiento ----------
function lev(a, b) {
  if (a === b) return 0; const m = a.length, n = b.length; if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
const palabras = s => String(s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(w => w.length > 1);
export function simDesc(a, b) {
  const A = new Set(palabras(a)), B = new Set(palabras(b)); if (!A.size || !B.size) return 0;
  let c = 0; A.forEach(w => { if (B.has(w)) c++; }); return 2 * c / (A.size + B.size);
}
const numerosDesc = s => (String(s).match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.')).sort().join('|');
export const neto = l => (l.precio || 0) * (1 - (l.dto || 0) / 100);

// docs: [{id, tipo, proveedor, numero, fecha(ISO), lineas:[...]}]
// Devuelve las referencias de precio para una línea
export function buscarRefs(linea, proveedor, docs, excluirId) {
  const nc = normCodigo(linea.codigo), refs = [];
  for (const d of docs) {
    if (d.id === excluirId || (proveedor && d.proveedor !== proveedor)) continue;
    for (const l of d.lineas) {
      const lc = normCodigo(l.codigo);
      let tipo = null;
      const mismosNum = numerosDesc(linea.descripcion) === numerosDesc(l.descripcion);
      if (nc && lc === nc) tipo = 'código';
      else if (nc.length >= 8 && lc.length >= 8 && lev(nc, lc) <= 2 && mismosNum && simDesc(linea.descripcion, l.descripcion) >= 0.6) tipo = 'código aprox.';
      else if (mismosNum && simDesc(linea.descripcion, l.descripcion) >= 0.85) tipo = 'descripción';
      if (tipo) refs.push({ docId: d.id, tipoDoc: d.tipo, numero: d.numero, fecha: d.fecha, neto: neto(l), precio: l.precio, dto: l.dto, match: tipo, descripcion: l.descripcion, codigo: l.codigo });
    }
  }
  // Si hay coincidencias exactas por código, se descartan las aproximadas
  return refs.some(r => r.match === 'código') ? refs.filter(r => r.match === 'código') : refs;
}

// Estado de la línea frente a sus referencias
export function evaluar(linea, refs, tolPct = 1) {
  const n = neto(linea);
  const ofertas = refs.filter(r => r.tipoDoc === 'oferta').sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const facturas = refs.filter(r => r.tipoDoc === 'factura').sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const ref = ofertas[0] || facturas[0] || null;
  const calcOk = !(linea.importe > 0) || Math.abs(linea.cantidad * n - linea.importe) <= Math.max(0.02, linea.importe * 0.005);
  if (!ref) return { estado: 'sinref', n, ref: null, dif: null, calcOk, ofertas, facturas };
  const dif = ref.neto ? (n - ref.neto) / ref.neto * 100 : (n ? Infinity : 0);
  let estado = 'ok';
  if (dif > tolPct) estado = 'caro'; else if (dif < -tolPct) estado = 'barato';
  const precios = facturas.map(r => r.neto);
  return { estado, n, ref, dif, calcOk, ofertas, facturas,
           min: precios.length ? Math.min(...precios) : null, max: precios.length ? Math.max(...precios) : null };
}
