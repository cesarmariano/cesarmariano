/* Prospectos de pacientes: cotizaciones a pacientes de una obra social, pedidas por la obra social.
   Mismo modelo que los prospectos de la app de visitas médicas, vinculados además a una cuenta (la obra social).
   Se guardan en db.prospectos, con su historial en "registros". */
'use strict';

const MODALIDADES_PROS = ['Alquiler', 'Venta'];
const CONDICIONES_PAGO = ['A cargo de la obra social', 'Copago del paciente', 'Contado', 'Transferencia', 'Mensual por adelantado', 'Según convenio'];
const GARANTIAS = ['6 meses', '12 meses', '24 meses', 'Service incluido mientras dure el alquiler'];
const MEDIOS_SEG = ['WhatsApp', 'Llamada', 'Correo', 'Visita'];
const MOTIVOS_DESCARTE = ['La obra social no lo aprobó', 'Precio', 'Eligieron otra empresa', 'Ya no lo necesita', 'Sin respuesta'];
const ESTADO_PROS = { abierto: 'En curso', aprobado: 'Aprobado', descartado: 'No avanzó' };
const NOMBRE_REG_PROS = {
  cotizacion: 'Cotización', cotizacion_cambio: 'Cotización modificada', seguimiento: 'Contacto', aprobacion: 'Aprobado por la obra social',
  descarte: 'No avanzó', reapertura: 'Prospecto reabierto'
};

const prospectos = () => (db.prospectos || []).filter(p => !p.borrado);
const findProspecto = id => (db.prospectos || []).find(p => p.id === id && !p.borrado);
const prospectosDeCuenta = c => prospectos().filter(p => p.cuentaId === c.id);
const registrosPros = p => (p.registros || []).filter(r => !r.borrado)
  .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.actualizado || '').localeCompare(a.actualizado || ''));
const hayValor = v => v !== '' && v != null && !Number.isNaN(Number(v));
/* Margen de venta sobre el precio: (precio − costo) / precio × 100, con un decimal. */
const margenPros = p => (hayValor(p.cotPrecio) && hayValor(p.cotCosto) && Number(p.cotPrecio) > 0
  ? Math.round(((Number(p.cotPrecio) - Number(p.cotCosto)) / Number(p.cotPrecio)) * 1000) / 10 : '');
const margenTexto = m => (hayValor(m) ? `${Number(m).toLocaleString('es-AR')} %` : '');
const etiquetaPrecio = p => (p.modalidad === 'Alquiler' ? 'Cuota mensual de alquiler' : 'Precio de venta');
const nombreOS = p => (findCuenta(p.cuentaId) || {}).nombre || 'Obra social no indicada';
const contactoOS = p => { const c = findCuenta(p.cuentaId); return c ? contactosDe(c).find(x => x.id === p.contactoOS) : null; };
const resumenCotPros = p => [p.equipo, p.modalidad, hayValor(p.cotPrecio) ? fmtMonto(p.cotPrecio, p.cotMoneda) + (p.modalidad === 'Alquiler' ? ' por mes' : '') : '',
  p.cotCondiciones, p.cotGarantia && `garantía ${p.cotGarantia}`].filter(Boolean).join(' · ');

/* Avisos: seguimiento vencido o para hoy, cotización vencida. */
function avisosProspecto(p) {
  if (p.estado === 'descartado') return [{ cls: 'neutral', txt: 'No avanzó' }];
  if (p.estado === 'aprobado') return [{ cls: '', txt: `Aprobado${p.aprobadoFecha ? ' el ' + fmtFecha(p.aprobadoFecha) : ''}` }];
  const h = hoy(), out = [];
  if (p.proximoSeguimiento) {
    if (p.proximoSeguimiento < h) out.push({ cls: 'late', txt: `Seguimiento vencido (${fmtFecha(p.proximoSeguimiento)})` });
    else if (p.proximoSeguimiento === h) out.push({ cls: 'warn', txt: 'Seguimiento hoy' });
    else out.push({ cls: 'info', txt: `Seguimiento: ${fmtFecha(p.proximoSeguimiento)}` });
  }
  if (p.cotValidez && p.cotValidez < h) out.push({ cls: 'warn', txt: 'Cotización vencida' });
  return out;
}

/* ---------- Pestañas Instituciones | Prospectos (en la sección Cuentas) ---------- */
let vistaCuentas = 'instituciones';
try { if (localStorage.getItem('alveon-b2b-vista-cuentas') === 'prospectos') vistaCuentas = 'prospectos'; } catch (_) { /* sin almacenamiento */ }

function pestanasCuentas() {
  const nInst = cuentas().length;
  const nPros = prospectos().filter(p => p.estado === 'abierto').length;
  return `<div class="segmented pestanas" role="tablist">
    <button data-vista="instituciones" class="${vistaCuentas !== 'prospectos' ? 'on' : ''}">Instituciones (${nInst})</button>
    <button data-vista="prospectos" class="${vistaCuentas === 'prospectos' ? 'on' : ''}">Prospectos (${nPros})</button>
  </div>`;
}
function conectarPestanasCuentas() {
  view.querySelectorAll('[data-vista]').forEach(b => (b.onclick = () => {
    vistaCuentas = b.dataset.vista;
    try { localStorage.setItem('alveon-b2b-vista-cuentas', vistaCuentas); } catch (_) { /* sin almacenamiento */ }
    renderCuentas('cuenta');
  }));
}

/* ---------- Lista de prospectos ---------- */
const estadoPros = { filtro: '', estado: 'abierto', cuentaId: '' };

function renderProspectos() {
  seccion = 'cuentas';
  setHeader('Prospectos de pacientes', null);
  const todos = prospectos();
  const q = estadoPros.filtro.trim().toLowerCase();
  const lista = todos
    .filter(p => p.estado === estadoPros.estado && (!estadoPros.cuentaId || p.cuentaId === estadoPros.cuentaId))
    .filter(p => !q || [p.nombre, p.dni, p.afiliado, p.ciudad, p.equipo, p.pedido, nombreOS(p)].join(' ').toLowerCase().includes(q))
    // Primero los seguimientos más próximos (o vencidos); sin fecha, al final por cotización más reciente.
    .sort((a, b) => (a.proximoSeguimiento || '9999').localeCompare(b.proximoSeguimiento || '9999')
      || String(b.cotFecha || '').localeCompare(String(a.cotFecha || '')) || a.nombre.localeCompare(b.nombre, 'es'));
  const abiertos = todos.filter(p => p.estado === 'abierto');
  const vencidos = abiertos.filter(p => p.proximoSeguimiento && p.proximoSeguimiento <= hoy()).length;
  const conOS = unicos(todos.map(p => p.cuentaId)).map(id => findCuenta(id)).filter(Boolean).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  view.innerHTML = `
    ${bannerInstalar()}
    ${pestanasCuentas()}
    <div class="actions">
      <button class="btn primary" id="btn-nuevo-pros">+ Nuevo prospecto</button>
    </div>
    ${todos.length ? `
      <input class="search" id="buscar" type="search" placeholder="Buscar paciente, DNI, obra social o equipo" value="${esc(estadoPros.filtro)}">
      <div class="chips scroll">
        ${Object.entries(ESTADO_PROS).map(([k, l]) => `<button class="chip ${estadoPros.estado === k ? 'on' : ''}" data-estado="${k}">${l} (${todos.filter(p => p.estado === k).length})</button>`).join('')}
      </div>
      ${conOS.length > 1 ? `<select class="field compact" id="f-os" aria-label="Obra social"><option value="">Todas las obras sociales</option>
        ${conOS.map(c => `<option value="${c.id}" ${c.id === estadoPros.cuentaId ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>` : ''}
      <div class="summary"><span>${abiertos.length} en curso</span><span>${vencidos} seguimiento(s) para hoy o vencido(s)</span></div>
      <div id="lista">${lista.map(p => itemProspecto(p)).join('') || '<div class="empty">Sin resultados.</div>'}</div>
    ` : `<div class="empty">Todavía no hay prospectos.<br>Cargue aquí las cotizaciones para pacientes que le pide una obra social, con <b>+ Nuevo prospecto</b>.</div>`}`;

  conectarPestanasCuentas(); conectarInstalar();
  $('#btn-nuevo-pros').onclick = () => renderFormProspecto(null, null, renderProspectos);
  view.querySelectorAll('[data-estado]').forEach(b => (b.onclick = () => { estadoPros.estado = b.dataset.estado; renderProspectos(); }));
  if ($('#f-os')) $('#f-os').onchange = e => { estadoPros.cuentaId = e.target.value; renderProspectos(); };
  const b = $('#buscar');
  if (b) b.oninput = () => {
    estadoPros.filtro = b.value;
    const pos = b.selectionStart; renderProspectos();
    const nb = $('#buscar'); nb.focus(); nb.setSelectionRange(pos, pos);
  };
  view.querySelectorAll('[data-pros]').forEach(el => (el.onclick = () => renderProspecto(el.dataset.pros, renderProspectos)));
}

function itemProspecto(p, sinOS) {
  const sub = [p.equipo, p.modalidad, sinOS ? '' : nombreOS(p)].filter(Boolean).join(' · ');
  const m = margenPros(p);
  return `
    <button class="doc-item" data-pros="${p.id}">
      <div class="info">
        <div class="name">${esc(p.nombre)}</div>
        <div class="sub">${esc(sub)}</div>
        <div class="pills">
          ${p.cotFecha ? `<span class="pill info">Cotizado ${fmtFecha(p.cotFecha)}</span>` : ''}
          ${hayValor(m) ? `<span class="pill ${m < 0 ? 'late' : 'neutral'}">Margen ${esc(margenTexto(m))}</span>` : ''}
          ${avisosProspecto(p).map(x => `<span class="pill ${x.cls}">${esc(x.txt)}</span>`).join('')}
        </div>
      </div>
      <div class="count"><b class="precio">${hayValor(p.cotPrecio) ? esc(fmtMonto(p.cotPrecio, p.cotMoneda)) : '—'}</b>
        <small>${p.modalidad === 'Alquiler' ? 'por mes' : 'cotizado'}</small></div>
    </button>`;
}

/* ---------- Alta y edición ---------- */
function camposProspecto(soloCot) {
  const os = cuentas().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const cot = [
    { k: 'cotFecha', l: 'Fecha de la cotización', t: 'date', req: true, def: hoy() },
    { k: 'cotMoneda', l: 'Moneda', t: 'choice', req: true, ops: MONEDAS, def: 'ARS' },
    { k: 'cotPrecio', l: 'Precio', t: 'number', hint: 'En alquiler, la cuota mensual; en venta, el precio total.' },
    { k: 'cotCosto', l: 'Costo (uso interno)', t: 'number', hint: 'En la misma moneda. El margen se calcula solo: (precio − costo) ÷ precio.' },
    { k: 'cotCondiciones', l: 'Condiciones de pago', t: 'text', sug: CONDICIONES_PAGO },
    { k: 'cotGarantia', l: 'Garantía', t: 'text', sug: GARANTIAS },
    { k: 'cotValidez', l: 'Cotización válida hasta', t: 'date', hint: 'Si no la indica, se proponen 15 días.' }
  ];
  if (soloCot) return [['Cotización', cot]];
  return [
    ['Obra social que pide la cotización', [
      { k: 'cuentaId', l: 'Obra social o prepaga', t: 'select', req: true, ops: os.map(c => [c.id, c.nombre + (c.tipo ? ` (${c.tipo})` : '')]) },
      { k: 'contactoOS', l: 'Quién la pidió en la obra social', t: 'select', ops: [] },
      { k: 'pedido', l: 'N.º de pedido, expediente o autorización', t: 'text' }
    ]],
    ['Datos del paciente', [
      { k: 'nombre', l: 'Nombre y apellido', t: 'text', req: true },
      { k: 'dni', l: 'DNI', t: 'text' },
      { k: 'afiliado', l: 'N.º de afiliado', t: 'text' },
      { k: 'telefono', l: 'Celular (WhatsApp)', t: 'tel' },
      { k: 'contactoNombre', l: 'Familiar o persona de contacto', t: 'text', hint: 'Por ejemplo: hija, esposo, cuidadora.' },
      { k: 'contactoTel', l: 'Celular del familiar o contacto', t: 'tel' },
      { k: 'provincia', l: 'Provincia', t: 'select', ops: PROVINCIAS },
      { k: 'ciudad', l: 'Ciudad o localidad', t: 'text', sugFn: () => unicos(prospectos().map(p => p.ciudad)) },
      { k: 'diagnostico', l: 'Diagnóstico', t: 'text' },
      { k: 'medico', l: 'Médico que lo indicó', t: 'text', sugFn: () => unicos(prospectos().map(p => p.medico)) }
    ]],
    ['Equipo cotizado', [
      { k: 'equipo', l: 'Equipo o servicio', t: 'text', req: true, sugFn: () => unicos([...productos(), ...prospectos().map(p => p.equipo)]) },
      { k: 'modalidad', l: 'Modalidad', t: 'choice', req: true, ops: MODALIDADES_PROS, def: 'Alquiler' },
      { k: 'marca', l: 'Marca', t: 'text', sugFn: () => unicos(prospectos().map(p => p.marca)) },
      { k: 'modelo', l: 'Modelo', t: 'text', sugFn: () => unicos(prospectos().map(p => p.modelo)) }
    ]],
    ['Cotización', cot],
    ['Seguimiento', [
      { k: 'proximoSeguimiento', l: 'Próximo contacto', t: 'date', hint: 'Aparece en la agenda como recordatorio.' },
      { k: 'notas', l: 'Notas', t: 'textarea', ph: 'Qué pidió la obra social, requisitos, dudas, con quién habló.' }
    ]]
  ];
}

function renderFormProspecto(id, cuentaId, volver, soloCot) {
  const p = id ? findProspecto(id) : null;
  volver = volver || (() => (p ? renderProspecto(p.id) : renderProspectos()));
  setHeader(soloCot ? 'Editar cotización' : p ? 'Editar prospecto' : 'Nuevo prospecto', volver);
  if (!p && !cuentas().length) {
    view.innerHTML = `<div class="empty">Primero cargue la obra social en <b>Cuentas</b>; el prospecto queda asociado a ella.</div>
      <button class="btn primary" id="ir-cuenta">+ Nueva cuenta</button>`;
    $('#ir-cuenta').onclick = () => { vistaCuentas = 'instituciones'; renderFormCuenta(null, 'cuenta'); };
    return;
  }
  const grupos = camposProspecto(soloCot);
  const campos = grupos.flatMap(g => g[1]);
  const val = p ? { ...p } : { cuentaId: cuentaId || '' };
  const valor = f => (val[f.k] !== undefined && val[f.k] !== '' ? val[f.k] : f.def);

  view.innerHTML = `
    ${p ? `<p class="hint">${esc(p.nombre)} · ${esc(nombreOS(p))}</p>` : ''}
    <form id="fpros" novalidate>
      ${grupos.map(([t, cs]) => `<div class="card"><h2>${t}</h2>${cs.map(f => campoHTML(f, valor(f), 'r')).join('')}
        ${t === 'Cotización' ? '<p class="hint" id="r-margen"></p>' : ''}
        ${t === 'Seguimiento' ? `<div class="chips" id="seg-rapido">${[[3, '3 días'], [7, '1 semana'], [15, '15 días']].map(([n, l]) =>
          `<button type="button" class="chip" data-dias="${n}">En ${l}</button>`).join('')}</div>` : ''}</div>`).join('')}
      <div class="wizard-nav">
        <button type="button" class="btn" id="cancelar">Cancelar</button>
        <button type="submit" class="btn primary">Guardar</button>
      </div>
    </form>`;
  conectarCampos(view);

  // Contactos de la obra social elegida.
  const selOS = $('#r-cuentaId'), selCont = $('#r-contactoOS');
  const pintarContactos = () => {
    if (!selOS || !selCont) return;
    const c = findCuenta(selOS.value);
    const conts = c ? contactosDe(c).sort(ordenContactos) : [];
    selCont.innerHTML = `<option value="">${c ? (conts.length ? 'Seleccione…' : 'La cuenta no tiene contactos cargados') : 'Elija primero la obra social'}</option>` +
      conts.map(x => `<option value="${x.id}" ${x.id === val.contactoOS ? 'selected' : ''}>${esc(x.nombre + (x.cargo ? ' – ' + x.cargo : ''))}</option>`).join('');
  };
  if (selOS) { selOS.onchange = () => { val.contactoOS = ''; pintarContactos(); }; pintarContactos(); }

  // Margen calculado en vivo.
  const pintarMargen = () => {
    const m = margenPros({ cotPrecio: $('#r-cotPrecio').value, cotCosto: $('#r-cotCosto').value });
    $('#r-margen').innerHTML = hayValor(m) ? `Margen de venta: <b class="${m < 0 ? 'negativo' : ''}">${esc(margenTexto(m))}</b>` : '';
  };
  $('#r-cotPrecio').oninput = pintarMargen; $('#r-cotCosto').oninput = pintarMargen; pintarMargen();

  if ($('#seg-rapido')) {
    $('[data-campo="r-proximoSeguimiento"]').appendChild($('#seg-rapido'));
    view.querySelectorAll('[data-dias]').forEach(b => (b.onclick = () => { $('#r-proximoSeguimiento').value = sumarDias(hoy(), Number(b.dataset.dias)); }));
  }
  $('#cancelar').onclick = volver;
  $('#fpros').onsubmit = e => {
    e.preventDefault();
    const v = leerCampos(campos, 'r');
    if (!v) return;
    if (!v.cotValidez && v.cotFecha && (!p || soloCot || !p.cotValidez)) v.cotValidez = sumarDias(v.cotFecha, 15);
    if (p) {
      const antes = resumenCotPros(p);
      Object.assign(p, v); tocar(p);
      if (resumenCotPros(p) !== antes) p.registros.push({ id: uid(), fecha: v.cotFecha || hoy(), tipo: 'cotizacion_cambio', descripcion: resumenCotPros(p), actualizado: ahora() });
      save(); toast(soloCot ? 'Cotización actualizada.' : 'Prospecto actualizado.'); volver();
      return;
    }
    const nuevo = { id: uid(), estado: 'abierto', ...v, registros: [], creado: ahora(), actualizado: ahora() };
    nuevo.registros.push({ id: uid(), fecha: v.cotFecha || hoy(), tipo: 'cotizacion', descripcion: resumenCotPros(nuevo), notas: v.notas || '', actualizado: ahora() });
    db.prospectos.push(nuevo); save();
    toast('Prospecto guardado.');
    renderProspecto(nuevo.id, volver);
  };
}

/* ---------- Ficha del prospecto ---------- */
function renderProspecto(id, volver) {
  const p = findProspecto(id);
  volver = volver || renderProspectos;
  if (!p) return volver();
  setHeader(p.nombre, volver);
  const volverFicha = () => renderProspecto(p.id, volver);
  const fila = (l, v) => `<div class="label">${l}</div><div class="value">${v || '—'}</div>`;
  const c = findCuenta(p.cuentaId);
  const x = contactoOS(p);
  const abierto = p.estado === 'abierto';
  const avisos = avisosProspecto(p);
  const m = margenPros(p);
  const btnWA = (tel, ref, txt) => (tel ? `<button class="btn small wa" data-wa-pros="${ref}">${txt}</button>` : '');

  view.innerHTML = `
    <div class="card">
      <div class="row-between"><div class="label">Prospecto de paciente</div><span class="pill ${p.estado === 'aprobado' ? '' : p.estado === 'descartado' ? 'neutral' : 'info'}">${ESTADO_PROS[p.estado]}</span></div>
      <h2 class="titulo-cuenta">${esc(p.nombre)}</h2>
      <div class="value">${esc([p.equipo, p.modalidad].filter(Boolean).join(' · '))}</div>
      ${avisos.length ? `<div class="pills mb">${avisos.map(a => `<span class="pill ${a.cls}">${esc(a.txt)}</span>`).join('')}</div>` : ''}
      <div class="actions mt0">
        ${abierto ? '<button class="btn primary" id="btn-aprobar">Aprobado por la obra social</button><button class="btn" id="btn-descartar">No avanzó</button>'
          : '<button class="btn" id="btn-reabrir">Reabrir prospecto</button>'}
      </div>
    </div>

    <div class="card">
      <h2>Obra social</h2>
      ${c ? `<button class="btn small" id="ir-os">${esc(c.nombre)} ›</button>` : '<div class="value">—</div>'}
      ${x ? fila('Pidió la cotización', esc([x.nombre, x.cargo].filter(Boolean).join(' – '))) : ''}
      ${p.pedido ? fila('N.º de pedido, expediente o autorización', esc(p.pedido)) : ''}
      ${x ? botonesComunicacion(x, 'os') : ''}
    </div>

    <div class="card">
      <h2>Cotización</h2>
      <div class="grid2">
        <div>${fila('Fecha', fmtFecha(p.cotFecha))}</div>
        <div>${fila('Válida hasta', p.cotValidez ? fmtFecha(p.cotValidez) : '')}</div>
        <div>${fila('Equipo', esc([p.equipo, p.marca, p.modelo].filter(Boolean).join(' – ')))}</div>
        <div>${fila('Modalidad', esc(p.modalidad))}</div>
      </div>
      ${fila(etiquetaPrecio(p), hayValor(p.cotPrecio) ? `<b>${esc(fmtMonto(p.cotPrecio, p.cotMoneda))}</b>` : '')}
      ${hayValor(p.cotCosto) ? `
        <div class="interno">
          <div class="label">Uso interno</div>
          <div class="grid2">
            <div>${fila('Costo', esc(fmtMonto(p.cotCosto, p.cotMoneda)))}</div>
            <div><div class="label">Margen de venta</div><div class="value"><b class="${m < 0 ? 'negativo' : ''}">${esc(margenTexto(m)) || '—'}</b>
              ${hayValor(p.cotPrecio) ? `<span class="hint">(${esc(fmtMonto(Number(p.cotPrecio) - Number(p.cotCosto), p.cotMoneda))})</span>` : ''}</div></div>
          </div>
        </div>` : ''}
      ${fila('Condiciones de pago', esc(p.cotCondiciones))}
      ${fila('Garantía', esc(p.cotGarantia))}
      <div class="actions mt0"><button class="btn" id="btn-edit-cot">Editar cotización</button></div>
    </div>

    <div class="card">
      <h2>Paciente</h2>
      <div class="grid2">
        <div>${fila('DNI', esc(p.dni))}</div>
        <div>${fila('N.º de afiliado', esc(p.afiliado))}</div>
      </div>
      ${fila('Celular', esc(p.telefono))}
      ${p.contactoNombre || p.contactoTel ? fila('Familiar o contacto', esc([p.contactoNombre, p.contactoTel].filter(Boolean).join(' – '))) : ''}
      <div class="com-btns mb">${btnWA(p.telefono, 'pac', 'WhatsApp al paciente')}${btnWA(p.contactoTel, 'fam', 'WhatsApp al familiar')}
        ${p.telefono || p.contactoTel ? `<a class="btn small" href="tel:${esc(String(p.telefono || p.contactoTel).replace(/[^\d+]/g, ''))}">Llamar</a>` : ''}</div>
      ${fila('Ubicación', esc([p.ciudad, p.provincia].filter(Boolean).join(', ')))}
      ${fila('Diagnóstico', esc(p.diagnostico))}
      ${p.medico ? fila('Médico que lo indicó', esc(p.medico)) : ''}
      ${p.notas ? fila('Notas', `<span class="pre">${esc(p.notas)}</span>`) : ''}
    </div>

    <div class="card">
      <h2>Seguimiento</h2>
      <div class="label">Próximo contacto</div>
      <div class="value row-between"><span>${p.proximoSeguimiento ? fmtFecha(p.proximoSeguimiento) : 'Sin fecha'}</span>
        ${p.proximoSeguimiento && abierto ? '<button class="btn small" id="btn-cal">Google Calendar</button>' : ''}</div>
      ${abierto ? '<button class="btn small primary mb" id="btn-seg">+ Registrar contacto</button>' : ''}
      ${registrosPros(p).map(r => `
        <div class="visit">
          <div class="meta"><span>${fmtFecha(r.fecha)} · ${esc(NOMBRE_REG_PROS[r.tipo] || r.tipo)}${r.medio ? ' · ' + esc(r.medio) : ''}</span></div>
          ${r.descripcion ? `<p>${esc(r.descripcion)}</p>` : ''}
          ${r.notas ? `<p class="pre">${esc(r.notas)}</p>` : ''}
        </div>`).join('')}
    </div>

    <div class="actions">
      <button class="btn" id="btn-edit">Editar datos</button>
      <button class="btn" id="btn-pdf">Ficha PDF</button>
    </div>
    <button class="btn danger" id="btn-borrar">Eliminar prospecto</button>`;

  if ($('#ir-os')) $('#ir-os').onclick = () => renderCuenta(c.id);
  $('#btn-edit').onclick = () => renderFormProspecto(p.id, null, volverFicha);
  $('#btn-edit-cot').onclick = () => renderFormProspecto(p.id, null, volverFicha, true);
  $('#btn-pdf').onclick = () => fichaProspectoPDF(p);
  if ($('#btn-cal')) $('#btn-cal').onclick = () => abrirCalendario(c || { nombre: nombreOS(p), clase: 'cuenta' },
    { fecha: p.proximoSeguimiento, tipo: 'Seguimiento', texto: `Prospecto ${p.nombre} – ${resumenCotPros(p)}`, contactos: [] });
  view.querySelectorAll('[data-wa-pros]').forEach(b => (b.onclick = () => {
    const tel = b.dataset.waPros === 'pac' ? p.telefono : p.contactoTel;
    const nom = b.dataset.waPros === 'pac' ? p.nombre : p.contactoNombre;
    abrirWhatsApp(tel, `${nom ? 'Hola ' + nom.split(' ')[0] + ', ' : 'Hola, '}le escribo de Alveon por el ${(p.equipo || 'equipo').toLowerCase()} que pidió ${nombreOS(p)}. `);
  }));
  if (x) {
    view.querySelectorAll('[data-mail="os"]').forEach(b => (b.onclick = () => {
      abrirCorreo({ to: [x.email], asunto: `Cotización ${p.equipo || ''} – paciente ${p.nombre}`.replace(/\s+/g, ' '), cuerpo: cuerpoBase(x.nombre) });
    }));
    view.querySelectorAll('[data-wa="os"]').forEach(b => (b.onclick = () => {
      abrirWhatsApp(x.celular, `Hola ${x.nombre.split(' ')[0]}, le escribo de Alveon por la cotización del paciente ${p.nombre}. `);
    }));
  }
  if ($('#btn-seg')) $('#btn-seg').onclick = () => renderFormContactoPros(p, volverFicha);
  if ($('#btn-aprobar')) $('#btn-aprobar').onclick = () => {
    if (!confirm(`¿La obra social aprobó la cotización de ${p.nombre}?`)) return;
    Object.assign(p, { estado: 'aprobado', aprobadoFecha: hoy(), proximoSeguimiento: '' }); tocar(p);
    p.registros.push({ id: uid(), fecha: hoy(), tipo: 'aprobacion', descripcion: resumenCotPros(p), actualizado: ahora() });
    save();
    if (c) toast(`Aprobado. Puede registrar ${p.modalidad === 'Venta' ? 'la venta' : 'el alquiler'} en ${c.nombre}.`, 'Registrar', () => registrarOperacionPros(p, c, volverFicha));
    else toast('Prospecto aprobado.');
    volverFicha();
  };
  if ($('#btn-descartar')) $('#btn-descartar').onclick = () => renderFormDescarte(p, volverFicha);
  if ($('#btn-reabrir')) $('#btn-reabrir').onclick = () => {
    Object.assign(p, { estado: 'abierto' }); tocar(p);
    p.registros.push({ id: uid(), fecha: hoy(), tipo: 'reapertura', actualizado: ahora() });
    save(); toast('Prospecto reabierto.'); volverFicha();
  };
  $('#btn-borrar').onclick = () => {
    if (!confirm(`¿Eliminar el prospecto de ${p.nombre}? Esta acción no se puede deshacer.\nSi no avanzó, use "No avanzó" para conservar el historial.`)) return;
    Object.assign(p, { borrado: true, registros: [] }); tocar(p); save(); toast('Prospecto eliminado.'); volver();
  };
}

/* Registra en la obra social la venta o el alquiler aprobado, con los datos de la cotización. */
function registrarOperacionPros(p, c, volver) {
  const tipo = p.modalidad === 'Venta' ? 'venta' : 'alquiler';
  const prod = productos().find(x => p.equipo && x.toLowerCase().includes(p.equipo.toLowerCase().split(' ')[0])) || '';
  renderFormActividad(c.id, null, tipo, volver, {
    productos: prod ? [prod] : [], cantidad: 1, monto: p.cotPrecio, moneda: p.cotMoneda, inicio: hoy(), comprobante: p.pedido || '',
    contactos: p.contactoOS ? [p.contactoOS] : [],
    detalle: `Paciente: ${p.nombre}${p.dni ? ' (DNI ' + p.dni + ')' : ''}. ${[p.equipo, p.marca, p.modelo].filter(Boolean).join(' – ')}.`
  });
}

function renderFormContactoPros(p, volver) {
  setHeader('Registrar contacto', volver);
  const campos = [
    { k: 'fecha', l: 'Fecha', t: 'date', req: true, def: hoy(), validate: v => v <= hoy() || 'La fecha no puede ser futura.' },
    { k: 'medio', l: 'Medio', t: 'choice', ops: MEDIOS_SEG, def: 'WhatsApp' },
    { k: 'con', l: 'Con quién', t: 'choice', ops: ['Paciente o familia', 'Obra social'], def: 'Paciente o familia' },
    { k: 'notas', l: 'Qué se habló', t: 'textarea', req: true },
    { k: 'proximoSeguimiento', l: 'Próximo contacto', t: 'date', def: sumarDias(hoy(), 3) }
  ];
  view.innerHTML = `<p class="hint">${esc(p.nombre)} · ${esc(nombreOS(p))}</p>
    <form class="card" id="fseg" novalidate>${campos.map(f => campoHTML(f, f.def, 's')).join('')}
      <div class="wizard-nav"><button type="button" class="btn" id="cancelar">Cancelar</button><button type="submit" class="btn primary">Guardar</button></div>
    </form>`;
  conectarCampos(view);
  $('#cancelar').onclick = volver;
  $('#fseg').onsubmit = e => {
    e.preventDefault();
    const v = leerCampos(campos, 's'); if (!v) return;
    p.registros.push({ id: uid(), fecha: v.fecha, tipo: 'seguimiento', medio: [v.medio, v.con && `con ${v.con.toLowerCase()}`].filter(Boolean).join(' '), notas: v.notas, actualizado: ahora() });
    p.proximoSeguimiento = v.proximoSeguimiento || ''; tocar(p); save(); toast('Contacto registrado.'); volver();
  };
}

function renderFormDescarte(p, volver) {
  setHeader('No avanzó', volver);
  const campos = [{ k: 'motivo', l: 'Motivo', t: 'text', sug: MOTIVOS_DESCARTE }];
  view.innerHTML = `<p class="hint">${esc(p.nombre)} · ${esc(nombreOS(p))}</p>
    <form class="card" id="fdesc" novalidate>${campos.map(f => campoHTML(f, '', 'd')).join('')}
      <div class="chips mb">${MOTIVOS_DESCARTE.map(m => `<button type="button" class="chip" data-motivo="${esc(m)}">${esc(m)}</button>`).join('')}</div>
      <div class="wizard-nav"><button type="button" class="btn" id="cancelar">Cancelar</button><button type="submit" class="btn primary">Guardar</button></div>
    </form>`;
  view.querySelectorAll('[data-motivo]').forEach(b => (b.onclick = () => { $('#d-motivo').value = b.dataset.motivo; }));
  $('#cancelar').onclick = volver;
  $('#fdesc').onsubmit = e => {
    e.preventDefault();
    const v = leerCampos(campos, 'd'); if (!v) return;
    Object.assign(p, { estado: 'descartado', proximoSeguimiento: '' }); tocar(p);
    p.registros.push({ id: uid(), fecha: hoy(), tipo: 'descarte', descripcion: v.motivo || '', actualizado: ahora() });
    save(); toast('Prospecto marcado como "No avanzó".'); volver();
  };
}

/* Bloque de prospectos en la ficha de la obra social. */
function bloqueProspectosCuenta(c) {
  const lista = prospectosDeCuenta(c).sort((a, b) => (a.estado === 'abierto' ? 0 : 1) - (b.estado === 'abierto' ? 0 : 1) || String(b.cotFecha).localeCompare(String(a.cotFecha)));
  if (claseDe(c) !== 'cuenta' || (!lista.length && !/obra social|prepaga|mutual/i.test(c.tipo || ''))) return '';
  return `
    <div class="card">
      <div class="row-between"><h2>Prospectos de pacientes (${lista.filter(p => p.estado === 'abierto').length})</h2>
        <button class="btn small primary" id="nuevo-pros">+ Prospecto</button></div>
      ${lista.map(p => itemProspecto(p, true)).join('') || '<p class="hint">Sin cotizaciones para pacientes de esta institución.</p>'}
    </div>`;
}
function conectarProspectosCuenta(c) {
  const volver = () => renderCuenta(c.id);
  if ($('#nuevo-pros')) $('#nuevo-pros').onclick = () => renderFormProspecto(null, c.id, volver);
  view.querySelectorAll('[data-pros]').forEach(el => (el.onclick = () => renderProspecto(el.dataset.pros, volver)));
}

/* ---------- PDF ---------- */
async function fichaProspectoPDF(p) {
  if (!window.jspdf) { toast('No se pudo cargar el generador de PDF.'); return; }
  const { doc, y } = await nuevoPDF('portrait', 'Prospecto de paciente', '');
  let yy = y + 4;
  doc.setFontSize(14); doc.setTextColor(10, 31, 99);
  doc.text(p.nombre, 14, yy); yy += 6;
  const x = contactoOS(p);
  const datos = [
    ['Estado', ESTADO_PROS[p.estado]], ['Obra social', nombreOS(p)], ['Pidió la cotización', x ? [x.nombre, x.cargo].filter(Boolean).join(' – ') : ''],
    ['N.º de pedido', p.pedido], ['DNI', p.dni], ['N.º de afiliado', p.afiliado], ['Celular', p.telefono],
    ['Familiar o contacto', [p.contactoNombre, p.contactoTel].filter(Boolean).join(' – ')], ['Ubicación', [p.ciudad, p.provincia].filter(Boolean).join(', ')],
    ['Diagnóstico', p.diagnostico], ['Médico', p.medico],
    ['Equipo', [p.equipo, p.marca, p.modelo].filter(Boolean).join(' – ')], ['Modalidad', p.modalidad],
    ['Fecha de cotización', p.cotFecha ? fmtFecha(p.cotFecha) : ''], ['Válida hasta', p.cotValidez ? fmtFecha(p.cotValidez) : ''],
    [etiquetaPrecio(p), hayValor(p.cotPrecio) ? fmtMonto(p.cotPrecio, p.cotMoneda) : ''], ['Condiciones de pago', p.cotCondiciones], ['Garantía', p.cotGarantia],
    ['Próximo contacto', p.proximoSeguimiento ? fmtFecha(p.proximoSeguimiento) : ''], ['Notas', p.notas]
  ].filter(([, v]) => v);
  doc.autoTable({ startY: yy, body: datos, theme: 'plain', styles: { fontSize: 9, cellPadding: 1.2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 42, textColor: [90, 90, 90] } }, didDrawPage: () => piePagina(doc) });
  const regs = registrosPros(p);
  if (regs.length) doc.autoTable({ ...ESTILO_TABLA, startY: doc.lastAutoTable.finalY + 6, head: [['Fecha', 'Registro', 'Detalle']],
    body: regs.map(r => [fmtFecha(r.fecha), [NOMBRE_REG_PROS[r.tipo] || r.tipo, r.medio].filter(Boolean).join(' · '), [r.descripcion, r.notas].filter(Boolean).join('\n')]),
    columnStyles: { 0: { halign: 'center', cellWidth: 22 }, 1: { cellWidth: 45 } }, didDrawPage: () => piePagina(doc) });
  await entregarPDF(doc, `alveon-b2b-prospecto-${p.nombre.toLowerCase().replace(/[^a-z0-9áéíóúñü]+/gi, '-').slice(0, 40)}-${hoy()}.pdf`, `Prospecto ${p.nombre}`);
}

/* Listado de prospectos para Informes (período por fecha de cotización). */
async function pdfProspectos() {
  const f = filtrosInf;
  const lista = prospectos()
    .filter(p => (!f.desde || (p.cotFecha || '') >= f.desde) && (!f.hasta || (p.cotFecha || '') <= f.hasta))
    .filter(p => (!f.cuentaId || p.cuentaId === f.cuentaId) && (!f.estadoPros || p.estado === f.estadoPros))
    .sort((a, b) => String(a.cotFecha).localeCompare(String(b.cotFecha)) || a.nombre.localeCompare(b.nombre, 'es'));
  if (!lista.length) { toast('No hay prospectos con esos filtros.'); return; }
  const desc = [descripcionFiltros(true), f.cuentaId ? `Obra social: ${(findCuenta(f.cuentaId) || {}).nombre || ''}` : '', f.estadoPros ? `Estado: ${ESTADO_PROS[f.estadoPros]}` : '']
    .filter(Boolean).join(' · ');
  const { doc, y } = await nuevoPDF('landscape', 'Prospectos de pacientes', desc);
  doc.autoTable({
    ...ESTILO_TABLA, startY: y + 1,
    head: [['Cotización', 'Paciente', 'Obra social', 'Equipo', 'Modalidad', 'Precio', 'Margen', 'Estado', 'Próximo contacto']],
    body: lista.map(p => [fmtFecha(p.cotFecha), p.nombre + (p.dni ? `\nDNI ${p.dni}` : ''), nombreOS(p) + (p.pedido ? `\nPedido ${p.pedido}` : ''),
      [p.equipo, p.marca, p.modelo].filter(Boolean).join(' – '), p.modalidad || '',
      hayValor(p.cotPrecio) ? fmtMonto(p.cotPrecio, p.cotMoneda) + (p.modalidad === 'Alquiler' ? ' /mes' : '') : '', margenTexto(margenPros(p)),
      ESTADO_PROS[p.estado], p.estado === 'abierto' && p.proximoSeguimiento ? fmtFecha(p.proximoSeguimiento) : '']),
    foot: [[`Total: ${lista.length}`, '', '', '', '', '', '', `${lista.filter(p => p.estado === 'aprobado').length} aprobado(s)`, '']], showFoot: 'lastPage',
    columnStyles: { 0: { halign: 'center', cellWidth: 22 }, 1: { fontStyle: 'bold' }, 5: { halign: 'right' }, 6: { halign: 'center', cellWidth: 18 } },
    didDrawPage: () => piePagina(doc)
  });
  await entregarPDF(doc, `alveon-b2b-prospectos-${hoy()}.pdf`, 'Prospectos de pacientes – Alveon');
}
