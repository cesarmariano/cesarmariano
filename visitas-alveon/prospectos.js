/* Prospectos: potenciales pacientes que pidieron una cotización y todavía no decidieron.
   Se guardan junto a los pacientes con estado "prospecto" (o "descartado"), así las versiones anteriores
   de la aplicación los conservan al sincronizar. Al aceptar, el mismo registro pasa a ser un paciente. */
'use strict';

const CONDICIONES_PAGO = ['Contado', 'Transferencia', 'Tarjeta en cuotas', '3 cuotas sin interés', 'Seña + saldo a la entrega', 'Mensual por adelantado', 'Cubre la obra social'];
const GARANTIAS = ['6 meses', '12 meses', '24 meses', 'Service incluido mientras dure el alquiler'];
const MEDIOS_SEG = ['WhatsApp', 'Llamada', 'Correo', 'Visita'];
const esProspecto = p => p.estado === 'prospecto' || p.estado === 'descartado';
const prospectos = () => db.pacientes.filter(p => !p.borrado && esProspecto(p));
const CAMPOS_PROSPECTO = ['nombre', 'telefono', 'contactoNombre', 'contactoTel', 'provincia', 'ciudad', 'obraSocial', 'medicoId', 'diagnostico',
  'tipo', 'modalidad', 'marca', 'modelo', 'cotFecha', 'cotMoneda', 'cotPrecio', 'cotCosto', 'cotMargen', 'cotCondiciones', 'cotGarantia', 'cotValidez', 'proximoSeguimiento'];

function sumarMeses(f, n) {
  const [y, m, d] = f.split('-').map(Number);
  return iso(new Date(y, m - 1 + n, d));
}
const precioTexto = (v, moneda) => dinero(v, moneda);
const hayValor = v => v !== '' && v != null && !Number.isNaN(Number(v));
/* Margen de venta sobre el precio: (precio − costo) / precio × 100, con un decimal. */
const calcularMargen = (precio, costo) => (hayValor(precio) && hayValor(costo) && Number(precio) > 0
  ? Math.round(((Number(precio) - Number(costo)) / Number(precio)) * 1000) / 10 : '');
const margenTexto = m => (hayValor(m) ? `${Number(m).toLocaleString('es-AR')} %` : '');
const etiquetaPrecio = p => (p.modalidad === 'alquiler' ? 'Cuota mensual de alquiler' : 'Precio de venta');

/* Avisos del prospecto: seguimiento vencido o para hoy, cotización vencida. */
function avisosProspecto(p) {
  if (p.estado === 'descartado') return [{ cls: 'neutral', txt: 'Descartado' }];
  const h = hoy(), out = [];
  if (p.proximoSeguimiento) {
    if (p.proximoSeguimiento < h) out.push({ cls: 'late', txt: `Seguimiento vencido (${fmtFecha(p.proximoSeguimiento)})` });
    else if (p.proximoSeguimiento === h) out.push({ cls: 'warn', txt: 'Seguimiento hoy' });
    else out.push({ cls: '', txt: `Seguimiento ${fmtFecha(p.proximoSeguimiento)}` });
  }
  if (p.cotValidez && p.cotValidez < h) out.push({ cls: 'warn', txt: 'Cotización vencida' });
  return out;
}

/* ---------- Lista de prospectos ---------- */
function renderProspectos() {
  seccion = 'pacientes';
  setHeader('Prospectos', null);
  const q = estadoPac.filtro.trim().toLowerCase();
  const todos = prospectos();
  const abiertos = todos.filter(p => p.estado === 'prospecto');
  const lista = todos
    .filter(p => (estadoPac.verDescartados ? p.estado === 'descartado' : p.estado === 'prospecto'))
    .filter(p => !q || [p.nombre, p.obraSocial, p.ciudad, p.telefono, nombreMedico(p.medicoId)].join(' ').toLowerCase().includes(q))
    // Primero los seguimientos más próximos (o vencidos); los que no tienen fecha, al final por cotización más reciente.
    .sort((a, b) => (a.proximoSeguimiento || '9999').localeCompare(b.proximoSeguimiento || '9999')
      || String(b.cotFecha || '').localeCompare(String(a.cotFecha || '')) || a.nombre.localeCompare(b.nombre, 'es'));
  const vencidos = abiertos.filter(p => p.proximoSeguimiento && p.proximoSeguimiento <= hoy()).length;

  view.innerHTML = `
    ${bannerInstalar()}
    ${pestanasPacientes()}
    <div class="actions">
      <button class="btn primary" id="btn-nuevo-pros">+ Nuevo prospecto</button>
      <button class="btn" id="btn-ver-desc">${estadoPac.verDescartados ? 'Ver abiertos' : 'Ver descartados'}</button>
    </div>
    ${todos.length ? `
      <input class="search" id="buscar" type="search" placeholder="Buscar nombre, ciudad u obra social" value="${esc(estadoPac.filtro)}">
      <div class="summary">
        <span>${abiertos.length} prospecto(s) abierto(s)</span>
        <span>${vencidos} seguimiento(s) para hoy o vencido(s)</span>
      </div>
      <div id="lista">${lista.map(itemProspecto).join('') || `<div class="empty">${estadoPac.verDescartados ? 'No hay prospectos descartados.' : 'Sin resultados.'}</div>`}</div>
    ` : `<div class="empty">Todavía no hay prospectos.<br>Cargue aquí a quienes pidieron una cotización con <b>+ Nuevo prospecto</b>.</div>`}`;

  $('#btn-nuevo-pros').onclick = () => startWizard(pasosProspecto(true), {}, guardarNuevoProspecto, 'Nuevo prospecto', renderProspectos);
  $('#btn-ver-desc').onclick = () => { estadoPac.verDescartados = !estadoPac.verDescartados; renderProspectos(); };
  conectarPestanas(); conectarInstalar();
  const b = $('#buscar');
  if (b) b.oninput = () => {
    estadoPac.filtro = b.value;
    const pos = b.selectionStart; renderProspectos();
    const nb = $('#buscar'); nb.focus(); nb.setSelectionRange(pos, pos);
  };
  view.querySelectorAll('.doc-item').forEach(el => (el.onclick = () => renderDetalleProspecto(el.dataset.id)));
}

function itemProspecto(p) {
  const sub = [tipoCorto(p.tipo), nombreModalidad(p.modalidad), p.obraSocial].filter(Boolean).join(' · ');
  return `
    <button class="doc-item" data-id="${p.id}">
      <div class="info">
        <div class="name">${esc(p.nombre)}</div>
        <div class="sub">${esc(sub)}</div>
        <div class="pills">
          ${p.cotFecha ? `<span class="pill info">Cotizado ${fmtFecha(p.cotFecha)}</span>` : ''}
          ${hayValor(p.cotMargen) ? `<span class="pill ${Number(p.cotMargen) < 0 ? 'late' : 'neutral'}">Margen ${esc(margenTexto(p.cotMargen))}</span>` : ''}
          ${avisosProspecto(p).map(x => `<span class="pill ${x.cls}">${esc(x.txt)}</span>`).join('')}
        </div>
      </div>
      <div class="count"><b class="precio">${hayValor(p.cotPrecio) ? esc(precioTexto(p.cotPrecio, p.cotMoneda)) : '—'}</b>
        <small>${p.modalidad === 'alquiler' ? 'por mes' : 'cotizado'}</small></div>
    </button>`;
}

/* Pestañas Pacientes | Prospectos, arriba de ambas listas. */
function pestanasPacientes() {
  const nPac = pacientesActivos().filter(p => p.estado === 'activo').length;
  const nPros = prospectos().filter(p => p.estado === 'prospecto').length;
  return `<div class="segmented pestanas" role="tablist">
    <button data-vista="pacientes" class="${estadoPac.vista !== 'prospectos' ? 'on' : ''}">Pacientes (${nPac})</button>
    <button data-vista="prospectos" class="${estadoPac.vista === 'prospectos' ? 'on' : ''}">Prospectos (${nPros})</button>
  </div>`;
}
function conectarPestanas() {
  view.querySelectorAll('[data-vista]').forEach(b => (b.onclick = () => {
    estadoPac.vista = b.dataset.vista; estadoPac.filtro = '';
    try { localStorage.setItem('alveon-vista-pacientes', estadoPac.vista); } catch (_) { /* sin almacenamiento */ }
    renderPacientes();
  }));
}

/* ---------- Alta y edición ---------- */
function pasosProspecto(esAlta) {
  const medicos = activos().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const ultimaProv = (db.pacientes.slice(-1)[0] || activos().slice(-1)[0] || {}).provincia || '';
  return [
    { q: 'Datos del prospecto', campos: [
      { key: 'nombre', label: 'Nombre y apellido', type: 'text', required: true },
      { key: 'telefono', label: 'Celular (WhatsApp)', type: 'tel', validate: v => soloDigitos(v).length >= 8 || 'El número parece incompleto.' },
      { key: 'contactoNombre', label: 'Quién consulta (si no es el paciente)', type: 'text', hint: 'Por ejemplo: hija, esposo, cuidadora.' },
      { key: 'contactoTel', label: 'Celular de quien consulta', type: 'tel', validate: v => soloDigitos(v).length >= 8 || 'El número parece incompleto.' }
    ] },
    { q: 'Ubicación y cobertura', campos: [
      { key: 'provincia', label: 'Provincia', type: 'select', opciones: PROVINCIAS, def: ultimaProv },
      { key: 'ciudad', label: 'Ciudad o localidad', type: 'text' },
      { key: 'obraSocial', label: 'Obra social o prepaga', type: 'text', sugerencias: unicos(db.pacientes.map(p => p.obraSocial)) },
      { key: 'diagnostico', label: 'Diagnóstico', type: 'text' }
    ] },
    { key: 'medicoId', q: '¿Qué médico lo derivó?', type: 'select', opciones: medicos.map(m => [m.id, `${m.nombre} – ${m.institucion}`]),
      hint: 'Opcional. Se suma a sus pacientes referidos recién cuando el prospecto pasa a ser paciente.' },
    { q: 'Equipo que le interesa', campos: [
      { key: 'tipo', label: 'Tipo de equipo', type: 'choice', required: true, opciones: TIPOS_EQUIPO },
      { key: 'modalidad', label: 'Modalidad', type: 'choice', required: true, opciones: MODALIDADES },
      { key: 'marca', label: 'Marca', type: 'text', sugerencias: unicos(db.pacientes.map(p => p.marca)) },
      { key: 'modelo', label: 'Modelo', type: 'text', sugerencias: unicos(db.pacientes.map(p => p.modelo)) }
    ] },
    { q: 'Cotización', campos: [
      { key: 'cotFecha', label: 'Fecha de la cotización', type: 'date', required: true, def: hoy() },
      { key: 'cotMoneda', label: 'Moneda', type: 'choice', required: true, opciones: MONEDAS, def: 'ARS' },
      { key: 'cotPrecio', label: 'Precio', type: 'number', hint: 'En alquiler, la cuota mensual; en venta, el precio total.' },
      { key: 'cotCosto', label: 'Costo (uso interno)', type: 'number', hint: 'En la misma moneda. En alquiler, el costo mensual (amortización, service, traslado).' },
      { key: 'cotMargen', label: 'Margen de venta (%)', type: 'number', negativo: true, defFn: v => calcularMargen(v.cotPrecio, v.cotCosto),
        hint: 'Se calcula solo con el precio y el costo: (precio − costo) ÷ precio. Si no carga el costo, puede escribirlo.',
        validate: x => x < 100 || 'El margen debe ser menor que 100 %.' },
      { key: 'cotCondiciones', label: 'Condiciones de pago', type: 'text', chips: CONDICIONES_PAGO },
      { key: 'cotGarantia', label: 'Garantía', type: 'text', chips: GARANTIAS },
      { key: 'cotValidez', label: 'Cotización válida hasta', type: 'date', defFn: v => sumarDias(v.cotFecha || hoy(), 15), hint: 'Se proponen 15 días.' }
    ] },
    { q: 'Seguimiento', campos: [
      { key: 'proximoSeguimiento', label: 'Próximo contacto', type: 'date', quick: true, defFn: v => sumarDias(v.cotFecha || hoy(), 3) },
      { key: 'notas', label: 'Notas', type: 'textarea', si: () => esAlta, hint: 'Qué necesita, dudas, con quién habló.' }
    ] }
  ];
}

function datosProspecto(p, v) {
  const datos = Object.fromEntries(CAMPOS_PROSPECTO.map(k => [k, v[k] ?? '']));
  datos.telefono = normalizarTelefono(datos.telefono);
  datos.contactoTel = normalizarTelefono(datos.contactoTel);
  return cambiar(p, datos);
}

function guardarNuevoProspecto(v) {
  const p = datosProspecto({ id: uid(), creado: ahora(), estado: 'prospecto', registros: [] }, v);
  sellar(p);
  p.registros.push({ id: uid(), fecha: v.cotFecha || hoy(), tipo: 'cotizacion', descripcion: resumenCotizacion(p), notas: v.notas || '' });
  db.pacientes.push(p); save();
  toast('Prospecto guardado.');
  renderDetalleProspecto(p.id);
}

const resumenCotizacion = p => [nombreTipo(p.tipo), nombreModalidad(p.modalidad), hayValor(p.cotPrecio) ? precioTexto(p.cotPrecio, p.cotMoneda) : '',
  p.cotCondiciones, p.cotGarantia && `garantía ${p.cotGarantia}`].filter(Boolean).join(' · ');

/* ---------- Ficha del prospecto ---------- */
function renderDetalleProspecto(id) {
  const p = findPaciente(id);
  if (!p || !esProspecto(p)) return renderPacientes();
  seccion = 'pacientes';
  setHeader(p.nombre, renderProspectos);
  const wa = (tel, txt) => (soloDigitos(tel) ? `<a class="btn wa" href="https://wa.me/${soloDigitos(tel)}" target="_blank" rel="noopener">${txt}</a>` : '');
  const fila = (l, v) => `<div class="label">${l}</div><div class="value">${v || '—'}</div>`;
  const med = findMedico(p.medicoId);
  const abierto = p.estado === 'prospecto';
  const avisos = avisosProspecto(p);

  view.innerHTML = `
    <div class="actions">
      ${abierto ? '<button class="btn primary" id="btn-convertir">Pasó a ser paciente</button>' : '<button class="btn primary" id="btn-reabrir">Reabrir prospecto</button>'}
      ${wa(p.telefono || p.contactoTel, 'WhatsApp') || '<button class="btn" id="btn-edit2">Agregar celular</button>'}
    </div>
    ${avisos.length ? `<div class="card avisos">${avisos.map(x => `<span class="pill ${x.cls}">${esc(x.txt)}</span>`).join('')}</div>` : ''}

    <div class="card">
      <h2>Cotización</h2>
      <div class="grid2">
        <div>${fila('Fecha', fmtFecha(p.cotFecha))}</div>
        <div>${fila('Válida hasta', p.cotValidez ? fmtFecha(p.cotValidez) : '')}</div>
        <div>${fila('Equipo', esc([nombreTipo(p.tipo), p.marca, p.modelo].filter(Boolean).join(' – ')))}</div>
        <div>${fila('Modalidad', esc(nombreModalidad(p.modalidad)))}</div>
      </div>
      ${fila(etiquetaPrecio(p), hayValor(p.cotPrecio) ? `<b>${precioTexto(p.cotPrecio, p.cotMoneda)}</b>` : '')}
      ${hayValor(p.cotCosto) || hayValor(p.cotMargen) ? `
        <div class="interno">
          <div class="label">Uso interno</div>
          <div class="grid2">
            <div>${fila('Costo', esc(precioTexto(p.cotCosto, p.cotMoneda)))}</div>
            <div><div class="label">Margen de venta</div><div class="value"><b class="${Number(p.cotMargen) < 0 ? 'negativo' : ''}">${esc(margenTexto(p.cotMargen)) || '—'}</b>
              ${hayValor(p.cotPrecio) && hayValor(p.cotCosto) ? `<span class="hint">(${esc(precioTexto(Number(p.cotPrecio) - Number(p.cotCosto), p.cotMoneda))})</span>` : ''}</div></div>
          </div>
        </div>` : ''}
      ${fila('Condiciones de pago', esc(p.cotCondiciones))}
      ${fila('Garantía', esc(p.cotGarantia))}
      ${bloqueArchivos(p)}
      <div class="actions" style="margin:10px 0 0">
        <button class="btn" id="btn-edit-cot">Editar cotización</button>
        <button class="btn" id="btn-adjuntar">Adjuntar PDF</button>
      </div>
    </div>

    <div class="card">
      <h2>Contacto</h2>
      ${fila('Celular', esc(p.telefono))}
      ${p.contactoNombre || p.contactoTel ? fila('Quién consulta', esc([p.contactoNombre, p.contactoTel].filter(Boolean).join(' – '))) : ''}
      ${p.contactoTel && p.telefono ? `<div style="margin-bottom:8px">${wa(p.contactoTel, 'WhatsApp de quien consulta')}</div>` : ''}
      <div class="grid2">
        <div>${fila('Ubicación', esc([p.ciudad, p.provincia].filter(Boolean).join(', ')))}</div>
        <div>${fila('Obra social', esc(p.obraSocial))}</div>
      </div>
      ${fila('Diagnóstico', esc(p.diagnostico))}
      ${fila('Médico que lo derivó', med ? esc(`${med.nombre} – ${med.institucion}`) : '')}
    </div>

    <div class="card">
      <h2>Seguimiento</h2>
      <div class="label">Próximo contacto</div>
      <div class="value row-between"><span>${p.proximoSeguimiento ? fmtFecha(p.proximoSeguimiento) : 'Sin fecha'}</span>
        ${abierto ? '<button class="chip" id="btn-seg">+ Registrar contacto</button>' : ''}</div>
      ${registrosDesc(p).map(r => `
        <div class="visit">
          <div class="meta"><span>${fmtFecha(r.fecha)} · ${esc(NOMBRE_ACT_PROS[r.tipo] || r.tipo)}${r.medio ? ' · ' + esc(r.medio) : ''}</span></div>
          ${r.descripcion ? `<p>${esc(r.descripcion)}</p>` : ''}
          ${r.notas ? `<p>${esc(r.notas)}</p>` : ''}
        </div>`).join('')}
    </div>

    <div class="actions">
      <button class="btn" id="btn-edit">Editar datos</button>
      ${abierto ? '<button class="btn" id="btn-descartar">No le interesó</button>' : '<button class="btn danger" id="btn-borrar">Eliminar</button>'}
    </div>
    ${abierto ? '<button class="btn danger" id="btn-borrar" style="margin-bottom:16px">Eliminar prospecto</button>' : ''}`;

  const volverAqui = () => renderDetalleProspecto(p.id);
  const editar = () => startWizard(pasosProspecto(false), { ...p }, v => {
    datosProspecto(p, v); save(); toast('Datos actualizados.'); volverAqui();
  }, 'Editar prospecto', volverAqui, { resumen: true });
  $('#btn-edit').onclick = editar;
  if ($('#btn-edit2')) $('#btn-edit2').onclick = editar;
  // Editar sólo la cotización; si cambia, queda registrada en el seguimiento.
  conectarArchivos(p, volverAqui);
  $('#btn-edit-cot').onclick = () => {
    const pasos = pasosProspecto(false).filter(x => x.q === 'Cotización');
    startWizard(pasos, { ...p }, v => {
      const antes = resumenCotizacion(p);
      datosProspecto(p, { ...p, ...v });
      if (resumenCotizacion(p) !== antes) p.registros.push({ id: uid(), fecha: v.cotFecha || hoy(), tipo: 'cotizacion_cambio', descripcion: resumenCotizacion(p) });
      save(); toast('Cotización actualizada.'); volverAqui();
    }, 'Editar cotización', volverAqui, { resumen: true });
  };
  if ($('#btn-seg')) $('#btn-seg').onclick = () => startWizard([{ q: 'Contacto con el prospecto', campos: [
    { key: 'fecha', label: 'Fecha', type: 'date', required: true, def: hoy(), max: hoy(), validate: validarPasado },
    { key: 'medio', label: 'Medio', type: 'choice', opciones: MEDIOS_SEG, def: 'WhatsApp' },
    { key: 'notas', label: 'Qué se habló', type: 'textarea', required: true },
    { key: 'proximoSeguimiento', label: 'Próximo contacto', type: 'date', quick: true, defFn: v => sumarDias(v.fecha || hoy(), 3) }
  ] }], {}, v => {
    p.registros.push({ id: uid(), fecha: v.fecha, tipo: 'seguimiento', medio: v.medio, notas: v.notas });
    cambiar(p, { proximoSeguimiento: v.proximoSeguimiento || '' }); save(); toast('Contacto registrado.'); volverAqui();
  }, 'Registrar contacto', volverAqui);
  if ($('#btn-descartar')) $('#btn-descartar').onclick = () => startWizard([{ q: '¿Por qué no avanzó?', campos: [
    { key: 'motivo', label: 'Motivo', type: 'text', chips: ['Precio', 'Eligió otra empresa', 'La obra social no lo cubre', 'Ya no lo necesita', 'No responde'] }
  ] }], {}, v => {
    p.registros.push({ id: uid(), fecha: hoy(), tipo: 'descarte', descripcion: v.motivo || '' });
    cambiar(p, { estado: 'descartado', proximoSeguimiento: '' }); save(); toast('Prospecto descartado.'); renderProspectos();
  }, 'No le interesó', volverAqui);
  if ($('#btn-reabrir')) $('#btn-reabrir').onclick = () => {
    p.registros.push({ id: uid(), fecha: hoy(), tipo: 'reapertura' });
    cambiar(p, { estado: 'prospecto' }); save(); toast('Prospecto reabierto.'); volverAqui();
  };
  if ($('#btn-convertir')) $('#btn-convertir').onclick = () => convertirEnPaciente(p);
  $('#btn-borrar').onclick = () => {
    if (!confirm(`¿Eliminar a ${p.nombre}? Esta acción no se puede deshacer.\nSi no le interesó, use "No le interesó" para conservar el historial.`)) return;
    marcarBorrado(p, 'registros'); save(); toast('Prospecto eliminado.'); renderProspectos();
  };
}

const NOMBRE_ACT_PROS = { cotizacion: 'Cotización', cotizacion_cambio: 'Cotización modificada', seguimiento: 'Contacto', descarte: 'No le interesó',
  reapertura: 'Prospecto reabierto', conversion: 'Pasó a ser paciente', documento: 'PDF adjunto' };
// En la ficha de un paciente que fue prospecto, el historial de la cotización se ve con estos nombres.
Object.assign(NOMBRE_ACT, NOMBRE_ACT_PROS);

/* El prospecto aceptó: se completa el alta de paciente con los datos ya cargados y el mismo registro pasa a ser paciente. */
function convertirEnPaciente(p) {
  const inicio = hoy();
  const meses = Number((String(p.cotGarantia || '').match(/(\d+)\s*mes/) || [])[1]) || 0;
  const datos = {
    ...Object.fromEntries(CAMPOS_PACIENTE.map(k => [k, p[k] ?? ''])),
    alqInicio: inicio, ventaFecha: inicio, fechaInst: inicio,
    cuota: p.modalidad === 'alquiler' ? p.cotPrecio : '', precio: p.modalidad === 'venta' ? p.cotPrecio : '', moneda: p.cotMoneda || 'ARS',
    garantiaHasta: p.modalidad === 'venta' && meses ? sumarMeses(inicio, meses) : undefined, estadoPago: 'Al día'
  };
  startWizard(pasosPaciente(true), datos, v => {
    datosPaciente(p, v);
    cambiar(p, { estado: 'activo', proximoSeguimiento: '' });
    p.registros.push({ id: uid(), fecha: hoy(), tipo: 'conversion', descripcion: 'Aceptó la cotización: ' + resumenCotizacion(p) });
    p.registros.push({ id: uid(), fecha: v.fechaInst || hoy(), tipo: 'instalacion', horometro: num(v.horometroInicial), notas: v.notas || '' });
    const med = asignarReferido(p, '', p.medicoId);
    save();
    toast(med ? conPunto(`Ahora es paciente. Se sumó 1 a los pacientes referidos de ${med.nombre}`) : 'Ahora es paciente.');
    estadoPac.vista = 'pacientes';
    renderDetallePaciente(p.id);
  }, 'Pasó a ser paciente', () => renderDetalleProspecto(p.id));   // paso a paso, ya completado, para pedir lo que falte
}

/* ---------- PDF de la cotización (Google Drive) ---------- */
const archivosDe = p => (p.cotArchivos || []).filter(a => !a.borrado);
// Sólo se abren direcciones de Google Drive; si no, se arma la dirección a partir del identificador.
const urlArchivo = a => (/^https:\/\/(drive|docs)\.google\.com\//.test(a.url || '') ? a.url : `https://drive.google.com/file/d/${encodeURIComponent(a.id)}/view`);

function bloqueArchivos(p) {
  const lista = archivosDe(p);
  if (!lista.length) return '';
  return `<div class="label" style="margin-top:4px">PDF de la cotización</div>
    ${lista.map(a => `<div class="archivo">
      <button type="button" class="archivo-nombre" data-ver-arch="${esc(a.id)}">📄 ${esc(a.nombre || 'Archivo')}</button>
      <span class="chips" style="flex:none">
        <button class="chip on" data-ver-arch="${esc(a.id)}">Ver PDF</button>
        <button class="chip" data-quitar-arch="${esc(a.id)}">Quitar</button>
      </span></div>`).join('')}`;
}

function conectarArchivos(p, volver) {
  const b = $('#btn-adjuntar');
  if (b) b.onclick = () => adjuntarPDF(p, volver);
  view.querySelectorAll('[data-ver-arch]').forEach(x => (x.onclick = () => {
    const a = archivosDe(p).find(y => y.id === x.dataset.verArch);
    if (a) verPDF(a);
  }));
  view.querySelectorAll('[data-quitar-arch]').forEach(x => (x.onclick = () => {
    if (!confirm('¿Quitar este PDF de la cotización? El archivo no se borra de Google Drive.')) return;
    p.cotArchivos = (p.cotArchivos || []).map(a => (a.id === x.dataset.quitarArch ? { id: a.id, borrado: true, actualizado: ahora() } : a));
    p.actualizado = ahora(); save(); volver();
  }));
}

/* Muestra la lista de PDF de la carpeta "Cotizaciones Alveon" para elegir cuáles adjuntar.
   Debe llamarse desde el toque del botón: si hace falta, primero se abre la ventana de autorización de Google.
   (El selector de Google no se usa porque en el iPhone no puede ver la sesión de Google dentro de la aplicación.) */
async function adjuntarPDF(p, volver) {
  const cfg = window.ALVEON_CONFIG || {};
  if (!clientId()) { toast('Falta configurar Google Drive en Ajustes.', 6000); return; }
  if (!cfg.carpetaCotizaciones) { toast('Falta indicar la carpeta de cotizaciones.', 6000); return; }
  try {
    if (!Drive.tieneLectura()) await Drive.autorizar(clientId(), { cuenta: local.cuenta, lectura: true });
    toast('Buscando las cotizaciones en Google Drive…');
    const lista = await Drive.listarPDF(cfg.carpetaCotizaciones);
    const elegidos = await elegirDeLista(lista, archivosDe(p).map(a => a.id), cfg.carpetaCotizaciones);
    if (!elegidos.length) return;
    p.cotArchivos = [...(p.cotArchivos || []).filter(a => !elegidos.some(n => n.id === a.id)),
      ...elegidos.map(a => ({ id: a.id, nombre: a.nombre, url: a.url, agregado: hoy(), actualizado: ahora() }))];
    p.registros.push({ id: uid(), fecha: hoy(), tipo: 'documento', descripcion: 'PDF adjunto: ' + elegidos.map(a => a.nombre).join(', ') });
    p.actualizado = ahora(); save();
    toast(elegidos.length === 1 ? 'PDF adjuntado.' : `${elegidos.length} PDF adjuntados.`);
    volver();
  } catch (e) {
    toast(e.message || 'No se pudo leer la carpeta de Google Drive.', 9000);
  }
}

/* Ventana con los PDF de la carpeta, buscador y casillas. Devuelve los elegidos (o [] si se cancela). */
function elegirDeLista(lista, yaAdjuntos, carpeta) {
  return new Promise(ok => {
    const capa = document.createElement('div');
    capa.className = 'modal-capa';
    capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true');
    const elegidos = new Set();
    const fecha = f => (f ? fmtFecha(String(f).slice(0, 10)) : '');
    capa.innerHTML = `
      <div class="modal">
        <h2>Cotizaciones Alveon</h2>
        <p class="hint">Elija el o los PDF de la cotización. Para agregar uno nuevo, súbalo primero a la carpeta en Google Drive.</p>
        <input class="search" id="pdf-buscar" type="search" placeholder="Buscar por nombre del archivo">
        <div id="pdf-lista"></div>
        <a class="btn" href="https://drive.google.com/drive/folders/${encodeURIComponent(carpeta)}" target="_blank" rel="noopener" style="margin-top:10px">Abrir la carpeta en Google Drive</a>
        <div class="actions" style="margin:12px 0 0">
          <button type="button" class="btn" id="pdf-cancelar">Cancelar</button>
          <button type="button" class="btn primary" id="pdf-ok" disabled>Adjuntar</button>
        </div>
      </div>`;
    document.body.appendChild(capa);
    const pintar = () => {
      const q = capa.querySelector('#pdf-buscar').value.trim().toLowerCase();
      const vis = lista.filter(a => !q || a.nombre.toLowerCase().includes(q));
      capa.querySelector('#pdf-lista').innerHTML = vis.map(a => {
        const ya = yaAdjuntos.includes(a.id);
        return `<label class="pdf-item ${ya ? 'ya' : ''}">
          <input type="checkbox" data-id="${esc(a.id)}" ${ya ? 'disabled checked' : elegidos.has(a.id) ? 'checked' : ''}>
          <span><b>${esc(a.nombre)}</b><small>${ya ? 'Ya adjunto' : 'Modificado ' + fecha(a.modificado)}</small></span>
        </label>`;
      }).join('') || `<p class="empty">${lista.length ? 'Ningún archivo coincide con la búsqueda.' : 'La carpeta no tiene archivos PDF.'}</p>`;
      capa.querySelectorAll('#pdf-lista input:not(:disabled)').forEach(c => (c.onchange = () => {
        if (c.checked) elegidos.add(c.dataset.id); else elegidos.delete(c.dataset.id);
        const b = capa.querySelector('#pdf-ok');
        b.disabled = !elegidos.size; b.textContent = elegidos.size > 1 ? `Adjuntar ${elegidos.size}` : 'Adjuntar';
      }));
    };
    const cerrar = r => { capa.remove(); ok(r); };
    capa.querySelector('#pdf-buscar').oninput = pintar;
    capa.querySelector('#pdf-cancelar').onclick = () => cerrar([]);
    capa.querySelector('#pdf-ok').onclick = () => cerrar(lista.filter(a => elegidos.has(a.id)));
    pintar();
  });
}

/* ---------- Visor de PDF dentro de la aplicación ----------
   Descarga el PDF con la cuenta de Google conectada y lo muestra con PDF.js (todas las páginas, en el iPhone
   y en la computadora), sin depender de qué cuenta tenga abierta el navegador. */
let pdfjsPromise = null;
function cargarPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfjsPromise) {
    pdfjsPromise = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'lib/pdfjs/pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdfjs/pdf.worker.min.js'; ok(window.pdfjsLib); };
      s.onerror = () => { pdfjsPromise = null; mal(new Error('No se pudo cargar el visor de PDF. Verifique la conexión.')); };
      document.head.appendChild(s);
    });
  }
  return pdfjsPromise;
}

async function verPDF(a) {
  if (!clientId()) { toast('Falta configurar Google Drive en Ajustes.', 6000); return; }
  const capa = document.createElement('div');
  capa.className = 'visor-pdf'; capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true');
  capa.innerHTML = `
    <div class="visor-barra">
      <button type="button" class="btn" id="visor-cerrar">Cerrar</button>
      <span class="visor-titulo">${esc(a.nombre || 'PDF')}</span>
      <button type="button" class="btn" id="visor-compartir" disabled>${navigator.share ? 'Compartir' : 'Descargar'}</button>
    </div>
    <div class="visor-paginas" id="visor-paginas"><p class="visor-estado">Abriendo el PDF…</p></div>
    <div class="visor-pie"><a href="${esc(urlArchivo(a))}" target="_blank" rel="noopener">Abrir en Google Drive</a></div>`;
  const cerrar = () => { capa.remove(); document.body.classList.remove('sin-scroll'); };
  capa.querySelector('#visor-cerrar').onclick = cerrar;
  const estado = t => { const c = capa.querySelector('#visor-paginas'); c.innerHTML = `<p class="visor-estado">${esc(t)}</p>`; };
  try {
    // La autorización (si hace falta) se pide en el mismo toque, antes de cualquier espera.
    const permiso = Drive.tieneLectura() ? Promise.resolve() : Drive.autorizar(clientId(), { cuenta: local.cuenta, lectura: true });
    document.body.appendChild(capa); document.body.classList.add('sin-scroll');
    await permiso;
    const [datos, pdfjs] = await Promise.all([Drive.descargar(a.id), cargarPdfJs()]);
    const nombre = /\.pdf$/i.test(a.nombre || '') ? a.nombre : (a.nombre || 'cotizacion') + '.pdf';
    const blob = new Blob([datos], { type: 'application/pdf' });
    const bCompartir = capa.querySelector('#visor-compartir');
    bCompartir.disabled = false;
    bCompartir.onclick = async () => {
      const file = new File([blob], nombre, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: nombre }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      descargar(blob, nombre);
    };
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(datos.slice(0)) }).promise;
    const cont = capa.querySelector('#visor-paginas');
    cont.innerHTML = '';
    const ancho = Math.min(cont.clientWidth || window.innerWidth, 900) - 16;
    const escalaPantalla = Math.min(window.devicePixelRatio || 1, 2);
    for (let n = 1; n <= pdf.numPages; n++) {
      if (!capa.isConnected) return;                       // el usuario cerró el visor
      const pagina = await pdf.getPage(n);
      const base = pagina.getViewport({ scale: 1 });
      const vp = pagina.getViewport({ scale: (ancho / base.width) * escalaPantalla });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
      canvas.style.width = Math.floor(vp.width / escalaPantalla) + 'px';
      canvas.setAttribute('aria-label', `Página ${n} de ${pdf.numPages}`);
      cont.appendChild(canvas);
      await pagina.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    }
    const pie = document.createElement('p'); pie.className = 'visor-estado';
    pie.textContent = pdf.numPages === 1 ? '1 página' : `${pdf.numPages} páginas`;
    cont.appendChild(pie);
  } catch (e) {
    if (!capa.isConnected) { toast(e.message || 'No se pudo abrir el PDF.', 8000); return; }
    const msg = /404/.test(e.message || '') ? 'El archivo ya no está en Google Drive (puede haber sido borrado o movido a la papelera).'
      : /403/.test(e.message || '') ? 'No hay permiso para abrir este archivo con la cuenta conectada. Use "Abrir en Google Drive".'
      : e.message || 'No se pudo abrir el PDF.';
    estado(msg);
  }
}
