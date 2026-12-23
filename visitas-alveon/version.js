/* Versión de la aplicación: único lugar donde se define.
   Formato MAYOR.MENOR.CORRECCIÓN
   - MAYOR: cambio grande (por ejemplo, una sección nueva).
   - MENOR: función nueva.
   - CORRECCIÓN: corrección de errores.
   Al publicar cambios: aumentar el número y agregar la entrada al principio de NOVEDADES.
   También lo usa sw.js para que cada dispositivo descargue la versión nueva. */
self.ALVEON_VERSION = '2.14.0';
self.ALVEON_NOVEDADES = [
  { v: '2.14.0', fecha: '2026-12-23', cambios: ['Botón "Ver PDF": la cotización se abre dentro de la aplicación, con la cuenta de Google conectada.', 'Desde el visor se puede compartir (WhatsApp, correo) o descargar el PDF.'] },
  { v: '2.13.0', fecha: '2026-12-23', cambios: ['"Adjuntar PDF" muestra la lista de la carpeta Cotizaciones Alveon dentro de la aplicación (funciona también en el iPhone).', 'Se pide una sola vez el permiso de lectura de Google Drive para ver esa carpeta.'] },
  { v: '2.12.1', fecha: '2026-12-23', cambios: ['Clave del selector de Google Drive incorporada: "Adjuntar PDF" funciona en todos los dispositivos sin configurar nada.'] },
  { v: '2.12.0', fecha: '2026-12-23', cambios: ['Prospectos: botón "Adjuntar PDF" para elegir la cotización en Google Drive (carpeta Cotizaciones Alveon) o subirla desde el dispositivo.', 'Los PDF adjuntos se abren desde la ficha y siguen visibles cuando el prospecto pasa a ser paciente.'] },
  { v: '2.11.0', fecha: '2026-12-23', cambios: ['Cotizaciones: moneda (ARS o USD), costo y margen de venta en porcentaje (se calcula solo con el costo).', 'Pacientes: la cuota y el precio se guardan con su moneda.'] },
  { v: '2.10.0', fecha: '2026-12-23', cambios: ['Pacientes: nueva pestaña "Prospectos" para quienes pidieron cotización y todavía no decidieron.', 'Cotización con precio, condiciones de pago, garantía y validez; registro de contactos y próximo seguimiento.', 'Botón "Pasó a ser paciente": completa el alta con los datos ya cargados y conserva el historial de la cotización.'] },
  { v: '2.9.0', fecha: '2026-12-23', cambios: ['Al asignar un paciente a un médico se suma 1 a sus pacientes referidos (y se resta si se lo cambia de médico).', 'Editar datos del médico: ajustar el total de pacientes referidos con − / +, sin registrar una visita.', 'Perfil del médico: botón para sumar los pacientes asignados antes de esta versión.'] },
  { v: '2.8.0', fecha: '2026-12-16', cambios: ['PDF de médicos: nueva columna "Días y horarios de atención".', 'Los celulares se limpian y unifican (caracteres invisibles al copiar de WhatsApp, asteriscos, comas y el 9 de celular).', 'Perfil del médico: notas con fecha, independientes de las visitas.'] },
  { v: '2.7.1', fecha: '2026-12-14', cambios: ['Las versiones nuevas llegan apenas se abre la aplicación (antes podía tardar hasta 10 minutos).', 'Si hay una versión nueva, aparece un aviso con el botón "Actualizar".'] },
  { v: '2.7.0', fecha: '2026-12-14', cambios: ['Médicos: la lista se separa en activos y, debajo de un divisor, "Pendientes" (visita vencida, nuevos sin visitar o más de 45 días sin visita).', 'Ajustes: días sin visita para pasar a "Pendientes" (45 por defecto).'] },
  { v: '2.6.0', fecha: '2026-12-07', cambios: ['Pacientes: se ordenan por la última actividad (la más reciente primero), con opciones "Con avisos" y "Nombre".', 'Cada paciente muestra la etiqueta con la fecha de su última actividad.'] },
  { v: '2.5.4', fecha: '2026-12-01', cambios: ['Ajustes: campo "Cuenta de Google para sincronizar" para que Google no pida elegir la cuenta al tocar la nube.'] },
  { v: '2.5.3', fecha: '2026-11-24', cambios: ['Identificador propio de la aplicación: el navegador ya no la confunde con otras aplicaciones del mismo sitio (por ejemplo, Finanzas Personales).'] },
  { v: '2.5.2', fecha: '2026-11-20', cambios: ['El modo sin conexión ya no borra los archivos guardados de otras aplicaciones del mismo sitio (Finanzas familiares).'] },
  { v: '2.5.1', fecha: '2026-11-19', cambios: ['Los campos de fecha y hora quedan centrados y dentro de la pantalla en el iPhone.'] },
  { v: '2.5.0', fecha: '2026-11-19', cambios: ['Alta de médicos: casilla "Nuevo o por visitar" para médicos que todavía no se visitaron.'] },
  { v: '2.4.0', fecha: '2026-11-19', cambios: ['Google Drive: recuerda la cuenta y no pide elegirla en cada conexión.', 'El permiso de Google se reutiliza durante su hora de validez y la aplicación sincroniza sola al abrirse.', 'En Ajustes se muestra la cuenta conectada y el botón "Cambiar de cuenta de Google".'] },
  { v: '2.3.0', fecha: '2026-11-19', cambios: ['Si el mismo dato se modificó en dos dispositivos, la aplicación pregunta cuál conservar.', 'Versión visible en Ajustes e historial de versiones.'] },
  { v: '2.2.0', fecha: '2026-11-18', cambios: ['Sincronización campo por campo: se conserva el cambio más reciente de cada dato.'] },
  { v: '2.1.4', fecha: '2026-11-18', cambios: ['Google Drive: se acepta la autorización aunque Google informe que la ventana se cerró.', 'Nuevo botón "Conectar con otro método" (sin ventana emergente).'] },
  { v: '2.1.3', fecha: '2026-11-18', cambios: ['Google Drive: verificación del permiso, errores explicados y estado de la conexión en Ajustes.'] },
  { v: '2.1.2', fecha: '2026-11-18', cambios: ['Google Drive: corrección de la conexión en Chrome de escritorio.'] },
  { v: '2.1.1', fecha: '2026-11-18', cambios: ['Los avisos duran 2 segundos y ya no quedan sobre la barra inferior.'] },
  { v: '2.1.0', fecha: '2026-11-17', cambios: ['Días, horarios y lugares de atención en el perfil del médico.'] },
  { v: '2.0.0', fecha: '2026-11-17', cambios: ['Nueva sección Pacientes: concentradores y CPAP, alquiler y venta, adherencia, mantenimiento, actividades y PDF.'] },
  { v: '1.2.0', fecha: '2026-11-17', cambios: ['Logo y colores de Alveon.', 'ID de cliente de Google incorporado.'] },
  { v: '1.1.0', fecha: '2026-11-17', cambios: ['Próxima visita, ciudad y provincia, filtros del PDF, Google Drive e instalación.'] },
  { v: '1.0.0', fecha: '2026-11-17', cambios: ['Primera versión: registro de visitas a médicos y PDF.'] }
];
