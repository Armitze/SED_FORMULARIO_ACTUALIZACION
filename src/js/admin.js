// Menú del administrador: se abre con clic derecho sobre el logo y pide una clave.
//
// Deja cambiar los parámetros (UVT, años, topes, datos de operación) y las listas desplegables sin tocar el
// código. Los cambios no alteran este archivo: con «Publicar» se generan los archivos de una versión nueva
// (el formulario publicado con los ajustes adentro y version.json) para subirlos al repositorio; los formularios
// ya entregados muestran entonces el aviso de «nueva versión». Las reglas de cada dato están en ajustes.js.
//
// La clave se guarda como huella (SHA-256 con sal) dentro de los ajustes. Disuade a curiosos, no es una
// barrera fuerte: el archivo se puede inspeccionar. Lo que protege a los demás es el acceso al repositorio.
(function (root) {
  'use strict';

  const A = root.Ajustes;
  const RONDAS = 2000;
  const CLAVE_MIN = 8;
  const LLAVE_BORRADOR = 'sed-13-IF-016:admin-borrador';
  const ARCHIVOS_HTML = ['Creacion o actualizacion de terceros.html', 'formulario-13-IF-016.html'];
  const MAX_FILAS = 60;
  const PESTANAS = [['parametros', 'Parámetros'], ['listas', 'Listas'], ['clave', 'Clave'], ['publicar', 'Publicar']];

  const copia = (v) => JSON.parse(JSON.stringify(v));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const limpio = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const plegar = (v) => limpio(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function h(etiqueta, atributos, ...hijos) {
    const el = root.document.createElement(etiqueta);
    for (const [k, v] of Object.entries(atributos || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const hijo of hijos.flat(Infinity)) if (hijo != null && hijo !== false) el.append(hijo);
    return el;
  }

  // ─────────── Clave ───────────

  function nuevaSal() {
    const bytes = new Uint8Array(16);
    if (root.crypto && typeof root.crypto.getRandomValues === 'function') root.crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function huellaClave(clave, sal) {
    let x = sal + ':' + clave;
    for (let i = 0; i < RONDAS; i++) x = root.Firma.sha256(x + sal);
    return x;
  }

  function crearClave(clave) {
    const sal = nuevaSal();
    return { sal, hash: huellaClave(String(clave), sal) };
  }

  const claveCorrecta = (clave, guardada) => !!guardada && huellaClave(String(clave), guardada.sal) === guardada.hash;

  // ─────────── Borrador ───────────

  const ses = {
    dialogo: null, autenticado: false, inicial: null, b: null, textos: {}, erroresParametro: {},
    pestana: 'parametros', lista: 'bancos', busqueda: '', nuevas: new WeakSet(), generado: null, pideArchivo: false, mensaje: '', temporizador: null,
  };

  const versionActual = () => (root.App && root.App.version) || (root.BUILD_INFO && root.BUILD_INFO.version) || '0.0.0';
  const clavePublicada = () => (A.actual() || {}).clave || null;

  function leerBorradorGuardado() {
    try {
      const d = JSON.parse(root.localStorage.getItem(LLAVE_BORRADOR) || 'null');
      return d && typeof d === 'object' && d.base === versionActual() ? d : null;
    } catch (e) { return null; }
  }

  function prepararBorrador() {
    ses.inicial = A.foto(root.CONFIG, root.CATALOGOS);
    const b = { clave: clavePublicada(), config: copia(ses.inicial.config), filas: {}, version: A.siguienteVersion(versionActual()), notas: '' };
    const guardado = leerBorradorGuardado();
    const cambios = A.normalizar(guardado && guardado.cambios) || {};
    Object.assign(b.config, copia(cambios.config || {}));
    for (const nombre of Object.keys(A.LISTAS)) b.filas[nombre] = A.aFilas(nombre, (cambios.catalogos || {})[nombre] || ses.inicial.catalogos[nombre]);
    if (guardado) {
      const clave = (A.normalizar({ clave: guardado.clave }) || {}).clave;
      if (clave) b.clave = clave;
      if (A.esVersion(guardado.version) && A.versionMayor(guardado.version, versionActual())) b.version = guardado.version;
      b.notas = limpio(guardado.notas).slice(0, 500);
    }
    ses.b = b;
    ses.textos = {};
    ses.erroresParametro = {};
    for (const def of A.PARAMETROS) ses.textos[def.ruta] = A.textoParametro(def, b.config[def.ruta]);
  }

  const listasDelBorrador = () => Object.fromEntries(Object.keys(A.LISTAS).map((n) => [n, A.deFilas(n, ses.b.filas[n])]));
  const valoresDelBorrador = () => ({ config: ses.b.config, catalogos: listasDelBorrador() });
  /** Lo que el borrador cambia frente a lo que trae este archivo. */
  const cambiosDelBorrador = () => A.diferencias(valoresDelBorrador(), ses.inicial);
  const claveCambiada = () => !igual(ses.b.clave, clavePublicada());

  function guardarBorrador() {
    try {
      root.localStorage.setItem(LLAVE_BORRADOR, JSON.stringify({
        base: versionActual(), cambios: cambiosDelBorrador(), clave: ses.b.clave, version: ses.b.version, notas: ses.b.notas,
      }));
    } catch (e) { /* sin memoria del navegador: el borrador vive mientras la página esté abierta */ }
  }

  function alCambiar() {
    ses.generado = null;
    clearTimeout(ses.temporizador);
    ses.temporizador = setTimeout(guardarBorrador, 400);
  }

  function descartarBorrador() {
    clearTimeout(ses.temporizador);
    try { root.localStorage.removeItem(LLAVE_BORRADOR); } catch (e) { /* nada */ }
    ses.nuevas = new WeakSet();
    ses.generado = null;
    ses.pideArchivo = false;
    prepararBorrador();
  }

  // ─────────── Revisión antes de publicar ───────────

  /** Renglones de lo que cambia: [{ texto }]. */
  function resumenDeCambios() {
    const cambios = cambiosDelBorrador();
    const renglones = [];
    for (const def of A.PARAMETROS) {
      if (!(def.ruta in cambios.config)) continue;
      const antes = ses.inicial.config[def.ruta];
      const ahora = cambios.config[def.ruta];
      renglones.push(def.tipo === 'codigos'
        ? def.etiqueta + ': ' + (antes || []).length + ' → ' + ahora.length
        : def.etiqueta + ': ' + A.textoParametro(def, antes) + ' → ' + A.textoParametro(def, ahora));
    }
    for (const [nombre, lista] of Object.entries(cambios.catalogos)) {
      const antes = ses.inicial.catalogos[nombre];
      const clave = (x) => (typeof x === 'object' ? String(x[A.LISTAS[nombre].clave]) : String(x));
      const previas = new Set(antes.map(clave));
      const actuales = new Set(lista.map(clave));
      const nuevas = lista.filter((x) => !previas.has(clave(x))).length;
      const quitadas = antes.filter((x) => !actuales.has(clave(x))).length;
      const partes = [nuevas ? nuevas + ' agregada' + (nuevas === 1 ? '' : 's') : '', quitadas ? quitadas + ' quitada' + (quitadas === 1 ? '' : 's') : '']
        .filter(Boolean).join(', ') || 'opciones corregidas';
      renglones.push(A.LISTAS[nombre].titulo + ': ' + antes.length + ' → ' + lista.length + ' opciones (' + partes + ')');
    }
    if (claveCambiada()) renglones.push('Clave del administrador: nueva');
    return renglones;
  }

  /** Lo que impide publicar (vacío = se puede). */
  function problemas() {
    const lista = [];
    const errores = Object.assign({}, A.validarParametros(ses.b.config), ses.erroresParametro);
    for (const def of A.PARAMETROS) if (errores[def.ruta]) lista.push(def.etiqueta + ': ' + errores[def.ruta]);
    const cambios = cambiosDelBorrador();
    for (const nombre of Object.keys(cambios.catalogos)) {
      const e = A.validarLista(nombre, ses.b.filas[nombre], ses.inicial.catalogos[nombre]);
      if (e.length) lista.push(A.LISTAS[nombre].titulo + ': ' + e[0] + (e.length > 1 ? ' (y ' + (e.length - 1) + ' más)' : ''));
    }
    if (!ses.b.clave) lista.push('Falta crear la clave del administrador.');
    const v = limpio(ses.b.version);
    if (!A.esVersion(v)) lista.push('Escribe la versión con números separados por puntos (por ejemplo ' + A.siguienteVersion(versionActual()) + ').');
    else if (!A.versionMayor(v, versionActual())) lista.push('La versión nueva debe ser mayor que la actual (' + versionActual() + ').');
    return lista;
  }

  // ─────────── Generar la versión ───────────

  function codigo(c, mensaje) {
    const e = new Error(mensaje || c);
    e.codigo = c;
    return e;
  }

  async function traer(url, comoTexto, esperaMs) {
    const cfg = root.CONFIG.actualizaciones || {};
    const control = typeof AbortController === 'function' ? new AbortController() : null;
    const espera = control ? setTimeout(() => control.abort(), esperaMs || cfg.tiempoMaximoMs || 8000) : null;
    try {
      const r = await root.fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store', signal: control ? control.signal : undefined });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return comoTexto ? await r.text() : await r.json();
    } finally {
      clearTimeout(espera);
    }
  }

  // La versión nueva se arma sobre el ARCHIVO del formulario (el publicado o uno que elija el administrador),
  // nunca sobre la página abierta: las extensiones del navegador agregan elementos a la página y quedarían
  // publicados para todos.
  const ESPERA_DESCARGA_MS = 90000;

  /** Lanza si el texto no es un formulario en limpio de esta misma versión. */
  function comprobarBase(texto, codigoError) {
    const actual = versionActual();
    if (!root.Guardado.esFormulario(texto) || !A.tieneBloque(texto)) {
      throw codigo(codigoError, 'no es un formulario compilado (sirve el que se descarga del repositorio, no uno guardado desde el navegador).');
    }
    if (!/<\/body>\s*<\/html>\s*$/i.test(texto)) throw codigo(codigoError, 'tiene contenido agregado al final que no es del formulario.');
    const version = A.versionDeTexto(texto);
    if (version !== actual) throw codigo(codigoError, 'es la versión ' + (version || 'desconocida') + ' y este formulario es la ' + actual + '.');
  }

  /** El formulario publicado, tal como está en el repositorio. Lanza SIN_BASE si no se puede usar. */
  async function basePublicada() {
    const cfg = root.CONFIG.actualizaciones;
    if (!cfg || !cfg.versionUrl || !cfg.htmlUrl || typeof root.fetch !== 'function') throw codigo('SIN_BASE', 'Este formulario no tiene la dirección de la versión publicada.');
    const actual = versionActual();
    let info;
    try { info = await traer(cfg.versionUrl, false); } catch (e) { throw codigo('SIN_BASE', 'No pudimos consultar la versión publicada.'); }
    const publicada = info && info.version ? String(info.version) : '';
    if (A.versionMayor(publicada, actual)) throw codigo('DESACTUALIZADO', publicada);
    if (A.versionMayor(actual, publicada)) throw codigo('SIN_BASE', 'Este formulario (' + actual + ') es más nuevo que el publicado (' + (publicada || 'ninguno') + ').');
    let texto;
    try { texto = await traer(cfg.htmlUrl, true, ESPERA_DESCARGA_MS); } catch (e) { throw codigo('SIN_BASE', 'No pudimos descargar el formulario publicado.'); }
    try { comprobarBase(texto, 'SIN_BASE'); } catch (e) { throw codigo('SIN_BASE', 'El formulario publicado ' + e.message); }
    return texto;
  }

  /**
   * Arma los archivos de la versión nueva: { version, html, json, origen }.
   * textoElegido: el archivo del formulario que eligió el administrador (cuando no se pudo usar el publicado).
   */
  async function generar(textoElegido) {
    const pendientes = problemas();
    if (pendientes.length) throw codigo('PENDIENTES', pendientes.join('\n'));
    const version = limpio(ses.b.version);
    const notas = limpio(ses.b.notas);
    const fecha = new Date().toISOString();
    // Dentro del archivo va lo que difiere del código, no solo lo cambiado hoy.
    const total = A.diferencias(valoresDelBorrador(), A.fabrica());
    const ajustes = { version, fecha, notas, clave: ses.b.clave, config: total.config, catalogos: total.catalogos };
    const elegido = typeof textoElegido === 'string';
    if (elegido) {
      try { comprobarBase(textoElegido, 'ARCHIVO'); } catch (e) { throw codigo('ARCHIVO', 'Ese archivo ' + e.message); }
    }
    const base = elegido ? textoElegido : await basePublicada();
    const origen = elegido ? 'archivo' : 'publicada';
    const enLimpio = root.Guardado.html(null, base);
    return { version, origen, html: A.conMarca(A.html(enLimpio, ajustes), version, fecha), json: JSON.stringify({ version, notas }, null, 2) + '\n' };
  }

  function descargar(texto, nombre, tipo) {
    const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
    const a = h('a', { href: url, download: nombre, hidden: true });
    root.document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /** Página de GitHub para subir archivos a la rama publicada (a partir de la dirección de version.json). */
  function enlaceSubida() {
    const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\//.exec((root.CONFIG.actualizaciones || {}).versionUrl || '');
    return m ? 'https://github.com/' + m[1] + '/' + m[2] + '/upload/' + m[3] : '';
  }

  // ─────────── Pantallas ───────────

  function pintar() {
    const d = ses.dialogo;
    d.textContent = '';
    d.append(h('div', { class: 'admin-cabeza' },
      h('h2', { class: 'dialogo-titulo', id: 'admin-titulo' }, 'Administrador'),
      h('span', { class: 'admin-version' }, 'Versión ' + versionActual()),
      h('button', { type: 'button', class: 'boton boton--fantasma admin-cerrar', onclick: () => d.close() }, 'Cerrar')));
    if (!ses.autenticado) { d.append(vistaAcceso()); return; }
    d.append(h('div', { class: 'admin-pestanas', role: 'tablist' }, PESTANAS.map(([id, nombre]) =>
      h('button', { type: 'button', class: 'admin-pestana', role: 'tab', 'data-pestana': id, 'aria-selected': id === ses.pestana ? 'true' : 'false',
        onclick: () => { ses.pestana = id; pintar(); } }, nombre))));
    const vistas = { parametros: vistaParametros, listas: vistaListas, clave: vistaClave, publicar: vistaPublicar };
    d.append(h('div', { class: 'admin-cuerpo', role: 'tabpanel' }, vistas[ses.pestana]()));
  }

  function campoClave(id, etiqueta, completar) {
    const input = h('input', { class: 'control', id, type: 'password', autocomplete: completar, spellcheck: 'false' });
    return { input, el: h('div', { class: 'campo' }, h('label', { class: 'etiqueta', for: id }, etiqueta), input) };
  }

  /** Formulario para definir una clave: llama a alDefinir({ sal, hash }). */
  function formularioClaveNueva(textoBoton, alDefinir) {
    const una = campoClave('admin-clave-nueva', 'Clave nueva (mínimo ' + CLAVE_MIN + ' caracteres)', 'new-password');
    const otra = campoClave('admin-clave-repetida', 'Repite la clave', 'new-password');
    const aviso = h('p', { class: 'mensaje mensaje--error', role: 'alert', hidden: true });
    return h('form', { class: 'admin-acceso', onsubmit: (e) => {
      e.preventDefault();
      const error = una.input.value.length < CLAVE_MIN ? 'La clave debe tener al menos ' + CLAVE_MIN + ' caracteres.'
        : una.input.value !== otra.input.value ? 'Las dos claves no coinciden.' : '';
      aviso.hidden = !error;
      aviso.textContent = error;
      if (!error) alDefinir(crearClave(una.input.value));
    } }, una.el, otra.el, aviso, h('div', { class: 'dialogo-acciones' }, h('button', { type: 'submit', class: 'boton boton--primario' }, textoBoton)));
  }

  function vistaAcceso() {
    const guardada = ses.b.clave;
    if (!guardada) {
      return h('div', { class: 'admin-cuerpo' },
        h('p', { class: 'dialogo-texto' }, 'Este formulario todavía no tiene clave de administrador. Crea una: quedará en la versión que publiques.'),
        formularioClaveNueva('Crear clave y entrar', (clave) => { ses.b.clave = clave; ses.autenticado = true; alCambiar(); pintar(); }));
    }
    const campo = campoClave('admin-clave', 'Clave del administrador', 'current-password');
    const aviso = h('p', { class: 'mensaje mensaje--error', role: 'alert', hidden: true }, 'La clave no es correcta.');
    return h('div', { class: 'admin-cuerpo' }, h('form', { class: 'admin-acceso', onsubmit: (e) => {
      e.preventDefault();
      if (claveCorrecta(campo.input.value, guardada)) { ses.autenticado = true; pintar(); return; }
      aviso.hidden = false;
      campo.input.select();
    } }, campo.el, aviso, h('div', { class: 'dialogo-acciones' }, h('button', { type: 'submit', class: 'boton boton--primario' }, 'Entrar'))));
  }

  function vistaParametros() {
    const grupos = new Map();
    for (const def of A.PARAMETROS) {
      if (def.oculto) continue;
      if (!grupos.has(def.grupo)) grupos.set(def.grupo, []);
      grupos.get(def.grupo).push(def);
    }
    return [...grupos].map(([grupo, defs]) => h('section', { class: 'admin-grupo' },
      h('h3', { class: 'admin-subtitulo' }, grupo), h('div', { class: 'admin-rejilla' }, defs.map(campoParametro))));
  }

  function campoParametro(def) {
    const id = 'admin-p-' + def.ruta.replace(/\W/g, '-');
    const mensaje = h('p', { class: 'mensaje mensaje--error', hidden: true });
    const antes = h('p', { class: 'admin-antes', hidden: true });
    const numerico = ['entero', 'anio', 'decimal', 'porcentaje'].includes(def.tipo);
    const input = h('input', { class: 'control', id, type: 'text', value: ses.textos[def.ruta], inputmode: numerico ? 'decimal' : null,
      spellcheck: 'false', autocomplete: 'off', 'data-parametro': def.ruta });
    const refrescar = () => {
      const error = ses.erroresParametro[def.ruta];
      mensaje.hidden = !error;
      mensaje.textContent = error || '';
      const cambiado = !igual(ses.b.config[def.ruta], ses.inicial.config[def.ruta]);
      antes.hidden = !cambiado || !!error;
      antes.textContent = 'Antes: ' + A.textoParametro(def, ses.inicial.config[def.ruta]);
    };
    input.addEventListener('input', () => {
      ses.textos[def.ruta] = input.value;
      const r = A.interpretarParametro(def, input.value);
      if (r.error) ses.erroresParametro[def.ruta] = r.error;
      else { delete ses.erroresParametro[def.ruta]; ses.b.config[def.ruta] = r.valor; }
      refrescar();
      alCambiar();
    });
    refrescar();
    return h('div', { class: 'campo', 'data-ancho': def.tipo === 'url' || def.tipo === 'correo' ? 'full' : null },
      h('label', { class: 'etiqueta', for: id }, def.etiqueta), input, mensaje, antes);
  }

  // ─────────── Listas ───────────

  function filasVisibles(nombre) {
    const def = A.LISTAS[nombre];
    const q = plegar(ses.busqueda);
    const todas = ses.b.filas[nombre];
    const coincide = (fila) => !q || def.columnas.some((c) => c.tipo !== 'bool' && plegar(fila[c.id]).includes(q));
    // Las recién agregadas siempre arriba, aunque no coincidan con la búsqueda.
    const nuevas = todas.filter((f) => ses.nuevas.has(f));
    let resto = todas.filter((f) => !ses.nuevas.has(f) && coincide(f));
    // Códigos ARL: primero los que se pueden elegir (son pocos entre más de mil).
    const marca = def.columnas.find((c) => c.enConfig);
    if (marca) {
      const activas = new Set(ses.b.config[marca.enConfig]);
      resto = resto.filter((f) => activas.has(String(f.codigo))).concat(resto.filter((f) => !activas.has(String(f.codigo))));
    }
    return { filas: nuevas.concat(resto).slice(0, MAX_FILAS), total: nuevas.length + resto.length };
  }

  function vistaListas() {
    const nombre = ses.lista;
    const def = A.LISTAS[nombre];
    const zona = h('div', { class: 'admin-tabla-zona' });
    const pie = h('div', { class: 'admin-pie-lista' });

    const pintarPie = () => {
      const cambiada = !igual(A.deFilas(nombre, ses.b.filas[nombre]), ses.inicial.catalogos[nombre])
        || (nombre === 'arl' && !igual(ses.b.config.arlActivas, ses.inicial.config.arlActivas));
      const errores = cambiada ? A.validarLista(nombre, ses.b.filas[nombre], ses.inicial.catalogos[nombre]) : [];
      pie.textContent = '';
      if (errores.length) {
        pie.append(h('ul', { class: 'admin-errores', role: 'alert' }, errores.slice(0, 5).map((t) => h('li', null, t)),
          errores.length > 5 ? h('li', null, 'Y ' + (errores.length - 5) + ' más.') : null));
      }
      if (cambiada) {
        pie.append(h('button', { type: 'button', class: 'enlace', onclick: () => {
          ses.b.filas[nombre] = A.aFilas(nombre, ses.inicial.catalogos[nombre]);
          if (nombre === 'arl') ses.b.config.arlActivas = copia(ses.inicial.config.arlActivas);
          alCambiar();
          pintar();
        } }, 'Deshacer los cambios de esta lista'));
      }
    };

    const celda = (fila, col) => {
      if (col.enConfig) {
        return h('input', { type: 'checkbox', class: 'check-input', 'aria-label': col.etiqueta, checked: ses.b.config[col.enConfig].includes(String(fila.codigo)),
          onchange: (e) => {
            const c = String(fila.codigo);
            const sin = ses.b.config[col.enConfig].filter((x) => x !== c);
            ses.b.config[col.enConfig] = e.target.checked && c ? sin.concat([c]) : sin;
            alCambiar();
            pintarPie(); // sin repintar la tabla: la fila no salta de sitio al marcarla
          } });
      }
      if (col.tipo === 'bool') {
        return h('input', { type: 'checkbox', class: 'check-input', 'aria-label': col.etiqueta, checked: fila[col.id] === true,
          onchange: (e) => { fila[col.id] = e.target.checked; alCambiar(); pintarPie(); } });
      }
      return h('input', { class: 'control control--compacto', type: 'text', 'aria-label': col.etiqueta, value: A.textoCelda(col, fila[col.id]),
        spellcheck: 'false', autocomplete: 'off', 'data-columna': col.id,
        oninput: (e) => {
          const previo = fila[col.id];
          fila[col.id] = A.interpretarCelda(col, e.target.value);
          // El código de una actividad ARL también está en la lista de las que se pueden elegir.
          if (nombre === 'arl' && col.id === 'codigo' && ses.b.config.arlActivas.includes(String(previo))) {
            ses.b.config.arlActivas = ses.b.config.arlActivas.map((x) => (x === String(previo) ? String(fila.codigo) : x)).filter(Boolean);
          }
          alCambiar();
          pintarPie();
        } });
    };

    function pintarTabla() {
      const { filas, total } = filasVisibles(nombre);
      zona.textContent = '';
      zona.append(h('table', { class: 'admin-tabla' },
        h('thead', null, h('tr', null, def.columnas.map((c) => h('th', { scope: 'col', 'data-ancho': c.ancho || null, title: c.ayuda || null }, c.etiqueta)), h('th', null, h('span', { class: 'sr-only' }, 'Quitar')))),
        h('tbody', null, filas.map((fila) => h('tr', { class: ses.nuevas.has(fila) ? 'admin-fila-nueva' : null },
          def.columnas.map((c) => h('td', { 'data-tipo': c.tipo }, celda(fila, c))),
          h('td', null, h('button', { type: 'button', class: 'enlace enlace--discreto', onclick: () => {
            ses.b.filas[nombre] = ses.b.filas[nombre].filter((f) => f !== fila);
            if (nombre === 'arl') ses.b.config.arlActivas = ses.b.config.arlActivas.filter((x) => x !== String(fila.codigo));
            alCambiar();
            pintarTabla();
          } }, 'Quitar')))))));
      zona.append(h('p', { class: 'admin-nota' }, total > filas.length
        ? 'Mostrando ' + filas.length + ' de ' + total + '. Usa el buscador para encontrar las demás.'
        : total + (total === 1 ? ' opción.' : ' opciones.')));
      pintarPie();
    }

    const selector = h('select', { class: 'control control--select', id: 'admin-lista', 'aria-label': 'Lista', onchange: (e) => { ses.lista = e.target.value; ses.busqueda = ''; pintar(); } },
      Object.entries(A.LISTAS).map(([n, l]) => h('option', { value: n, selected: n === nombre }, l.titulo + ' (' + ses.b.filas[n].length + ')')));
    const buscador = h('input', { class: 'control', type: 'search', id: 'admin-buscar', placeholder: 'Buscar en la lista', 'aria-label': 'Buscar en la lista', value: ses.busqueda,
      oninput: (e) => { ses.busqueda = e.target.value; pintarTabla(); } });
    const agregar = h('button', { type: 'button', class: 'boton boton--secundario', id: 'admin-agregar', onclick: () => {
      const fila = Object.assign({}, def.nuevo || {});
      for (const c of def.columnas) if (!c.enConfig) fila[c.id] = c.tipo === 'bool' ? false : c.tipo === 'entero' && !c.requerido ? null : '';
      ses.b.filas[nombre] = [fila].concat(ses.b.filas[nombre]);
      ses.nuevas.add(fila);
      alCambiar();
      pintarTabla();
      const primero = zona.querySelector('tbody input[type=text]');
      if (primero) primero.focus();
    } }, 'Agregar ' + def.uno);

    pintarTabla();
    return [h('div', { class: 'admin-barra' }, selector, buscador, agregar), zona, pie];
  }

  // ─────────── Clave y publicación ───────────

  function vistaClave() {
    const hecho = h('p', { class: 'admin-ok', role: 'status', hidden: !claveCambiada() }, 'La clave nueva quedará en la versión que publiques.');
    return [h('p', { class: 'dialogo-texto' }, 'Cambia la clave con la que se entra a este menú. Hasta que publiques la versión nueva, los formularios siguen con la clave anterior.'),
      formularioClaveNueva('Cambiar clave', (clave) => { ses.b.clave = clave; alCambiar(); hecho.hidden = false; }), hecho];
  }

  function vistaPublicar() {
    const renglones = resumenDeCambios();
    const pendientes = problemas();
    const hayCambios = renglones.length > 0;
    const estadoEl = h('div', { class: 'admin-resultado' });

    const pintarResultado = () => {
      estadoEl.textContent = '';
      if (ses.mensaje) estadoEl.append(h('p', { class: 'mensaje mensaje--error', role: 'alert' }, ses.mensaje));
      const g = ses.generado;
      if (!g && ses.pideArchivo) {
        // Sin el formulario publicado: el administrador elige el archivo en limpio de esta versión.
        const entrada = h('input', { type: 'file', id: 'admin-base', accept: '.html,.htm,text/html', class: 'sr-only', onchange: async (e) => {
          const archivo = e.target.files && e.target.files[0];
          if (!archivo) return;
          let texto = null;
          try { texto = await archivo.text(); } catch (error) { ses.mensaje = 'No pudimos leer ese archivo.'; }
          if (texto !== null) await intentar(texto);
          pintar();
        } });
        estadoEl.append(
          h('p', { class: 'dialogo-texto' }, 'Para continuar, elige el archivo del formulario en limpio de la versión ' + versionActual() +
            ' (el que se descarga del repositorio). La versión nueva se arma sobre ese archivo.'),
          h('div', { class: 'admin-descargas' }, h('label', { class: 'boton boton--secundario', for: 'admin-base' }, 'Elegir el archivo del formulario'), entrada));
      }
      if (!g) return;
      const subida = enlaceSubida();
      estadoEl.append(
        h('h3', { class: 'admin-subtitulo' }, 'Archivos de la versión ' + g.version),
        h('p', { class: 'admin-nota' }, g.origen === 'publicada' ? 'Armados sobre el formulario publicado en el repositorio.' : 'Armados sobre el archivo que elegiste.'),
        h('div', { class: 'admin-descargas' },
          ARCHIVOS_HTML.map((nombre) => h('button', { type: 'button', class: 'boton boton--secundario', onclick: () => descargar(g.html, nombre, 'text/html') }, 'Descargar ' + nombre)),
          h('button', { type: 'button', class: 'boton boton--secundario', onclick: () => descargar(g.json, 'version.json', 'application/json') }, 'Descargar version.json')),
        h('ol', { class: 'admin-pasos' },
          h('li', null, 'Descarga los tres archivos. Abre el formulario descargado y revisa que los cambios se vean bien.'),
          h('li', null, 'Entra al repositorio en GitHub', subida ? [' (', h('a', { href: subida, target: '_blank', rel: 'noopener' }, 'página para subir archivos'), ')'] : null,
            ', arrastra los tres archivos y confirma con «Commit changes». Deben reemplazar a los que ya están, con el mismo nombre.'),
          h('li', null, 'En unos minutos, los formularios ya entregados mostrarán el aviso de nueva versión con el botón «Actualizar».')));
    };

    /** Genera con el formulario publicado o, si se pasa, con el texto del archivo elegido. */
    async function intentar(textoElegido) {
      ses.mensaje = '';
      try {
        ses.generado = await generar(textoElegido);
        ses.pideArchivo = false;
        guardarBorrador();
      } catch (e) {
        ses.generado = null;
        if (e.codigo === 'SIN_BASE') ses.pideArchivo = true;
        ses.mensaje = e.codigo === 'DESACTUALIZADO'
          ? 'Ya hay una versión más reciente publicada (' + e.message + '). Cierra este menú, actualiza el formulario con el aviso de nueva versión y vuelve a hacer los cambios.'
          : ['PENDIENTES', 'SIN_BASE', 'ARCHIVO'].includes(e.codigo) ? e.message : 'No pudimos generar los archivos. ' + (e.message || '');
      }
    }

    const boton = h('button', { type: 'button', class: 'boton boton--primario', id: 'admin-generar', disabled: !hayCambios || pendientes.length > 0 }, 'Generar archivos de la versión');
    boton.addEventListener('click', async () => {
      boton.disabled = true;
      boton.textContent = 'Generando…';
      await intentar();
      pintar();
    });

    const version = h('input', { class: 'control', id: 'admin-version-nueva', type: 'text', value: ses.b.version, inputmode: 'decimal', autocomplete: 'off',
      onchange: (e) => { ses.b.version = limpio(e.target.value); alCambiar(); pintar(); } });
    const notas = h('textarea', { class: 'control admin-notas', id: 'admin-notas', rows: '2', maxlength: '500',
      oninput: (e) => { ses.b.notas = e.target.value; alCambiar(); pintarResultado(); } }, ses.b.notas);

    pintarResultado();
    return [
      h('h3', { class: 'admin-subtitulo' }, 'Cambios de esta versión'),
      hayCambios ? h('ul', { class: 'admin-resumen' }, renglones.map((t) => h('li', null, t))) : h('p', { class: 'dialogo-texto' }, 'Todavía no has cambiado nada.'),
      pendientes.length ? h('ul', { class: 'admin-errores', role: 'alert' }, pendientes.map((t) => h('li', null, t))) : null,
      h('div', { class: 'admin-rejilla' },
        h('div', { class: 'campo' }, h('label', { class: 'etiqueta', for: 'admin-version-nueva' }, 'Versión nueva (la actual es ' + versionActual() + ')'), version),
        h('div', { class: 'campo', 'data-ancho': 'full' }, h('label', { class: 'etiqueta', for: 'admin-notas' }, 'Nota para el contratista (opcional)'), notas,
          h('p', { class: 'admin-antes' }, 'Una frase corta: aparece junto al aviso de nueva versión.'))),
      h('div', { class: 'dialogo-acciones' },
        hayCambios ? h('button', { type: 'button', class: 'boton boton--fantasma', onclick: () => { descartarBorrador(); ses.mensaje = ''; pintar(); } }, 'Descartar todos los cambios') : null,
        boton),
      estadoEl,
    ];
  }

  // ─────────── Abrir ───────────

  function abrir() {
    const doc = root.document;
    if (!A || !doc || !root.Firma || !root.Guardado || !root.CONFIG || !root.CATALOGOS) return false;
    if (!ses.dialogo) {
      ses.dialogo = h('dialog', { class: 'dialogo admin', id: 'admin', 'aria-labelledby': 'admin-titulo' });
      if (typeof ses.dialogo.showModal !== 'function') { ses.dialogo = null; return false; }
      doc.body.append(ses.dialogo);
    }
    if (!ses.b) prepararBorrador();
    pintar();
    if (!ses.dialogo.open) ses.dialogo.showModal();
    const primero = ses.dialogo.querySelector('.admin-cuerpo input');
    if (primero && !ses.autenticado) primero.focus();
    return true;
  }

  /** Conecta el clic derecho del logo. */
  function conectar(logo) {
    if (!logo) return;
    logo.addEventListener('contextmenu', (e) => { if (abrir()) e.preventDefault(); });
  }

  root.Admin = { abrir, conectar, crearClave, claveCorrecta, generar, _sesion: ses, _preparar: prepararBorrador, _descartar: descartarBorrador };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Admin;
})(typeof window !== 'undefined' ? window : globalThis);
