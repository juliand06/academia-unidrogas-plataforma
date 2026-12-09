// Utilidades compartidas de formato (fechas Bogotá, tiempo relativo, iniciales, CSV)

export function obtenerIniciales(nombre = '') {
  const partes = String(nombre).trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'AU';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

export function formatearFechaBogota(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatearTiempoRelativo(iso) {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  const diffSeg = Math.max(0, Math.floor((Date.now() - fecha.getTime()) / 1000));
  if (diffSeg < 60) return 'hace unos segundos';
  const min = Math.floor(diffSeg / 60);
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias < 7) return `hace ${dias} d`;
  return formatearFechaBogota(iso);
}

export function celdaCsvSegura(valor) {
  let texto = String(valor ?? '');
  if (/^[=+\-@]/.test(texto)) {
    texto = `'${texto}`;
  }
  return `"${texto.replace(/"/g, '""')}"`;
}

export function descargarCsvVideos(lista = []) {
  const encabezados = ['Codigo', 'Titulo', 'Autor', 'Formato', 'Origen_Guion', 'Estado', 'Fecha_Bogota'];
  const filas = [
    encabezados.join(';'),
    ...lista.map((v) =>
      [
        celdaCsvSegura(v.job_id),
        celdaCsvSegura(v.titulo),
        celdaCsvSegura(v.creador_nombre),
        celdaCsvSegura(v.orientacion),
        celdaCsvSegura(v.guion_origen),
        celdaCsvSegura(v.estado),
        celdaCsvSegura(formatearFechaBogota(v.creado_en)),
      ].join(';')
    ),
  ];
  const blob = new Blob([`\uFEFF${filas.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'reporte-academia-unidrogas.csv';
  a.click();
  URL.revokeObjectURL(url);
}
