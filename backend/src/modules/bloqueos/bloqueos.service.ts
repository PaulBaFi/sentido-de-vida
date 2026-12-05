
import {
  registrarBloqueoBD,
  listarBloqueosBD
} from "./bloqueos.repository";

import type {
  NuevoBloqueo
} from "./bloqueos.repository";

export class ErrorValidacionBloqueo extends Error {}

const uuidValido =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const formatoHora = /^([01]\d|2[0-3]):[0-5]\d$/;

function fechaValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const fecha = new Date(`${valor}T00:00:00Z`);

  return (
    !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  );
}

export async function crearBloqueo(
  entrada: unknown
) {
  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionBloqueo(
      "Debes enviar datos válidos"
    );
  }

  const datos = entrada as Record<string, unknown>;

  const camposPermitidos = [
    "id_psicologo",
    "fecha_inicio",
    "hora_inicio",
    "fecha_fin",
    "hora_fin",
    "tipo_bloqueo",
    "motivo"
  ];

  if (
    Object.keys(datos).some(
      campo => !camposPermitidos.includes(campo)
    )
  ) {
    throw new ErrorValidacionBloqueo(
      "Se enviaron campos no permitidos"
    );
  }

  const id = datos.id_psicologo;
  const fechaInicio = datos.fecha_inicio;
  const fechaFin = datos.fecha_fin;
  const horaInicio = datos.hora_inicio;
  const horaFin = datos.hora_fin;
  const tipo = datos.tipo_bloqueo;
  const motivo = datos.motivo;

  if (
    typeof id !== "string" ||
    !uuidValido.test(id)
  ) {
    throw new ErrorValidacionBloqueo(
      "Identificador de psicólogo inválido"
    );
  }

  if (
    typeof fechaInicio !== "string" ||
    typeof fechaFin !== "string" ||
    !fechaValida(fechaInicio) ||
    !fechaValida(fechaFin)
  ) {
    throw new ErrorValidacionBloqueo(
      "Las fechas deben tener formato YYYY-MM-DD"
    );
  }

  if (
    typeof horaInicio !== "string" ||
    typeof horaFin !== "string" ||
    !formatoHora.test(horaInicio) ||
    !formatoHora.test(horaFin)
  ) {
    throw new ErrorValidacionBloqueo(
      "Las horas deben tener formato HH:mm"
    );
  }

  const inicio = `${fechaInicio}T${horaInicio}`;
  const fin = `${fechaFin}T${horaFin}`;

  if (inicio >= fin) {
    throw new ErrorValidacionBloqueo(
      "El fin debe ser posterior al inicio"
    );
  }

  if (
    typeof tipo !== "string" ||
    !tipo.trim() ||
    tipo.length > 50
  ) {
    throw new ErrorValidacionBloqueo(
      "Tipo de bloqueo inválido"
    );
  }

  if (
    motivo !== undefined &&
    motivo !== null &&
    (
      typeof motivo !== "string" ||
      motivo.length > 1000
    )
  ) {
    throw new ErrorValidacionBloqueo(
      "Motivo inválido"
    );
  }

  const nuevoBloqueo: NuevoBloqueo = {
    id_psicologo: id,
    fecha_inicio: fechaInicio,
    hora_inicio: horaInicio,
    fecha_fin: fechaFin,
    hora_fin: horaFin,
    tipo_bloqueo: tipo.trim(),
    motivo: typeof motivo === "string"
      ? motivo.trim()
      : null
  };

  return registrarBloqueoBD(nuevoBloqueo);
}

export async function consultarBloqueos(
  idPsicologo: string
) {
  return listarBloqueosBD(idPsicologo);
}
