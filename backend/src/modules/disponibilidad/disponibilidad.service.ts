
import {
  obtenerDuracionServicioActivo,
  obtenerHorasDisponiblesBD
} from "./disponibilidad.repository";

export class ErrorValidacionDisponibilidad
  extends Error {}

const uuidValido =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export async function calcularDisponibilidad(
  entrada: Record<string, unknown>
) {
  const {
    id_psicologo,
    id_servicio,
    fecha,
    modalidad
  } = entrada;

  if (
    typeof id_psicologo !== "string" ||
    !uuidValido.test(id_psicologo) ||
    typeof id_servicio !== "string" ||
    !uuidValido.test(id_servicio)
  ) {
    throw new ErrorValidacionDisponibilidad(
      "Identificadores inválidos"
    );
  }

  if (
    typeof fecha !== "string" ||
    !fechaValida(fecha)
  ) {
    throw new ErrorValidacionDisponibilidad(
      "Fecha inválida. Utiliza YYYY-MM-DD"
    );
  }

  if (
    modalidad !== "presencial" &&
    modalidad !== "virtual"
  ) {
    throw new ErrorValidacionDisponibilidad(
      "Modalidad inválida"
    );
  }

  const duracion =
    await obtenerDuracionServicioActivo(
      id_psicologo,
      id_servicio
    );

  if (duracion === null) {
    return {
      estado: "no_disponible" as const
    };
  }

  const horarios = await obtenerHorasDisponiblesBD(
    id_psicologo,
    fecha,
    modalidad,
    duracion
  );

  return {
    estado: "correcto" as const,
    fecha,
    modalidad,
    duracion_minutos: duracion,
    total: horarios.length,
    horarios
  };
}
