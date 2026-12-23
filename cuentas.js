/* Cuentas (instituciones), partners, contactos y actividades.
   Cuentas y partners comparten la estructura; los textos, tipos y etapas salen de CLASES (app.js). */
'use strict';

/* ---------- Cálculos ---------- */
const ultimaActividad = c => (actividadesDe(c)[0] || {}).fecha || '';
const seguimientosPendientes = c => actividadesDe(c).filter(a => a.segFecha && !a.segHecho);
function proximoSeguimiento(c) {
  return [...seguimientosPendientes(c).map(a => a.segFecha), ...accionesPendientes(c).map(x => x.fecha)].sort()[0] || '';
}
const decisores = c => contactosDe(c).filter(x => x.rol === 'decisor');
const nombresContactos = (c, ids) => contactosDe(c).filter(x => (ids || []).includes(x.id)).map(x => x.nombre);

function estadoSeguimiento(fecha) {
  if (!fecha) return null;
  const d = diasEntre(hoy(), fecha);
  if (d < 0) return { cls: 'late', txt: `Seguimiento vencido (${fmtFecha(fecha)})` };
  if (d === 0) return { cls: 'warn', txt: 'Seguimiento hoy' };
  if (d <= 3) return { cls: 'warn', txt: `Seguimiento: ${fmtFecha(fecha)}` };
  return { cls: 'info', txt: `Seguimiento: ${fmtFecha(fecha)}` };
}
const clsEtapa = k => (['cliente', 'activa'].includes(k) ? '' : ['perdida', 'pausada'].includes(k) ? 'neutral' : 'info');

/* ---------- Lista de cuentas ---------- */
const estadoBase = () => ({ filtro: '', tipo: '', etapa: '', provincia: '', orden: 'seguimiento' });
const estadosLista = { cuenta: estadoBase(), partner: estadoBase() };

function renderCuentas(clase = 'cuenta') {
  if (clase === 'cuenta' && vistaCuentas === 'prospectos') return renderProspectos();
  const P = CLASES[clase];
  const estadoLista = estadosLista[clase];
  const repintar = () => renderCuentas(clase);
  seccion = P.sec;
  setHeader(P.titulo, null);
  const todas = registros(clase);
  const q = estadoLista.filtro.trim().toLowerCase();
  const lista = todas
    .filter(c => (!estadoLista.tipo || c.tipo === estadoLista.tipo) && (!estadoLista.etapa || c.etapa === estadoLista.etapa) &&
      (!estadoLista.provincia || c.provincia === estadoLista.provincia))
    .filter(c => !q || [c.nombre, c.tipo, c.ciudad, c.provincia, c.cuit, c.notas, ...actividadesDe(c).map(a => a.datos?.cliente || ''),
      ...contactosDe(c).map(x => `${x.nombre} ${x.cargo || ''} ${x.email || ''}`)]
      .join(' ').toLowerCase().includes(q))
    .sort((a, b) => {
      if (estadoLista.orden === 'nombre') return a.nombre.localeCompare(b.nombre, 'es');
      if (estadoLista.orden === 'reciente') return ultimaActividad(b).localeCompare(ultimaActividad(a)) || a.nombre.localeCompare(b.nombre, 'es');
      const sa = proximoSeguimiento(a) || '9999', sb = proximoSeguimiento(b) || '9999';
      return sa.localeCompare(sb) || a.nombre.localeCompare(b.nombre, 'es');
    });
  const vencidos = todas.filter(c => { const s = proximoSeguimiento(c); return s && s <= hoy(); }).length;
  const provs = unicos(todas.map(c => c.provincia));

  view.innerHTML = `
    ${bannerInstalar()}
    ${clase === 'cuenta' ? pestanasCuentas() : ''}
    <div class="actions">
      <button class="btn primary" id="btn-nueva">+ ${P.nuevo}</button>
      <button class="btn" id="btn-act-rapida" ${todas.length ? '' : 'disabled'}>+ Actividad</button>
    </div>
    ${todas.length ? `
      <input class="search" id="buscar" type="search" placeholder="${esc(P.buscarPh)}" value="${esc(estadoLista.filtro)}">
      <div class="chips scroll" role="group" aria-label="Filtrar por etapa">
        <button class="chip ${!estadoLista.etapa ? 'on' : ''}" data-etapa="">Todas (${todas.length})</button>
        ${P.etapas.map(([k, l]) => { const n = todas.filter(c => c.etapa === k).length; return n ? `<button class="chip ${estadoLista.etapa === k ? 'on' : ''}" data-etapa="${k}">${esc(l)} (${n})</button>` : ''; }).join('')}
      </div>
      <div class="grid2 filtros">
        <select class="field compact" id="f-tipo" aria-label="${esc(P.tipoL)}"><option value="">Todos los tipos</option>
          ${unicos([...P.tipos, ...todas.map(c => c.tipo)]).filter(t => todas.some(c => c.tipo === t)).map(t => `<option ${t === estadoLista.tipo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <select class="field compact" id="f-prov" aria-label="Provincia"><option value="">Todas las provincias</option>
          ${provs.map(p => `<option ${p === estadoLista.provincia ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
      </div>
      <div class="segmented" role="group" aria-label="Ordenar">
        ${[['seguimiento', 'Seguimiento'], ['reciente', 'Última actividad'], ['nombre', 'Nombre']].map(([k, l]) =>
          `<button data-orden="${k}" class="${estadoLista.orden === k ? 'on' : ''}">${l}</button>`).join('')}
      </div>
      <div class="summary"><span>${lista.length} de ${todas.length} ${P.uno}(s)</span><span>${vencidos} pendiente(s) para hoy o vencido(s)</span></div>
      <div id="lista">${lista.map(itemCuenta).join('') || '<div class="empty">Sin resultados.</div>'}</div>
    ` : `<div class="empty">${P.vacio}</div>`}
    ${piePrivacidad()}
  `;
  if (clase === 'cuenta') conectarPestanasCuentas();
  $('#btn-nueva').onclick = () => renderFormCuenta(null, clase);
  $('#btn-act-rapida').onclick = () => renderElegirCuentaActividad(clase);
  conectarInstalar();
  const b = $('#buscar');
  if (b) b.oninput = () => {
    estadoLista.filtro = b.value;
    const pos = b.selectionStart; repintar();
    const nb = $('#buscar'); nb.focus(); nb.setSelectionRange(pos, pos);
  };
  if ($('#f-tipo')) $('#f-tipo').onchange = e => { estadoLista.tipo = e.target.value; repintar(); };
  if ($('#f-prov')) $('#f-prov').onchange = e => { estadoLista.provincia = e.target.value; repintar(); };
  view.querySelectorAll('[data-etapa]').forEach(el => (el.onclick = () => { estadoLista.etapa = el.dataset.etapa; repintar(); }));
  view.querySelectorAll('[data-orden]').forEach(el => (el.onclick = () => { estadoLista.orden = el.dataset.orden; repintar(); }));
  view.querySelectorAll('.doc-item').forEach(el => (el.onclick = () => renderCuenta(el.dataset.id)));
}

function itemCuenta(c) {
  const seg = estadoSeguimiento(proximoSeguimiento(c));
  const dec = decisores(c).length;
  return `
    <button class="doc-item" data-id="${c.id}">
      <div class="info">
        <div class="name">${esc(c.nombre)}</div>
        <div class="sub">${esc([c.tipo, c.ciudad, c.provincia].filter(Boolean).join(' · '))}</div>
        <div class="pills">
          <span class="pill ${clsEtapa(c.etapa)}">${esc(etapaTxt(c.etapa))}</span>
          ${seg ? `<span class="pill ${seg.cls}">${esc(seg.txt)}</span>` : ''}
          <span class="pill neutral">${contactosDe(c).length} contacto(s)${dec ? ` · ${dec} decisor(es)` : ''}</span>
        </div>
      </div>
      <div class="count"><b>${actividadesDe(c).length}</b><small>actividades</small></div>
    </button>`;
}

/* Actividad rápida: elegir la cuenta. */
function renderElegirCuentaActividad(clase = 'cuenta') {
  const P = CLASES[clase];
  setHeader('Nueva actividad', () => irInicio());
  view.innerHTML = `
    <p class="hint">Elija ${P.una} para registrar la actividad.</p>
    <input class="search" id="buscar-c" type="search" placeholder="Buscar ${P.uno}">
    <div id="lista-c"></div>`;
  const pintar = () => {
    const q = $('#buscar-c').value.trim().toLowerCase();
    const l = registros(clase).filter(c => !q || c.nombre.toLowerCase().includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    $('#lista-c').innerHTML = l.map(c => `<button class="doc-item" data-id="${c.id}"><div class="info"><div class="name">${esc(c.nombre)}</div>
      <div class="sub">${esc([c.tipo, c.ciudad].filter(Boolean).join(' · '))}</div></div></button>`).join('') || '<div class="empty">Sin resultados.</div>';
    $('#lista-c').querySelectorAll('.doc-item').forEach(el => (el.onclick = () =>
      renderFormActividad(el.dataset.id, null, null, () => renderCuenta(el.dataset.id))));
  };
  $('#buscar-c').oninput = pintar; pintar();
  setTimeout(() => $('#buscar-c').focus(), 50);
}

/* ---------- Ficha de la cuenta ---------- */
function renderCuenta(id) {
  const c = findCuenta(id);
  if (!c) { irInicio(); return; }
  const volver = () => renderCuenta(id);
  setHeader(c.nombre, () => irInicio());
  const acts = actividadesDe(c);
  const tiposPresentes = [...new Set(acts.map(a => a.tipo))];
  const filtro = renderCuenta.filtro?.[id] || '';
  const actsVis = acts.filter(a => !filtro || a.tipo === filtro);
  const P = perfil(c);

  view.innerHTML = `
    <div class="card">
      <div class="row-between"><div class="label">${esc(c.tipo || P.tipoDef)}</div>
        <select class="field compact auto" id="etapa" aria-label="${esc(P.etapaL)}">
          ${P.etapas.map(([k, l]) => `<option value="${k}" ${k === c.etapa ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <h2 class="titulo-cuenta">${esc(c.nombre)}</h2>
      ${ubicacionTexto(c) ? `<div class="value">${esc(ubicacionTexto(c))}</div>` : ''}
      ${c.cuit ? `<div class="value"><span class="label">CUIT</span> ${esc(c.cuit)}</div>` : ''}
      ${c.web ? `<div class="value"><a href="${esc(/^https?:/i.test(c.web) ? c.web : 'https://' + c.web)}" target="_blank" rel="noopener">${esc(c.web)}</a></div>` : ''}
      ${c.interes.length ? `<div class="label">${esc(P.interesL)}</div><div class="pills mb">${c.interes.map(p => `<span class="pill info">${esc(p)}</span>`).join('')}</div>` : ''}
      ${c.notas ? `<div class="label">Notas</div><div class="value pre">${esc(c.notas)}</div>` : ''}
      ${botonesComunicacion({ email: c.email, celular: c.celular, telefono: c.telefono }, 'inst')}
      <div class="actions mt0">
        <button class="btn" id="editar">Editar datos</button>
        <button class="btn" id="ficha">Ficha PDF</button>
      </div>
    </div>

    <div class="card">
      <div class="row-between"><h2>Contactos (${contactosDe(c).length})</h2>
        <button class="btn small primary" id="nuevo-contacto">+ Contacto</button></div>
      ${contactosDe(c).sort(ordenContactos).map(x => `
        <div class="contacto">
          <div class="row-between">
            <div class="info">
              <div class="name">${esc(x.nombre)}</div>
              <div class="sub">${esc([x.cargo, x.area].filter(Boolean).join(' · ') || 'Sin cargo indicado')}</div>
            </div>
            ${x.rol ? `<span class="pill ${x.rol === 'decisor' ? 'decisor' : x.rol === 'influye' ? 'warn' : 'neutral'}">${esc(rolTxt(x.rol))}</span>` : ''}
          </div>
          ${[x.email, x.celular, x.telefono].filter(Boolean).length ? `<div class="sub small">${esc([x.email, x.celular && 'Cel. ' + x.celular, x.telefono && 'Tel. ' + x.telefono].filter(Boolean).join(' · '))}</div>` : ''}
          ${x.notas ? `<div class="sub small pre">${esc(x.notas)}</div>` : ''}
          ${botonesComunicacion(x, x.id, true)}
        </div>`).join('') || '<p class="hint">Sin contactos. Agregue uno con <b>+ Contacto</b>.</p>'}
    </div>

    ${bloqueProspectosCuenta(c)}

    <div class="card">
      <div class="row-between"><h2>Próximas acciones (${accionesPendientes(c).length})</h2>
        <button class="btn small primary" id="nueva-accion">+ Acción</button></div>
      ${accionesPendientes(c).map(x => itemAccion(c, x)).join('') || '<p class="hint">Sin acciones pendientes. Use <b>+ Acción</b> para agendar una llamada, videollamada o reunión con fecha y recordatorio.</p>'}
    </div>

    <div class="card">
      <div class="row-between"><h2>Actividades (${acts.length})</h2>
        <button class="btn small primary" id="nueva-act">+ Actividad</button></div>
      ${tiposPresentes.length > 1 ? `<div class="chips scroll mb">
        <button class="chip ${!filtro ? 'on' : ''}" data-ft="">Todas</button>
        ${tiposPresentes.map(t => `<button class="chip ${filtro === t ? 'on' : ''}" data-ft="${t}">${esc(tipoActTxt(t))}</button>`).join('')}</div>` : ''}
      ${actsVis.map(a => itemActividad(c, a)).join('') || '<p class="hint">Sin actividades registradas.</p>'}
    </div>

    <button class="btn danger" id="borrar">Eliminar ${P.uno}</button>`;

  $('#etapa').onchange = e => { c.etapa = e.target.value; tocar(c); save(); toast(`Etapa: ${etapaTxt(c.etapa)}.`); };
  $('#editar').onclick = () => renderFormCuenta(id, claseDe(c));
  $('#ficha').onclick = () => fichaCuentaPDF(c);
  $('#nuevo-contacto').onclick = () => renderFormContacto(id, null);
  $('#nueva-act').onclick = () => renderFormActividad(id, null, null, volver);
  $('#nueva-accion').onclick = () => renderFormAccion(id, null, volver);
  conectarAcciones(view, volver);
  conectarProspectosCuenta(c);
  view.querySelectorAll('[data-ft]').forEach(b => (b.onclick = () => { renderCuenta.filtro = { ...(renderCuenta.filtro || {}), [id]: b.dataset.ft }; renderCuenta(id); }));
  view.querySelectorAll('[data-editar-contacto]').forEach(b => (b.onclick = () => renderFormContacto(id, b.dataset.editarContacto)));
  view.querySelectorAll('[data-act]').forEach(b => (b.onclick = e => {
    if (e.target.closest('[data-hecho]')) return;
    renderFormActividad(id, b.dataset.act, null, volver);
  }));
  view.querySelectorAll('[data-hecho]').forEach(b => (b.onclick = () => {
    const a = c.actividades.find(x => x.id === b.dataset.hecho);
    a.segHecho = true; tocar(a); tocar(c); save(); toast('Seguimiento marcado como hecho.'); volver();
  }));
  conectarComunicacion(c, volver);
  $('#borrar').onclick = () => {
    if (!confirm(`¿Eliminar ${P.una === 'una cuenta' ? 'la cuenta' : 'el partner'} "${c.nombre}" con sus contactos y actividades? Esta acción no se puede deshacer.`)) return;
    c.borrado = true; c.contactos = []; c.actividades = []; c.acciones = []; tocar(c); save(); toast(P.eliminado); irInicio();
  };
}

const ordenContactos = (a, b) => (['decisor', 'influye', 'no', ''].indexOf(a.rol || '') - ['decisor', 'influye', 'no', ''].indexOf(b.rol || '')) || a.nombre.localeCompare(b.nombre, 'es');

/* Botones de correo, WhatsApp y llamada. Sólo se muestran los que tienen dato cargado. */
function botonesComunicacion(x, ref, conEditar) {
  const b = [];
  if (x.email) b.push(`<button class="btn small mail" data-mail="${esc(ref)}">Correo</button>`);
  if (x.celular) b.push(`<button class="btn small wa" data-wa="${esc(ref)}">WhatsApp</button>`);
  const tel = x.telefono || x.celular;
  if (tel) b.push(`<a class="btn small" href="tel:${esc(String(tel).replace(/[^\d+]/g, ''))}">Llamar</a>`);
  if (conEditar) b.push(`<button class="btn small" data-editar-contacto="${esc(ref)}">Editar</button>`);
  return b.length ? `<div class="com-btns">${b.join('')}</div>` : '';
}

function conectarComunicacion(c, volver) {
  const datosDe = ref => (ref === 'inst' ? { nombre: '', email: c.email, celular: c.celular, ids: [] } : (() => {
    const x = contactosDe(c).find(k => k.id === ref); return { ...x, ids: [x.id] };
  })());
  view.querySelectorAll('[data-mail]').forEach(b => (b.onclick = () => {
    const x = datosDe(b.dataset.mail);
    const asunto = `Alveon – ${c.nombre}`;
    abrirCorreo({ to: [x.email], asunto, cuerpo: cuerpoBase(x.nombre) });
    toast('Correo abierto.', 'Registrar actividad', () => { registrarComunicacion(c, 'email', x.ids, { asunto }); volver(); });
  }));
  view.querySelectorAll('[data-wa]').forEach(b => (b.onclick = () => {
    const x = datosDe(b.dataset.wa);
    abrirWhatsApp(x.celular, `${x.nombre ? 'Hola ' + x.nombre.split(' ')[0] + ', ' : 'Hola, '}le escribo de Alveon. `);
    toast('WhatsApp abierto.', 'Registrar actividad', () => { registrarComunicacion(c, 'whatsapp', x.ids); volver(); });
  }));
}

/* Resumen de una actividad en la ficha de la cuenta. */
function resumenDatos(a) {
  const d = a.datos || {};
  const partes = [];
  if (d.cliente) partes.push(d.cliente);
  if (d.tipoAcuerdo) partes.push(d.tipoAcuerdo);
  if (d.rolAlveon) partes.push(`Alveon: ${d.rolAlveon.toLowerCase()}`);
  if (d.numero) partes.push(`N.º ${d.numero}`);
  if (d.modalidad) partes.push(d.modalidad);
  if (d.canal) partes.push(d.canal);
  if (d.productos?.length) partes.push(d.productos.join(', '));
  if (d.cantidad) partes.push(`${d.cantidad} u.`);
  if (d.monto !== '' && d.monto != null) partes.push(fmtMonto(d.monto, d.moneda) + (a.tipo === 'alquiler' ? ' por mes' : ''));
  if (d.apertura) partes.push(`Apertura ${fmtFecha(d.apertura)}`);
  if (d.validez) partes.push(`Válida hasta ${fmtFecha(d.validez)}`);
  const per = a.tipo === 'acuerdo' ? 'Vigencia' : 'Contrato';
  if (d.inicio && d.fin) partes.push(`${per} ${fmtFecha(d.inicio)} a ${fmtFecha(d.fin)}`);
  else if (d.inicio) partes.push(`${per} desde ${fmtFecha(d.inicio)}`);
  else if (d.fin) partes.push(`${per} hasta ${fmtFecha(d.fin)}`);
  if (d.equipo) partes.push(d.equipo + (d.serie ? ` (serie ${d.serie})` : ''));
  else if (d.serie) partes.push(`Serie ${d.serie}`);
  if (d.vence) partes.push(`Garantía hasta ${fmtFecha(d.vence)}`);
  if (d.comprobante) partes.push(d.comprobante);
  if (d.lugar) partes.push(d.lugar);
  if (d.tema) partes.push(d.tema);
  if (d.asunto) partes.push(`«${d.asunto}»`);
  if (d.resultado) partes.push(`Resultado: ${d.resultado.toLowerCase()}`);
  if (d.destinatarios) partes.push(`${d.destinatarios} destinatario(s)`);
  if (d.asistentes) partes.push(`${d.asistentes} asistente(s)`);
  return partes.join(' · ');
}

function clsEstado(e) {
  if (['Aceptada', 'Adjudicada', 'Resuelto', 'Respondida', 'Vigente', 'Cerrada', 'Ganada', 'Firmado'].includes(e)) return '';
  if (['Rechazada', 'No adjudicada', 'Desierta', 'Perdida', 'Vencido', 'Rescindido'].includes(e)) return 'late';
  return 'warn';
}

function itemActividad(c, a) {
  const d = a.datos || {};
  const seg = a.segFecha && !a.segHecho ? estadoSeguimiento(a.segFecha) : null;
  const nombres = nombresContactos(c, a.contactos);
  return `
    <div class="visit act" data-act="${a.id}" role="button" tabindex="0">
      <div class="meta"><span>${fmtFecha(a.fecha)} · ${esc(tipoActTxt(a.tipo))}</span>
        ${d.estado ? `<span class="pill ${clsEstado(d.estado)}">${esc(d.estado)}</span>` : ''}</div>
      ${resumenDatos(a) ? `<p>${esc(resumenDatos(a))}</p>` : ''}
      ${nombres.length ? `<p>Con: ${esc(nombres.join(', '))}</p>` : ''}
      ${a.detalle ? `<p class="pre">${esc(a.detalle)}</p>` : ''}
      ${a.segFecha ? `<div class="pills">${seg ? `<span class="pill ${seg.cls}">${esc(seg.txt)}${a.segTexto ? ': ' + esc(a.segTexto) : ''}</span>
        <button class="btn small" data-hecho="${a.id}">Marcar hecho</button>` :
        `<span class="pill neutral">Seguimiento hecho${a.segTexto ? ': ' + esc(a.segTexto) : ''}</span>`}</div>` : ''}
    </div>`;
}

/* ---------- Próximas acciones ---------- */
function itemAccion(c, x, conNombre) {
  const nombres = nombresContactos(c, x.contactos);
  return `
    <div class="visit accion" data-accion="${c.id}|${x.id}" role="button" tabindex="0">
      ${conNombre ? `<div class="name">${esc(c.nombre)}${claseDe(c) === 'partner' ? ' <span class="pill neutral">Partner</span>' : ''}</div>` : ''}
      <div class="meta"><span>${esc(x.tipo || 'Acción')}${x.hora ? ' · ' + esc(x.hora) + ' h' : ''}</span></div>
      <p>${esc(x.texto)}</p>
      ${nombres.length ? `<p>Con: ${esc(nombres.join(', '))}</p>` : ''}
      <div class="pills">${pillFecha(x.fecha, 'Fecha')}
        <button class="btn small" data-accion-hecha="${c.id}|${x.id}">Hecha</button>
        <button class="btn small" data-accion-cal="${c.id}|${x.id}">Google Calendar</button></div>
    </div>`;
}

/* Botones de las acciones (en la ficha y en la agenda). */
function conectarAcciones(cont, volver) {
  const par = s => { const [cid, xid] = s.split('|'); const c = findCuenta(cid); return { c, x: c.acciones.find(k => k.id === xid) }; };
  cont.querySelectorAll('[data-accion]').forEach(el => (el.onclick = e => {
    if (e.target.closest('button')) return;
    const { c, x } = par(el.dataset.accion); renderFormAccion(c.id, x.id, volver);
  }));
  cont.querySelectorAll('[data-accion-cal]').forEach(b => (b.onclick = () => { const { c, x } = par(b.dataset.accionCal); abrirCalendario(c, x); }));
  cont.querySelectorAll('[data-accion-hecha]').forEach(b => (b.onclick = () => {
    const { c, x } = par(b.dataset.accionHecha);
    x.hecha = true; x.actualizado = ahora(); tocar(c); save();
    const tipoAct = { Llamada: 'llamada', Videollamada: 'reunion', 'Reunión': 'reunion', Correo: 'email', WhatsApp: 'whatsapp' }[x.tipo] || 'otra';
    const inicial = { contactos: x.contactos, detalle: x.texto, ...(x.tipo === 'Videollamada' ? { modalidad: 'Virtual' } : {}) };
    toast('Acción marcada como hecha.', 'Registrar actividad', () => renderFormActividad(c.id, null, tipoAct, volver, inicial));
    volver();
  }));
}

/* Abre Google Calendar con el evento cargado; Google Calendar avisa según los recordatorios de la cuenta. */
function abrirCalendario(c, x) {
  const f = x.fecha.replace(/-/g, '');
  let fechas;
  if (x.hora) {
    const [h, m] = x.hora.split(':').map(Number);
    const fin = new Date(2000, 0, 1, h, m + 30);
    const finDia = fin.getDate() > 1 ? sumarDias(x.fecha, 1).replace(/-/g, '') : f;
    const hhmm = d => `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
    fechas = `${f}T${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00/${finDia}T${hhmm(fin)}`;
  } else fechas = `${f}/${sumarDias(x.fecha, 1).replace(/-/g, '')}`;
  const nombres = nombresContactos(c, x.contactos);
  const detalle = [x.texto, nombres.length ? 'Con: ' + nombres.join(', ') : '', `${perfil(c).uno === 'cuenta' ? 'Cuenta' : 'Partner'}: ${c.nombre}`, 'Registrado en Alveon B2B'].filter(Boolean).join('\n');
  const p = new URLSearchParams({ action: 'TEMPLATE', text: `${x.tipo || 'Acción'} – ${c.nombre}`, dates: fechas, details: detalle });
  if (x.hora) p.set('ctz', Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Argentina/Buenos_Aires');
  window.open(`https://calendar.google.com/calendar/render?${p}`, '_blank', 'noopener');
}

function renderFormAccion(cuentaId, accionId, volver) {
  const c = findCuenta(cuentaId);
  const x = accionId ? c.acciones.find(k => k.id === accionId) : null;
  volver = volver || (() => renderCuenta(cuentaId));
  setHeader(x ? 'Editar acción' : 'Nueva acción', volver);
  const campos = [
    { k: 'tipo', l: 'Tipo de acción', t: 'choice', req: true, ops: TIPOS_ACCION, def: 'Llamada' },
    { k: 'fecha', l: 'Fecha', t: 'date', req: true, def: sumarDias(hoy(), 1) },
    { k: 'hora', l: 'Hora', t: 'time', hint: 'Opcional. Sin hora, el recordatorio se agenda para todo el día.' },
    { k: 'texto', l: 'Qué hay que hacer', t: 'textarea', req: true, ph: 'Por ejemplo: coordinar una llamada o videollamada para revisar la propuesta conjunta.' },
    { k: 'contactos', l: 'Con quién', t: 'multi', ops: contactosDe(c).sort(ordenContactos).map(k => [k.id, k.nombre]), vacio: 'No hay contactos cargados.' }
  ];
  const val = x || {};
  view.innerHTML = `
    <p class="hint">${esc(c.nombre)}</p>
    <form class="card" id="faccion" novalidate>
      <h2>${x ? 'Editar acción' : 'Próxima acción'}</h2>
      ${campos.map(f => campoHTML(f, val[f.k] !== undefined ? val[f.k] : f.def, 'p')).join('')}
      <div class="chips" id="acc-rapida">
        ${[[0, 'Hoy'], [1, 'Mañana'], [7, 'En 1 semana']].map(([n, l]) => `<button type="button" class="chip" data-dias="${n}">${l}</button>`).join('')}
        <button type="button" class="chip" data-lunes="1">Próximo lunes</button>
      </div>
      <label class="check"><input type="checkbox" id="p-cal" ${x ? '' : 'checked'}> Agregar el recordatorio a Google Calendar al guardar</label>
      ${x ? '<label class="check"><input type="checkbox" id="p-hecha"> Acción hecha</label>' : ''}
      <div class="wizard-nav">
        <button type="button" class="btn" id="cancelar">Cancelar</button>
        <button type="submit" class="btn primary">Guardar</button>
      </div>
      ${x ? '<button type="button" class="btn danger mt" id="borrar">Eliminar acción</button>' : ''}
    </form>`;
  conectarCampos(view);
  $('[data-campo="p-fecha"]').appendChild($('#acc-rapida'));
  view.querySelectorAll('[data-dias]').forEach(b => (b.onclick = () => { $('#p-fecha').value = sumarDias(hoy(), Number(b.dataset.dias)); }));
  $('[data-lunes]').onclick = () => {
    const d = new Date(); const n = ((8 - d.getDay()) % 7) || 7; $('#p-fecha').value = sumarDias(hoy(), n);
  };
  $('#cancelar').onclick = volver;
  $('#faccion').onsubmit = e => {
    e.preventDefault();
    const v = leerCampos(campos, 'p');
    if (!v) return;
    const reg = { ...v, hecha: $('#p-hecha') ? $('#p-hecha').checked : false, actualizado: ahora() };
    let acc = x;
    if (x) Object.assign(x, reg);
    else { acc = { id: uid(), ...reg, creado: ahora() }; c.acciones.push(acc); }
    tocar(c); save();
    if ($('#p-cal').checked) abrirCalendario(c, acc);
    toast(x ? 'Acción actualizada.' : 'Acción agendada.');
    volver();
  };
  if ($('#borrar')) $('#borrar').onclick = () => {
    if (!confirm('¿Eliminar esta acción?')) return;
    Object.assign(x, { borrado: true, actualizado: ahora() }); tocar(c); save(); toast('Acción eliminada.'); volver();
  };
}

/* ---------- Formulario de cuenta ---------- */
function camposCuenta(clase = 'cuenta') {
  const P = CLASES[clase];
  return [
    { k: 'nombre', l: P.nombreL, t: 'text', req: true, ph: P.nombrePh },
    { k: 'tipo', l: P.tipoL, t: 'select', req: true, ops: P.tipos },
    { k: 'etapa', l: P.etapaL, t: 'select', req: true, ops: P.etapas, def: P.etapaDef },
    { k: 'provincia', l: 'Provincia', t: 'select', ops: PROVINCIAS },
    { k: 'ciudad', l: 'Ciudad o localidad', t: 'text', sugFn: () => unicos(todas().map(c => c.ciudad)) },
    { k: 'direccion', l: 'Dirección', t: 'text' },
    { k: 'telefono', l: P.telL, t: 'tel' },
    { k: 'celular', l: P.waL, t: 'tel', hint: 'Con código de país y de área, por ejemplo: +54 9 11 1234 5678.' },
    { k: 'email', l: 'Correo general', t: 'email' },
    { k: 'web', l: 'Sitio web', t: 'text' },
    { k: 'cuit', l: 'CUIT', t: 'text' },
    { k: 'interes', l: P.interesL, t: 'multi', opsFn: () => productos() },
    { k: 'notas', l: 'Notas', t: 'textarea' }
  ];
}

function camposContacto(pref) {
  return [
    { k: 'nombre', l: 'Nombre y apellido', t: 'text', req: pref !== 'pc' },
    { k: 'cargo', l: 'Posición o cargo', t: 'text', sugFn: () => unicos([...CARGOS, ...todas().flatMap(c => contactosDe(c).map(x => x.cargo))]) },
    { k: 'area', l: 'Área o servicio', t: 'text', ph: 'Compras, Auditoría, Neumonología…' },
    { k: 'rol', l: '¿Es decisor?', t: 'choice', ops: ROLES },
    { k: 'email', l: 'Correo electrónico', t: 'email' },
    { k: 'celular', l: 'Celular (WhatsApp)', t: 'tel', hint: 'Con código de país y de área, por ejemplo: +54 9 11 1234 5678. Puede quedar vacío.' },
    { k: 'telefono', l: 'Teléfono fijo o interno', t: 'tel' },
    { k: 'notas', l: 'Notas', t: 'textarea' }
  ];
}

function renderFormCuenta(id, clase = 'cuenta') {
  const c = id ? findCuenta(id) : null;
  if (c) clase = claseDe(c);
  const P = CLASES[clase];
  const volver = c ? () => renderCuenta(id) : () => irInicio();
  setHeader(c ? `Editar ${P.uno}` : P.nuevo, volver);
  const campos = camposCuenta(clase);
  const val = c || { etapa: P.etapaDef, interes: [] };
  const cc = camposContacto('pc');
  view.innerHTML = `
    <form class="card" id="fcuenta" novalidate>
      ${campos.map(x => campoHTML(x, val[x.k] ?? x.def, 'f')).join('')}
      ${c ? '' : `<h2 class="mt">Primer contacto <span class="hint">(opcional)</span></h2>
        <p class="hint">Puede agregar más contactos después desde la ficha.</p>
        ${cc.map(x => campoHTML(x, '', 'pc')).join('')}`}
      <div class="wizard-nav">
        <button type="button" class="btn" id="cancelar">Cancelar</button>
        <button type="submit" class="btn primary">Guardar</button>
      </div>
    </form>`;
  conectarCampos(view);
  $('#cancelar').onclick = volver;
  if (!c) $('#f-nombre').focus();
  $('#fcuenta').onsubmit = e => {
    e.preventDefault();
    const v = leerCampos(campos, 'f');
    if (!v) return;
    const dup = registros(clase).find(x => x.id !== id && x.nombre.trim().toLowerCase() === v.nombre.toLowerCase());
    if (dup && !confirm(`Ya existe un registro llamado "${dup.nombre}". ¿Guardar de todos modos?`)) return;
    if (c) {
      Object.assign(c, v); tocar(c); save(); toast(P.actualizado); renderCuenta(id);
      return;
    }
    let primero = null;
    const vc = leerCampos(cc, 'pc');
    if (!vc) return;
    if (Object.values(vc).some(x => x !== '')) {
      if (!vc.nombre) { $('#pc-nombre-err').textContent = 'Indique el nombre del contacto o deje vacíos sus datos.'; $('#pc-nombre').focus(); return; }
      primero = { id: uid(), ...vc, creado: ahora(), actualizado: ahora() };
    }
    const nueva = { id: uid(), clase, ...v, contactos: primero ? [primero] : [], actividades: [], acciones: [], creado: ahora(), actualizado: ahora() };
    db.cuentas.push(nueva); save();
    toast(P.creado);
    renderCuenta(nueva.id);
  };
}

/* ---------- Formulario de contacto ---------- */
function renderFormContacto(cuentaId, contactoId) {
  const c = findCuenta(cuentaId);
  const x = contactoId ? contactosDe(c).find(k => k.id === contactoId) : null;
  const volver = () => renderCuenta(cuentaId);
  setHeader(x ? 'Editar contacto' : 'Nuevo contacto', volver);
  const campos = camposContacto('k');
  view.innerHTML = `
    <p class="hint">${esc(c.nombre)}</p>
    <form class="card" id="fcont" novalidate>
      ${campos.map(f => campoHTML(f, x ? x[f.k] : '', 'k')).join('')}
      <div class="wizard-nav">
        <button type="button" class="btn" id="cancelar">Cancelar</button>
        <button type="submit" class="btn primary">Guardar</button>
      </div>
      ${x ? '<button type="button" class="btn danger mt" id="borrar">Eliminar contacto</button>' : ''}
    </form>`;
  conectarCampos(view);
  $('#cancelar').onclick = volver;
  if (!x) $('#k-nombre').focus();
  $('#fcont').onsubmit = e => {
    e.preventDefault();
    const v = leerCampos(campos, 'k');
    if (!v) return;
    if (x) Object.assign(x, v, { actualizado: ahora() });
    else c.contactos.push({ id: uid(), ...v, creado: ahora(), actualizado: ahora() });
    tocar(c); save(); toast(x ? 'Contacto actualizado.' : 'Contacto agregado.'); volver();
  };
  if ($('#borrar')) $('#borrar').onclick = () => {
    if (!confirm(`¿Eliminar a ${x.nombre} de los contactos?`)) return;
    Object.assign(x, { borrado: true, actualizado: ahora() }); tocar(c); save(); toast('Contacto eliminado.'); volver();
  };
}

/* ---------- Formulario de actividad ---------- */
function renderFormActividad(cuentaId, actId, tipoInicial, volver, inicial) {
  const c = findCuenta(cuentaId);
  const a = actId ? c.actividades.find(x => x.id === actId) : null;
  volver = volver || (() => renderCuenta(cuentaId));
  const tipo = a ? a.tipo : tipoInicial;
  setHeader(a ? 'Editar actividad' : 'Nueva actividad', volver);

  if (!tipo) {
    const grupos = perfil(c).gruposAct;
    view.innerHTML = `<p class="hint">${esc(c.nombre)} · ¿Qué tipo de actividad desea registrar?</p>
      ${grupos.map(([g, ts]) => `<div class="card"><h2>${g}</h2><div class="tipo-grid">
        ${ts.map(t => `<button class="btn" data-tipo="${t}">${esc(tipoActTxt(t))}</button>`).join('')}</div></div>`).join('')}`;
    view.querySelectorAll('[data-tipo]').forEach(b => (b.onclick = () => renderFormActividad(cuentaId, null, b.dataset.tipo, volver, inicial)));
    return;
  }

  const def = TIPOS_ACT[tipo] || TIPOS_ACT.otra;
  const conts = contactosDe(c).sort(ordenContactos);
  const comunes = [
    { k: 'fecha', l: 'Fecha', t: 'date', req: true, def: hoy() },
    { k: 'contactos', l: 'Contactos que participaron', t: 'multi', ops: conts.map(x => [x.id, x.nombre + (x.rol === 'decisor' ? ' (decisor)' : '')]),
      vacio: 'No hay contactos cargados.' }
  ];
  const propios = def.campos;
  const finales = [
    { k: 'detalle', l: 'Detalle', t: 'textarea', ph: 'Temas tratados, acuerdos, requerimientos, observaciones.' },
    { k: 'segFecha', l: 'Fecha de seguimiento', t: 'date', hint: 'Aparece en la agenda como recordatorio.' },
    { k: 'segTexto', l: 'Próximo paso', t: 'text', ph: 'Por ejemplo: llamar para conocer el resultado de la evaluación' }
  ];
  const valores = a ? { ...a.datos, fecha: a.fecha, contactos: a.contactos, detalle: a.detalle, segFecha: a.segFecha, segTexto: a.segTexto } : { ...(inicial || {}) };
  const valor = f => (valores[f.k] !== undefined ? valores[f.k] : f.def);

  view.innerHTML = `
    <p class="hint">${esc(c.nombre)}</p>
    <form class="card" id="fact" novalidate>
      <h2>${esc(def.l)}</h2>
      ${comunes.map(f => campoHTML(f, valor(f), 'a')).join('')}
      ${propios.map(f => campoHTML(f, valor(f), 'a')).join('')}
      ${finales.map(f => campoHTML(f, valor(f), 'a')).join('')}
      ${a && a.segFecha ? `<label class="check"><input type="checkbox" id="a-hecho" ${a.segHecho ? 'checked' : ''}> Seguimiento hecho</label>` : ''}
      <div class="chips" id="seg-rapido">
        ${[[3, '3 días'], [7, '1 semana'], [15, '15 días'], [30, '1 mes']].map(([n, l]) => `<button type="button" class="chip" data-dias="${n}">Seguimiento en ${l}</button>`).join('')}
      </div>
      <div class="wizard-nav">
        <button type="button" class="btn" id="cancelar">Cancelar</button>
        <button type="submit" class="btn primary">Guardar</button>
      </div>
      ${a ? '<button type="button" class="btn danger mt" id="borrar">Eliminar actividad</button>' : ''}
    </form>`;
  conectarCampos(view);
  // Los botones rápidos de seguimiento se ubican junto a la fecha de seguimiento.
  $('[data-campo="a-segFecha"]').appendChild($('#seg-rapido'));
  view.querySelectorAll('[data-dias]').forEach(b => (b.onclick = () => {
    $('#a-segFecha').value = sumarDias($('#a-fecha').value || hoy(), Number(b.dataset.dias));
  }));
  $('#cancelar').onclick = volver;
  $('#fact').onsubmit = e => {
    e.preventDefault();
    const campos = [...comunes, ...propios, ...finales];
    const v = leerCampos(campos, 'a');
    if (!v) return;
    const datos = {};
    propios.forEach(f => { datos[f.k] = v[f.k]; });
    const reg = { tipo, fecha: v.fecha, contactos: v.contactos, detalle: v.detalle, datos, segFecha: v.segFecha, segTexto: v.segTexto,
      segHecho: v.segFecha ? ($('#a-hecho') ? $('#a-hecho').checked : false) : false, actualizado: ahora() };
    if (a) Object.assign(a, reg);
    else c.actividades.push({ id: uid(), ...reg });
    const msg = avanzarEtapa(c, reg);
    tocar(c); save();
    toast(msg || (a ? 'Actividad actualizada.' : 'Actividad registrada.'));
    volver();
  };
  if ($('#borrar')) $('#borrar').onclick = () => {
    if (!confirm('¿Eliminar esta actividad?')) return;
    Object.assign(a, { borrado: true, actualizado: ahora() }); tocar(c); save(); toast('Actividad eliminada.'); volver();
  };
}

/* La cuenta o el partner avanza de etapa según la actividad registrada (nunca retrocede). */
function avanzarEtapa(c, reg) {
  const P = perfil(c);
  const orden = P.etapas.map(e => e[0]).filter(k => k !== P.descarte);
  let nueva = (TIPOS_ACT[reg.tipo] || {})[P.claveEtapa];
  if (['Aceptada', 'Adjudicada', 'Ganada', 'Firmado'].includes(reg.datos.estado)) nueva = P.cierre;
  if (!nueva || c.etapa === P.descarte || !orden.includes(nueva) || orden.indexOf(nueva) <= orden.indexOf(c.etapa)) return '';
  c.etapa = nueva;
  return `Actividad registrada. ${P.uno === 'cuenta' ? 'La cuenta' : 'El partner'} pasó a "${etapaTxt(nueva)}".`;
}
