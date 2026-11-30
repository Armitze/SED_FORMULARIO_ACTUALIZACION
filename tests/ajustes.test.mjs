// Pruebas de window.Ajustes (src/js/ajustes.js): los cambios del administrador sobre CONFIG y CATALOGOS.
//
//   node --test tests/ajustes.test.mjs
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

globalThis.window = globalThis;
require(path.join(RAIZ, 'src/js/catalogos.js'));
require(path.join(RAIZ, 'src/js/config.js'));
const A = require(path.join(RAIZ, 'src/js/ajustes.js'));
const Firma = require(path.join(RAIZ, 'src/js/firma.js'));
const Guardado = require(path.join(RAIZ, 'src/js/guardado.js'));
const { CATALOGOS, CONFIG } = globalThis;

const copia = (v) => JSON.parse(JSON.stringify(v));
const BASE = '<!DOCTYPE html>\n<!-- Formulario 13-IF-016 · versión 1.2.15 · construido antes -->\n<html><body>' +
  '<script type="application/json" id="datos-formulario"></script><script type="application/json" id="ajustes-admin"></script>' +
  '<script>window.x = "$&";</script></body></html>';
const CLAVE = { sal: 'ab'.repeat(16), hash: Firma.sha256('ficticia') };
const def = (ruta) => A.PARAMETROS.find((p) => p.ruta === ruta);

describe('parámetros', () => {
  test('cada parámetro editable existe en CONFIG y su valor de fábrica es válido', () => {
    const foto = A.foto(CONFIG, CATALOGOS);
    for (const p of A.PARAMETROS) assert.notEqual(foto.config[p.ruta], undefined, p.ruta);
    assert.deepEqual(A.validarParametros(foto.config), {});
  });

  test('texto ↔ valor', () => {
    assert.deepEqual(A.interpretarParametro(def('uvt'), '54.000'), { valor: 54000 });
    assert.deepEqual(A.interpretarParametro(def('uvt'), ' 54000 '), { valor: 54000 });
    assert.ok(A.interpretarParametro(def('uvt'), '54000,5').error);
    assert.ok(A.interpretarParametro(def('uvt'), '0').error);
    assert.ok(A.interpretarParametro(def('uvt'), '').error);
    assert.deepEqual(A.interpretarParametro(def('uvtAnio'), '2027'), { valor: 2027 });
    assert.ok(A.interpretarParametro(def('uvtAnio'), '27').error);
    assert.equal(A.textoParametro(def('deducciones.dependientesPorcentaje'), 0.1), '10');
    assert.deepEqual(A.interpretarParametro(def('deducciones.dependientesPorcentaje'), '12,5 %'), { valor: 0.125 });
    assert.deepEqual(A.interpretarParametro(def('deducciones.saludMaxUvtMes'), '16,5'), { valor: 16.5 });
    assert.ok(A.interpretarParametro(def('correoRadicacion'), 'sin-arroba').error);
    assert.ok(A.interpretarParametro(def('creacionTercero.enlaceEnvio'), 'http://inseguro.example').error);
    assert.deepEqual(A.interpretarParametro(def('arlActivas'), ['1', '2', '1']), { valor: ['1', '2'] });
    assert.ok(A.interpretarParametro(def('arlActivas'), ['1x']).error);
  });

  test('el año «hasta» del contrato no puede ser menor que el «desde»', () => {
    const foto = A.foto(CONFIG, CATALOGOS);
    assert.match(A.validarParametros({ ...foto.config, anioContratoMin: 2027, anioContratoMax: 2026 }).anioContratoMax, /menor/);
  });
});

describe('listas', () => {
  test('las listas de fábrica pasan intactas por las filas editables', () => {
    const cat = { ...CATALOGOS, parentescosSugeridos: A.PARENTESCOS };
    for (const nombre of Object.keys(A.LISTAS)) {
      assert.ok(Array.isArray(cat[nombre]) && cat[nombre].length, nombre);
      assert.deepEqual(A.deFilas(nombre, A.aFilas(nombre, cat[nombre])), cat[nombre], nombre);
    }
  });

  test('validarLista: faltantes, números y repetidos', () => {
    const filas = A.aFilas('bancos', CATALOGOS.bancos.slice(0, 2));
    assert.deepEqual(A.validarLista('bancos', filas), []);
    filas.push({ nombre: 'Banco Ficticio', social: '', codigo: '999', interno: false });
    assert.deepEqual(A.validarLista('bancos', filas), [], 'la razón social es opcional');
    assert.equal(A.deFilas('bancos', filas)[2].social, 'Banco Ficticio', 'sin razón social se usa el nombre');
    filas.push({ nombre: 'banco ficticio', social: '', codigo: '998', interno: false });
    assert.deepEqual(A.validarLista('bancos', filas), ['banco ficticio: está repetido.']);
    assert.deepEqual(A.validarLista('ciiu', [{ codigo: '69x', descripcion: 'X' }]), ['69x: «Código» solo lleva números.']);
    // Lo que ya venía en la lista no se revisa: el Excel trae códigos repetidos y un banco con código de letras.
    for (const nombre of Object.keys(A.LISTAS)) {
      const original = nombre === 'parentescosSugeridos' ? A.PARENTESCOS : CATALOGOS[nombre];
      assert.deepEqual(A.validarLista(nombre, A.aFilas(nombre, original), original), [], nombre);
    }
    const rit = A.aFilas('rit', CATALOGOS.rit);
    rit.unshift({ codigo: 8551, agrupacion: null, descripcion: 'Otra', tarifa: 9.66 });
    assert.deepEqual(A.validarLista('rit', rit, CATALOGOS.rit), ['8551: está repetido.'], 'repetir un código existente sí se señala');
    assert.deepEqual(A.validarLista('areas', [{ nombre: '', codigo: '' }]), ['Opción 1: falta «Nombre».', 'Opción 1: falta «Código».']);
    assert.deepEqual(A.validarLista('rit', [{ codigo: 1, descripcion: 'X', tarifa: A.interpretarCelda({ tipo: 'decimal' }, 'nueve'), agrupacion: null }]),
      ['1: «Tarifa (por mil)» debe ser un número.']);
    assert.deepEqual(A.validarLista('tiposCuenta', []), ['La lista no puede quedar vacía.']);
  });

  test('interpretarCelda', () => {
    const col = (id) => A.LISTAS.rit.columnas.find((c) => c.id === id);
    assert.equal(A.interpretarCelda(col('codigo'), ' 69201 '), 69201);
    assert.equal(A.interpretarCelda(col('tarifa'), '9,66'), 9.66);
    assert.equal(A.interpretarCelda(col('agrupacion'), ''), null);
    assert.equal(A.interpretarCelda(col('descripcion'), '  Actividades   jurídicas '), 'Actividades jurídicas');
    assert.equal(A.textoCelda(col('tarifa'), 9.66), '9,66');
  });
});

describe('bloque del archivo', () => {
  const ajustes = {
    version: '1.2.16', fecha: '2026-12-01T15:00:00.000Z', notas: 'UVT 2027', clave: CLAVE,
    config: { uvt: 54000, uvtAnio: 2027, 'deducciones.saludMaxUvtMes': 20, arlActivas: ['1464901'], inventado: 1, anioGravable: 'x' },
    catalogos: { tiposCuenta: [{ nombre: 'Ahorros', codigo: 2 }, { nombre: 'Billetera </script>', codigo: 9 }], bancos: [{ nombre: '' }], otra: [] },
  };

  test('normalizar descarta lo que no reconoce o no es válido', () => {
    const n = A.normalizar(ajustes);
    assert.deepEqual(Object.keys(n.config).sort(), ['arlActivas', 'deducciones.saludMaxUvtMes', 'uvt', 'uvtAnio']);
    assert.deepEqual(Object.keys(n.catalogos), ['tiposCuenta']);
    assert.equal(A.normalizar({}), null);
    assert.equal(A.normalizar('x'), null);
    assert.equal(A.normalizar({ clave: { sal: 'zz', hash: 'corta' } }), null);
  });

  test('va y vuelve dentro del HTML, sin tocar los datos del contratista', () => {
    const conDatos = Guardado.html({ id: 'f1', s: { nit: '52345678' } }, BASE);
    const html = A.html(conDatos, ajustes);
    assert.deepEqual(A.leerDeTexto(html), A.normalizar(ajustes));
    assert.equal(Guardado.leerDeTexto(html).s.nit, '52345678');
    assert.equal((html.match(/<\/script>/g) || []).length, 3, 'el texto con </script> va escapado');
    assert.ok(html.includes('window.x = "$&";'));
    assert.equal(A.leerDeTexto(A.html(html, null)), null, 'null devuelve los valores de fábrica');
    assert.throws(() => A.html('<html></html>', ajustes), /no admite ajustes/);
  });

  test('conMarca: el formulario generado se reconoce como actualización', () => {
    const html = A.conMarca(A.html(BASE, ajustes), '1.2.16', '2026-12-01T15:00:00.000Z');
    assert.ok(Guardado.esFormulario(html));
    assert.equal((html.match(/Formulario 13-IF-016 · versión/g) || []).length, 1, 'reemplaza la marca anterior');
    assert.match(html, /^<!DOCTYPE html>\n<!-- Formulario 13-IF-016 · versión 1\.2\.16 · generado /);
    assert.ok(Guardado.esFormulario(A.conMarca('<!DOCTYPE html>\n<html>' + BASE.split('<html>')[1], '2.0', 'hoy')), 'también sin marca previa');
  });

  test('aplicar y diferencias', () => {
    const config = copia(CONFIG);
    const catalogos = { ...CATALOGOS, parentescosSugeridos: A.PARENTESCOS.slice() };
    const fabrica = A.foto(config, catalogos);
    A.aplicar(ajustes, config, catalogos);
    assert.equal(config.uvt, 54000);
    assert.equal(config.deducciones.saludMaxUvtMes, 20);
    assert.equal(config.deducciones.interesesMaxUvtMes, CONFIG.deducciones.interesesMaxUvtMes, 'lo demás no cambia');
    assert.deepEqual(config.arlActivas, ['1464901']);
    assert.equal(catalogos.tiposCuenta.length, 2);
    assert.equal(catalogos.bancos, CATALOGOS.bancos);
    const dif = A.diferencias(A.foto(config, catalogos), fabrica);
    assert.deepEqual(dif, { config: A.normalizar(ajustes).config, catalogos: A.normalizar(ajustes).catalogos });
    assert.deepEqual(A.diferencias(fabrica, fabrica), { config: {}, catalogos: {} });
  });

  test('versiones', () => {
    assert.equal(A.siguienteVersion('1.2.15'), '1.2.16');
    assert.equal(A.siguienteVersion('1.9'), '1.10');
    assert.equal(A.versionEfectiva('1.2.15', { version: '1.2.16' }), '1.2.16');
    assert.equal(A.versionEfectiva('1.3.0', { version: '1.2.16' }), '1.3.0', 'una compilación posterior manda');
    assert.equal(A.versionEfectiva('1.2.15', null), '1.2.15');
    assert.ok(A.esVersion('1.2.16') && !A.esVersion('1.2.x') && !A.esVersion('16'));
  });

  test('iniciar: guarda los valores de fábrica y aplica el bloque del documento', () => {
    const antes = { CONFIG: globalThis.CONFIG, CATALOGOS: globalThis.CATALOGOS };
    globalThis.CONFIG = copia(CONFIG);
    globalThis.CATALOGOS = { ...CATALOGOS };
    try {
      const doc = { getElementById: (id) => (id === 'ajustes-admin' ? { textContent: JSON.stringify(ajustes) } : null) };
      assert.equal(A.iniciar(doc).version, '1.2.16');
      assert.equal(globalThis.CONFIG.uvt, 54000);
      assert.equal(A.fabrica().config.uvt, CONFIG.uvt);
      assert.deepEqual(globalThis.CATALOGOS.parentescosSugeridos, A.PARENTESCOS);
      assert.equal(A.actual().clave.hash, CLAVE.hash);
      assert.equal(A.versionEfectiva('1.2.15'), '1.2.16');
      assert.equal(A.iniciar({ getElementById: () => ({ textContent: '' }) }), null);
    } finally {
      Object.assign(globalThis, antes);
    }
  });
});

describe('versionDeTexto', () => {
  test('la de la marca o, si es mayor, la de los ajustes', () => {
    assert.equal(A.versionDeTexto(BASE), '1.2.15');
    assert.equal(A.versionDeTexto(A.html(BASE, { version: '1.2.16', clave: CLAVE })), '1.2.16');
    assert.equal(A.versionDeTexto(A.conMarca(A.html(BASE, { version: '1.2.16', clave: CLAVE }), '1.2.16', 'hoy')), '1.2.16');
    assert.equal(A.versionDeTexto('<!DOCTYPE html>\n<html></html>'), '', 'un archivo guardado desde el navegador no trae marca');
  });
});
