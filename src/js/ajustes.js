// Ajustes del administrador (menú oculto: clic derecho sobre el logo; ver admin.js).
//
// Los parámetros de config.js y las listas de catalogos.js son los valores "de fábrica". El administrador
// los cambia sin tocar el código: sus cambios viajan en el bloque JSON «ajustes-admin» del mismo HTML y se
// aplican aquí, al cargar, antes de que el esquema, los cálculos y la aplicación lean CONFIG y CATALOGOS.
//
//   { version, fecha, notas, clave: { sal, hash }, config: { 'ruta.en.CONFIG': valor }, catalogos: { lista: [...] } }
//
// Solo se guarda lo que difiere de fábrica. La versión del bloque manda sobre la del código cuando es mayor:
// así una versión generada desde el administrador dispara el aviso de «nueva versión» en los formularios ya
// entregados. tools/build.mjs conserva los ajustes del formulario publicado al compilar.
(function (root) {
  'use strict';

  const ID_BLOQUE = 'ajustes-admin';
  const RE_BLOQUE = /(<script\b[^>]*\bid=["']?ajustes-admin["']?[^>]*>)([\s\S]*?)(<\/script\s*>)/i;
  const RE_MARCA = /<!--\s*Formulario 13-IF-016 · versión [\s\S]*?-->\s*/;

  // ─────────── Parámetros que el administrador puede cambiar ───────────

  const PARAMETROS = [
    { ruta: 'uvt', grupo: 'UVT', etiqueta: 'Valor de la UVT (pesos)', tipo: 'entero', min: 1 },
    { ruta: 'uvtAnio', grupo: 'UVT', etiqueta: 'Año de la UVT', tipo: 'anio' },
    { ruta: 'anioGravable', grupo: 'Parámetros anuales', etiqueta: 'Año gravable de las preguntas 1 y 2', tipo: 'anio' },
    { ruta: 'ingresosC1Uvt', grupo: 'Parámetros anuales', etiqueta: 'Tope de ingresos de la pregunta 1 (UVT)', tipo: 'entero', min: 1 },
    { ruta: 'anioContratoMin', grupo: 'Parámetros anuales', etiqueta: 'Año del contrato: desde', tipo: 'anio' },
    { ruta: 'anioContratoMax', grupo: 'Parámetros anuales', etiqueta: 'Año del contrato: hasta', tipo: 'anio' },
    { ruta: 'limiteIvaUvt', grupo: 'Parámetros anuales', etiqueta: 'Límite de cuantía para IVA (UVT)', tipo: 'entero', min: 1 },
    { ruta: 'deducciones.dependientesPorcentaje', grupo: 'Topes de deducciones', etiqueta: 'Dependientes: porcentaje del ingreso (%)', tipo: 'porcentaje' },
    { ruta: 'deducciones.dependientesMaxUvtMes', grupo: 'Topes de deducciones', etiqueta: 'Dependientes: tope mensual (UVT)', tipo: 'decimal', min: 0 },
    { ruta: 'deducciones.saludMaxUvtMes', grupo: 'Topes de deducciones', etiqueta: 'Salud no POS: tope mensual (UVT)', tipo: 'decimal', min: 0 },
    { ruta: 'deducciones.interesesMaxUvtMes', grupo: 'Topes de deducciones', etiqueta: 'Intereses de crédito hipotecario: tope mensual (UVT)', tipo: 'decimal', min: 0 },
    { ruta: 'correoRadicacion', grupo: 'Datos de operación', etiqueta: 'Correo de radicación', tipo: 'correo' },
    { ruta: 'creacionTercero.enlaceEnvio', grupo: 'Datos de operación', etiqueta: 'Enlace de envío de la creación de tercero', tipo: 'url' },
    { ruta: 'diasVigenciaDocumentos', grupo: 'Datos de operación', etiqueta: 'Días de vigencia del RUT y el RIT', tipo: 'entero', min: 1 },
    // Se edita desde la lista de códigos ARL (casilla «Se puede elegir»).
    { ruta: 'arlActivas', etiqueta: 'Códigos ARL que se pueden elegir', tipo: 'codigos', oculto: true },
  ];
  const PARAMETRO = Object.fromEntries(PARAMETROS.map((p) => [p.ruta, p]));

  // ─────────── Listas desplegables que el administrador puede cambiar ───────────

  // Parentescos que se sugieren al escribir el del dependiente (el Excel acepta texto libre).
  const PARENTESCOS = ['HIJO', 'HIJA', 'CÓNYUGE', 'COMPAÑERO PERMANENTE', 'COMPAÑERA PERMANENTE', 'PADRE', 'MADRE', 'HERMANO', 'HERMANA', 'OTRO DEPENDIENTE'];

  const texto = (id, etiqueta, extra) => Object.assign({ id, etiqueta, tipo: 'texto', requerido: true }, extra);
  const LISTAS = {
    bancos: { titulo: 'Bancos', uno: 'banco', clave: 'nombre', columnas: [
      texto('nombre', 'Nombre', { ancho: 'l' }),
      // Si se deja vacía se usa el nombre.
      texto('social', 'Razón social', { ancho: 'l', requerido: false, porDefecto: 'nombre' }),
      // No siempre es un número: «SIN CUENTA - EFECTIVO» lleva CJA.
      texto('codigo', 'Código'),
      { id: 'interno', etiqueta: 'Oculto', tipo: 'bool', ayuda: 'No se ofrece en la lista del formulario.' },
    ] },
    tiposCuenta: { titulo: 'Tipos de cuenta', uno: 'tipo de cuenta', clave: 'nombre', columnas: [
      texto('nombre', 'Nombre', { ancho: 'l' }), { id: 'codigo', etiqueta: 'Código', tipo: 'entero', requerido: true },
    ] },
    areas: { titulo: 'Áreas funcionales', uno: 'área', clave: 'nombre', columnas: [
      texto('nombre', 'Nombre', { ancho: 'l' }), { id: 'codigo', etiqueta: 'Código', tipo: 'entero', requerido: true },
    ] },
    rit: { titulo: 'Actividades RIT (ICA de Bogotá)', uno: 'actividad', clave: 'codigo', columnas: [
      { id: 'codigo', etiqueta: 'Código', tipo: 'entero', requerido: true },
      texto('descripcion', 'Descripción', { ancho: 'l' }),
      { id: 'tarifa', etiqueta: 'Tarifa (por mil)', tipo: 'decimal', requerido: true },
      { id: 'agrupacion', etiqueta: 'Agrupación', tipo: 'entero', requerido: false },
    ] },
    ciiu: { titulo: 'Actividades CIIU (RUT)', uno: 'actividad', clave: 'codigo', columnas: [
      { id: 'codigo', etiqueta: 'Código', tipo: 'digitos', requerido: true }, texto('descripcion', 'Descripción', { ancho: 'l' }),
    ] },
    arl: { titulo: 'Códigos de actividad ARL', uno: 'código', clave: 'codigo', nuevo: { enListaExcel: false }, columnas: [
      { id: 'codigo', etiqueta: 'Código', tipo: 'digitos', requerido: true }, texto('descripcion', 'Descripción', { ancho: 'l' }),
      // No es un dato de la fila: marca si el código está en CONFIG.arlActivas.
      { id: 'activa', etiqueta: 'Se puede elegir', tipo: 'bool', enConfig: 'arlActivas' },
    ] },
    parentescosSugeridos: { titulo: 'Parentescos sugeridos', uno: 'parentesco', clave: 'valor', simple: true, columnas: [
      texto('valor', 'Parentesco', { ancho: 'l' }),
    ] },
  };

  // ─────────── Utilidades ───────────

  const copia = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const esObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const limpio = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const redondo = (n) => Math.round(n * 1e6) / 1e6;

  function obtener(obj, ruta) {
    return String(ruta).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }

  function poner(obj, ruta, valor) {
    const partes = String(ruta).split('.');
    let o = obj;
    for (const k of partes.slice(0, -1)) {
      if (!esObjeto(o[k])) o[k] = {};
      o = o[k];
    }
    o[partes[partes.length - 1]] = valor;
  }

  /** true si la versión a es mayor que b ('1.10' > '1.9'): cada parte se compara como número. */
  function versionMayor(a, b) {
    const x = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
    const y = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return d > 0;
    }
    return false;
  }

  const esVersion = (v) => typeof v === 'string' && /^\d+(\.\d+){1,3}$/.test(v);

  /** La siguiente versión: sube la última parte ('1.2.15' → '1.2.16'). */
  function siguienteVersion(v) {
    const partes = String(v || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
    partes[partes.length - 1] += 1;
    return partes.join('.');
  }

  // ─────────── Parámetros: texto ↔ valor ───────────

  /** Texto que se muestra en el campo del parámetro. */
  function textoParametro(def, valor) {
    if (valor == null) return '';
    if (def.tipo === 'porcentaje') return String(redondo(Number(valor) * 100)).replace('.', ',');
    if (def.tipo === 'decimal') return String(valor).replace('.', ',');
    if (def.tipo === 'codigos') return (Array.isArray(valor) ? valor : []).join(', ');
    return String(valor);
  }

  const numeroDe = (t) => {
    const s = limpio(t).replace(/\s/g, '').replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  };

  /** { valor } si el texto sirve para ese parámetro; si no, { error }. */
  function interpretarParametro(def, entrada) {
    const t = limpio(entrada);
    if (def.tipo === 'codigos') {
      const lista = Array.isArray(entrada) ? entrada.map(String) : t.split(/[\s,;]+/).filter(Boolean);
      if (lista.some((c) => !/^\d+$/.test(c))) return { error: 'Solo códigos con números.' };
      return { valor: Array.from(new Set(lista)) };
    }
    if (!t) return { error: 'Escribe un valor.' };
    switch (def.tipo) {
      case 'entero': {
        // 52.374 y 52374 son el mismo valor: el punto es separador de miles.
        const s = t.replace(/[.\s]/g, '');
        if (!/^\d+$/.test(s)) return { error: 'Escribe un número entero, sin decimales.' };
        const n = Number(s);
        if (def.min != null && n < def.min) return { error: 'Debe ser ' + def.min + ' o más.' };
        return { valor: n };
      }
      case 'anio': {
        if (!/^\d{4}$/.test(t) || Number(t) < 2000 || Number(t) > 2100) return { error: 'Escribe un año de cuatro cifras.' };
        return { valor: Number(t) };
      }
      case 'decimal': {
        const n = numeroDe(t);
        if (!Number.isFinite(n)) return { error: 'Escribe un número (los decimales con coma).' };
        if (def.min != null && n < def.min) return { error: 'Debe ser ' + def.min + ' o más.' };
        return { valor: n };
      }
      case 'porcentaje': {
        const n = numeroDe(t.replace('%', ''));
        if (!Number.isFinite(n) || n < 0 || n > 100) return { error: 'Escribe un porcentaje entre 0 y 100.' };
        return { valor: redondo(n / 100) };
      }
      case 'correo':
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? { valor: t } : { error: 'Escribe un correo válido.' };
      case 'url':
        return /^https:\/\/\S+$/i.test(t) ? { valor: t } : { error: 'Escribe un enlace que empiece por https://' };
      default:
        return { valor: t };
    }
  }

  /** Errores de un conjunto { ruta: valor } ya interpretado: { ruta: mensaje }. */
  function validarParametros(config) {
    const errores = {};
    for (const def of PARAMETROS) {
      if (!(def.ruta in config)) continue;
      const r = interpretarParametro(def, def.tipo === 'codigos' ? config[def.ruta] : textoParametro(def, config[def.ruta]));
      if (r.error) errores[def.ruta] = r.error;
    }
    if (!errores.anioContratoMin && !errores.anioContratoMax && config.anioContratoMin > config.anioContratoMax) {
      errores.anioContratoMax = 'No puede ser menor que el año «desde».';
    }
    return errores;
  }

  // ─────────── Listas: filas ↔ catálogo ───────────

  /** Filas editables de una lista (copias): las listas simples (textos) se editan como { valor }. */
  function aFilas(nombre, lista) {
    const def = LISTAS[nombre];
    return (Array.isArray(lista) ? lista : []).map((x) => (def.simple ? { valor: String(x) } : Object.assign({}, x)));
  }

  /** Valor de una celda a partir de lo escrito; si no es un número válido se deja el texto (validarLista lo señala). */
  function interpretarCelda(col, entrada) {
    if (col.tipo === 'bool') return entrada === true;
    const t = limpio(entrada);
    if (col.tipo === 'entero' || col.tipo === 'decimal') {
      if (!t) return col.requerido ? '' : null;
      const n = col.tipo === 'entero' ? (/^\d+$/.test(t) ? Number(t) : NaN) : numeroDe(t);
      return Number.isFinite(n) && n >= 0 ? n : t;
    }
    return t;
  }

  const textoCelda = (col, valor) => (valor == null ? '' : col.tipo === 'decimal' && typeof valor === 'number' ? String(valor).replace('.', ',') : String(valor));

  /**
   * Mensajes de lo que impide publicar una lista (vacío = está bien). originales: la lista de la que se partió;
   * sus filas sin tocar no se revisan (el Excel trae un par de códigos repetidos) y solo se exige a lo nuevo.
   */
  function validarLista(nombre, filas, originales) {
    const def = LISTAS[nombre];
    const errores = [];
    const vistos = new Map();
    const intactas = new Set((originales || []).map((x) => JSON.stringify(x)));
    const actuales = deFilas(nombre, filas);
    if (!filas.length) errores.push('La lista no puede quedar vacía.');
    filas.forEach((fila, i) => {
      const nombreFila = limpio(fila[def.clave]) || 'Opción ' + (i + 1);
      const intacta = intactas.has(JSON.stringify(actuales[i]));
      const k = limpio(fila[def.clave]).toLocaleUpperCase('es-CO');
      if (k) {
        if (vistos.has(k) && !(intacta && vistos.get(k))) errores.push(nombreFila + ': está repetido.');
        vistos.set(k, vistos.has(k) ? vistos.get(k) && intacta : intacta);
      }
      if (intacta) return;
      for (const col of def.columnas) {
        if (col.enConfig || col.tipo === 'bool') continue;
        const v = fila[col.id];
        const vacio = v == null || limpio(v) === '';
        if (vacio) {
          if (col.requerido && !col.porDefecto) errores.push(nombreFila + ': falta «' + col.etiqueta + '».');
        } else if ((col.tipo === 'entero' || col.tipo === 'decimal') && typeof v !== 'number') {
          errores.push(nombreFila + ': «' + col.etiqueta + '» debe ser un número.');
        } else if (col.tipo === 'digitos' && !/^\d+$/.test(String(v))) {
          errores.push(nombreFila + ': «' + col.etiqueta + '» solo lleva números.');
        }
      }
    });
    return Array.from(new Set(errores));
  }

  /** La lista como va en CATALOGOS, a partir de sus filas editadas. */
  function deFilas(nombre, filas) {
    const def = LISTAS[nombre];
    return filas.map((fila) => {
      if (def.simple) return String(fila.valor == null ? '' : fila.valor);
      const r = Object.assign({}, fila);
      for (const col of def.columnas) {
        if (col.enConfig) { delete r[col.id]; continue; }
        // Los textos no se retocan aquí (se limpian al escribirlos): una fila sin editar queda idéntica a la original.
        if (col.tipo === 'bool') r[col.id] = fila[col.id] === true;
        if (col.porDefecto && !r[col.id]) r[col.id] = r[col.porDefecto];
      }
      return r;
    });
  }

  // ─────────── Bloque del archivo ───────────

  /** Ajustes válidos a partir de lo leído (lo que no se reconoce se descarta), o null si no queda nada. */
  function normalizar(v) {
    if (!esObjeto(v)) return null;
    const r = {};
    if (esVersion(v.version)) r.version = v.version;
    if (typeof v.fecha === 'string' && !Number.isNaN(Date.parse(v.fecha))) r.fecha = v.fecha;
    if (typeof v.notas === 'string' && v.notas.trim()) r.notas = v.notas.trim().slice(0, 500);
    if (esObjeto(v.clave) && /^[0-9a-f]{16,64}$/.test(String(v.clave.sal)) && /^[0-9a-f]{64}$/.test(String(v.clave.hash))) {
      r.clave = { sal: v.clave.sal, hash: v.clave.hash };
    }
    const config = {};
    for (const [ruta, valor] of Object.entries(esObjeto(v.config) ? v.config : {})) {
      const def = PARAMETRO[ruta];
      if (!def) continue;
      const leido = interpretarParametro(def, def.tipo === 'codigos' ? valor : textoParametro(def, valor));
      if (!leido.error) config[ruta] = leido.valor;
    }
    if (Object.keys(config).length) r.config = config;
    const catalogos = {};
    for (const [nombre, lista] of Object.entries(esObjeto(v.catalogos) ? v.catalogos : {})) {
      if (!LISTAS[nombre] || !Array.isArray(lista)) continue;
      const def = LISTAS[nombre];
      // Aquí solo la forma: quien arma el bloque (admin.js) ya revisó el contenido con validarLista.
      const conClave = (x) => (def.simple ? typeof x === 'string' && limpio(x) !== '' : esObjeto(x) && limpio(x[def.clave]) !== '');
      if (lista.length && lista.every(conClave)) catalogos[nombre] = copia(lista);
    }
    if (Object.keys(catalogos).length) r.catalogos = catalogos;
    return Object.keys(r).length ? r : null;
  }

  function deJson(contenido) {
    const t = String(contenido || '').trim();
    if (!t) return null;
    try { return normalizar(JSON.parse(t)); } catch (e) { return null; }
  }

  /** Ajustes del archivo abierto, o null. */
  function leerEmbebido(doc) {
    const d = doc || root.document;
    const el = d && d.getElementById ? d.getElementById(ID_BLOQUE) : null;
    return el ? deJson(el.textContent) : null;
  }

  /** Ajustes que trae el texto de un formulario, o null. */
  function leerDeTexto(html) {
    const m = RE_BLOQUE.exec(String(html || ''));
    return m ? deJson(m[2]) : null;
  }

  const tieneBloque = (html) => RE_BLOQUE.test(String(html || ''));

  /** Versión de un formulario a partir de su texto: la de su marca o, si es mayor, la de sus ajustes ('' si no tiene marca). */
  function versionDeTexto(html) {
    const m = /Formulario 13-IF-016 · versión (\d+(?:\.\d+)+)/.exec(String(html || '').slice(0, 2000));
    return m ? versionEfectiva(m[1], leerDeTexto(html)) : '';
  }

  // JSON seguro dentro de un script: '<' y los separadores de línea de Unicode van escapados.
  const BARRA = String.fromCharCode(92);
  function jsonSeguro(datos) {
    let t = JSON.stringify(datos);
    for (const c of [0x3c, 0x2028, 0x2029]) t = t.split(String.fromCharCode(c)).join(BARRA + 'u' + c.toString(16).padStart(4, '0'));
    return t;
  }

  /** El HTML con esos ajustes dentro (null = sin ajustes: valores de fábrica). */
  function html(base, ajustes) {
    const b = String(base || '');
    if (!RE_BLOQUE.test(b)) {
      const e = new Error('Esta versión del formulario no admite ajustes del administrador.');
      e.codigo = 'SIN_BLOQUE';
      throw e;
    }
    const limpios = normalizar(ajustes);
    return b.replace(RE_BLOQUE, (todo, apertura, contenido, cierre) => apertura + (limpios ? jsonSeguro(limpios) : '') + cierre);
  }

  /** El HTML con la marca de versión al comienzo (la que reconoce el botón «Actualizar» de los formularios). */
  function conMarca(base, version, fecha) {
    const marca = '<!-- Formulario 13-IF-016 · versión ' + version + ' · generado ' + fecha + ' desde el administrador · archivo autocontenido, no editar a mano -->\n';
    const t = String(base || '');
    const resto = t.slice(0, 2000).replace(RE_MARCA, '') + t.slice(2000);
    return /^\s*<!doctype[^>]*>/i.test(resto) ? resto.replace(/^\s*<!doctype[^>]*>\s*/i, (m) => m.trimEnd() + '\n' + marca) : marca + resto;
  }

  // ─────────── Aplicar ───────────

  /** Valores actuales de todo lo editable: { config: { ruta: valor }, catalogos: { lista: [...] } } (copias). */
  function foto(config, catalogos) {
    const r = { config: {}, catalogos: {} };
    for (const def of PARAMETROS) r.config[def.ruta] = copia(obtener(config, def.ruta));
    for (const nombre of Object.keys(LISTAS)) r.catalogos[nombre] = copia(catalogos[nombre] || []);
    return r;
  }

  /** Pone los ajustes sobre CONFIG y CATALOGOS. */
  function aplicar(ajustes, config, catalogos) {
    const a = normalizar(ajustes);
    if (!a) return;
    for (const [ruta, valor] of Object.entries(a.config || {})) poner(config, ruta, copia(valor));
    for (const [nombre, lista] of Object.entries(a.catalogos || {})) catalogos[nombre] = copia(lista);
  }

  /** Lo que cambia en `valores` frente a `referencia` (los dos con la forma de foto()). */
  function diferencias(valores, referencia) {
    const r = { config: {}, catalogos: {} };
    for (const [ruta, valor] of Object.entries(valores.config || {})) {
      if (PARAMETRO[ruta] && !igual(valor, referencia.config[ruta])) r.config[ruta] = copia(valor);
    }
    for (const [nombre, lista] of Object.entries(valores.catalogos || {})) {
      if (LISTAS[nombre] && !igual(lista, referencia.catalogos[nombre])) r.catalogos[nombre] = copia(lista);
    }
    return r;
  }

  const estado = { fabrica: null, ajustes: null };

  /** Al cargar la página: guarda los valores de fábrica y aplica los ajustes del archivo. */
  function iniciar(doc) {
    const config = root.CONFIG;
    const catalogos = root.CATALOGOS;
    if (!config || !catalogos) return null;
    if (!Array.isArray(catalogos.parentescosSugeridos)) catalogos.parentescosSugeridos = PARENTESCOS.slice();
    estado.fabrica = foto(config, catalogos);
    estado.ajustes = leerEmbebido(doc);
    if (estado.ajustes) aplicar(estado.ajustes, config, catalogos);
    return estado.ajustes;
  }

  /** La versión que vale: la del bloque si es mayor que la del código. */
  function versionEfectiva(versionCodigo, ajustes) {
    const a = ajustes === undefined ? estado.ajustes : ajustes;
    return a && a.version && versionMayor(a.version, versionCodigo) ? a.version : versionCodigo;
  }

  const Ajustes = {
    ID_BLOQUE, PARAMETROS, LISTAS, PARENTESCOS,
    obtener, poner, versionMayor, esVersion, siguienteVersion, versionEfectiva,
    textoParametro, interpretarParametro, validarParametros,
    aFilas, deFilas, interpretarCelda, textoCelda, validarLista,
    normalizar, leerEmbebido, leerDeTexto, tieneBloque, versionDeTexto, html, conMarca,
    foto, aplicar, diferencias, iniciar,
    /** Ajustes del archivo abierto (o null). */
    actual: () => estado.ajustes,
    /** Valores del código, antes de los ajustes. */
    fabrica: () => estado.fabrica,
  };
  root.Ajustes = Ajustes;
  if (typeof module !== 'undefined' && module.exports) module.exports = Ajustes;
  else if (root.document) iniciar(root.document);
})(typeof window !== 'undefined' ? window : globalThis);
