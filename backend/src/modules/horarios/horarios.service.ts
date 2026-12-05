
import {
  listarHorariosPublicos,
  listarHorariosAdministracion,
  buscarHorarioPorId,
  insertarHorario,
  actualizarHorarioPorId
} from "./horarios.repository";

import type {
  NuevoHorario,
  CambiosHorario
} from "./horarios.repository";

export class ErrorValidacionHorario extends Error {}

const uuidValido =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const formatoHora = /^([01]\d|2[0-3]):[0-5]\d$/;

type EntradaHorario =
  Partial<NuevoHorario> & { activo?: boolean };

function validarDatosHorario(
  entrada: unknown,
  nuevo: boolean
): EntradaHorario {
  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionHorario(
      "Debes enviar un objeto válido"
    );
  }

  const origen = entrada as Record<string, unknown>;
  const datos: EntradaHorario = {};

  const permitidos = nuevo
    ? [
        "id_psicologo",
        "dia_semana",
        "hora_inicio",
        "hora_fin",
        "modalidad"
      ]
    : [
        "dia_semana",
        "hora_inicio",
        "hora_fin",
        "modalidad",
        "activo"
      ];

  if (Object.keys(origen).length === 0) {
    throw new ErrorValidacionHorario(
      "No se enviaron datos"
    );
  }

  for (const campo of Object.keys(origen)) {
    if (!permitidos.includes(campo)) {
      throw new ErrorValidacionHorario(
        `Campo no permitido: ${campo}`
      );
    }
  }

  if ("id_psicologo" in origen) {
    const valor = origen.id_psicologo;

    if (
      typeof valor !== "string" ||
      !uuidValido.test(valor)
    ) {
      throw new ErrorValidacionHorario(
        "Identificador de psicólogo inválido"
      );
    }

    datos.id_psicologo = valor;
  }

  if ("dia_semana" in origen) {
    const valor = origen.dia_semana;

    if (
      typeof valor !== "number" ||
      !Number.isInteger(valor) ||
      valor < 1 ||
      valor > 7
    ) {
      throw new ErrorValidacionHorario(
        "El día debe estar entre 1 y 7"
      );
    }

    datos.dia_semana = valor;
  }

  for (const campo of [
    "hora_inicio",
    "hora_fin"
  ] as const) {
    if (campo in origen) {
      const valor = origen[campo];

      if (
        typeof valor !== "string" ||
        !formatoHora.test(valor)
      ) {
        throw new ErrorValidacionHorario(
          `${campo} debe tener formato HH:mm`
        );
      }

      datos[campo] = valor;
    }
  }

  if ("modalidad" in origen) {
    const valor = origen.modalidad;

    if (
      valor !== "presencial" &&
      valor !== "virtual"
    ) {
      throw new ErrorValidacionHorario(
        "La modalidad debe ser presencial o virtual"
      );
    }

    datos.modalidad = valor;
  }

  if ("activo" in origen) {
    if (typeof origen.activo !== "boolean") {
      throw new ErrorValidacionHorario(
        "El estado debe ser verdadero o falso"
      );
    }

    datos.activo = origen.activo;
  }

  if (nuevo) {
    if (
      !datos.id_psicologo ||
      !datos.dia_semana ||
      !datos.hora_inicio ||
      !datos.hora_fin ||
      !datos.modalidad
    ) {
      throw new ErrorValidacionHorario(
        "Debes completar todos los datos del horario"
      );
    }
  }

  return datos;
}

export async function consultarHorariosPublicos(
  idPsicologo: string
) {
  return listarHorariosPublicos(idPsicologo);
}

export async function consultarHorariosAdmin(
  idPsicologo: string
) {
  return listarHorariosAdministracion(idPsicologo);
}

export async function registrarHorario(
  entrada: unknown
) {
  const datos = validarDatosHorario(entrada, true);

  if (datos.hora_inicio! >= datos.hora_fin!) {
    throw new ErrorValidacionHorario(
      "La hora de inicio debe ser anterior a la hora de fin"
    );
  }

  return insertarHorario(datos as NuevoHorario);
}

export async function modificarHorario(
  idHorario: string,
  entrada: unknown
) {
  const cambios = validarDatosHorario(
    entrada,
    false
  ) as CambiosHorario;

  const actual = await buscarHorarioPorId(idHorario);

  if (!actual) {
    return null;
  }

  // Comprobar el intervalo completo incluso cuando
  // solamente se modifica una de las horas.
  const inicio =
    cambios.hora_inicio ?? actual.hora_inicio.slice(0, 5);

  const fin =
    cambios.hora_fin ?? actual.hora_fin.slice(0, 5);

  if (inicio >= fin) {
    throw new ErrorValidacionHorario(
      "La hora de inicio debe ser anterior a la hora de fin"
    );
  }

  return actualizarHorarioPorId(
    idHorario,
    cambios
  );
}
