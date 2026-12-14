/* Inicio de la aplicación y navegación entre secciones. */
'use strict';

$('#btn-settings').onclick = renderAjustes;
$('#btn-sync').onclick = () => sincronizar(true);
document.querySelectorAll('#bottom-nav [data-sec]').forEach(b => (b.onclick = () => {
  seccion = b.dataset.sec;
  try { localStorage.setItem('alveon-seccion', seccion); } catch (_) { /* sin almacenamiento */ }
  irInicio();
}));
window.addEventListener('online', programarSync);
escribir(STORAGE_KEY, db); // guarda la migración de datos, si hubo
try { seccion = localStorage.getItem('alveon-seccion') === 'pacientes' ? 'pacientes' : 'medicos'; } catch (_) { /* sin almacenamiento */ }
if (!procesarRetornoGoogle()) irInicio();
pintarNube();
// Precarga el acceso de Google para que la ventana se abra en el mismo toque (requisito de Chrome).
Drive.precargar(clientId()).catch(() => { /* sin conexión: se reintenta al tocar Conectar */ });
// Si el permiso de Google sigue vigente (dura 1 hora), sincroniza al abrir sin mostrar ninguna ventana.
if (local.driveConectado && Drive.tieneToken()) setTimeout(() => sincronizar(false), 800);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // updateViaCache "none": el navegador busca siempre la versión nueva del modo sin conexión.
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}

/* ---------- Aviso de versión nueva ----------
   Al abrir la aplicación y cada vez que vuelve a primer plano, compara su versión con la publicada. */
// Devuelve la versión publicada si es distinta de la instalada, '' si es la misma, o null si no se pudo consultar.
async function buscarActualizacion() {
  if (!navigator.onLine || !location.protocol.startsWith('http')) return null;
  try {
    const r = await fetch('version.js?v=' + Date.now(), { cache: 'no-store' });
    const nueva = ((await r.text()).match(/ALVEON_VERSION\s*=\s*'([^']+)'/) || [])[1];
    if (nueva && nueva !== self.ALVEON_VERSION) { mostrarAvisoVersion(nueva); return nueva; }
    return nueva ? '' : null;
  } catch (_) { return null; /* sin conexión: se intentará más tarde */ }
}
function mostrarAvisoVersion(nueva) {
  if ($('#aviso-version')) return;
  const d = document.createElement('div');
  d.id = 'aviso-version'; d.setAttribute('role', 'status');
  d.innerHTML = `<span>Hay una versión nueva (${esc(nueva)}).</span><button class="btn primary" type="button">Actualizar</button>`;
  d.querySelector('button').onclick = async () => {
    d.querySelector('button').disabled = true;
    try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch (_) { /* se recarga igual */ }
    location.reload();
  };
  document.body.appendChild(d);
}
setTimeout(buscarActualizacion, 1500);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') buscarActualizacion(); });
