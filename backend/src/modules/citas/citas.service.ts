
import {
  insertarCita,
  listarCitasPaciente,
  listarCitasAdministracionBD,
  registrarResultadoCitaBD,
  cancelarCitaPacienteBD
} from "./citas.repository";

import {
  solicitarReprogramacionBD,
  resolverReprogramacionBD,
  listarReprogramacionesPendientesBD
} from "./citas.reprogramaciones.repository";

import type {
  NuevaCita
} from "./citas.repository";

export class ErrorValidacionCita extends Error {}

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

export async function solicitarCita(
  authId: string,
  entrada: unknown
) {
  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionCita(
      "Debes proporcionar los datos de la cita"
    );
  }

  const datos = entrada as Record<string, unknown>;

  const permitidos = [
    "id_psicologo",
    "id_servicio",
    "fecha",
    "hora_inicio",
    "modalidad"
  ];

  if (
    Object.keys(datos).some(
      campo => !permitidos.includes(campo)
    )
  ) {
    throw new ErrorValidacionCita(
      "Se enviaron campos no permitidos"
    );
  }

  if (
    typeof datos.id_psicologo !== "string" ||
    !uuidValido.test(datos.id_psicologo) ||
    typeof datos.id_servicio !== "string" ||
    !uuidValido.test(datos.id_servicio)
  ) {
    throw new ErrorValidacionCita(
      "Identificadores inválidos"
    );
  }

  if (
    typeof datos.fecha !== "string" ||
    !fechaValida(datos.fecha)
  ) {
    throw new ErrorValidacionCita(
      "La fecha debe tener formato YYYY-MM-DD"
    );
  }

  if (
    typeof datos.hora_inicio !== "string" ||
    !formatoHora.test(datos.hora_inicio)
  ) {
    throw new ErrorValidacionCita(
      "La hora debe tener formato HH:mm"
    );
  }

  if (
    datos.modalidad !== "presencial" &&
    datos.modalidad !== "virtual"
  ) {
    throw new ErrorValidacionCita(
      "La modalidad debe ser presencial o virtual"
    );
  }

  const nuevaCita: NuevaCita = {
    id_psicologo: datos.id_psicologo,
    id_servicio: datos.id_servicio,
    fecha: datos.fecha,
    hora_inicio: datos.hora_inicio,
    modalidad: datos.modalidad
  };

  return insertarCita(authId, nuevaCita);
}


export async function consultarMisCitas(
  authId: string
) {
  return listarCitasPaciente(authId);
}


export async function consultarCitasAdministracion(
  fecha?: unknown,
  estado?: unknown
) {
  if (fecha !== undefined) {
    if (
      typeof fecha !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
    ) {
      throw new ErrorValidacionCita(
        "La fecha debe tener formato YYYY-MM-DD"
      );
    }

    const fechaInterpretada = new Date(
      `${fecha}T00:00:00Z`
    );

    if (
      Number.isNaN(fechaInterpretada.getTime()) ||
      fechaInterpretada.toISOString().slice(0, 10)
        !== fecha
    ) {
      throw new ErrorValidacionCita(
        "La fecha ingresada no es válida"
      );
    }
  }

  const estadosPermitidos = [
    "pendiente_pago",
    "pendiente_revision",
    "confirmada",
    "rechazada",
    "vencida",
    "cancelada",
    "atendida",
    "no_asistio"
  ];

  if (
    estado !== undefined &&
    (
      typeof estado !== "string" ||
      !estadosPermitidos.includes(estado)
    )
  ) {
    throw new ErrorValidacionCita(
      "Estado de cita no permitido"
    );
  }

  return listarCitasAdministracionBD(
    fecha as string | undefined,
    estado as string | undefined
  );
}


export async function registrarResultadoCita(
  authId: string,
  idCita: string,
  entrada: unknown
) {
  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidValido.test(idCita)) {
    throw new ErrorValidacionCita(
      "Identificador de cita inválido"
    );
  }

  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionCita(
      "Debes indicar el resultado de la cita"
    );
  }

  const datos = entrada as Record<string, unknown>;

  if (
    Object.keys(datos).some(
      campo => !["resultado", "motivo"].includes(campo)
    )
  ) {
    throw new ErrorValidacionCita(
      "La solicitud contiene campos no permitidos"
    );
  }

  if (
    datos.resultado !== "atendida" &&
    datos.resultado !== "no_asistio"
  ) {
    throw new ErrorValidacionCita(
      "El resultado debe ser atendida o no_asistio"
    );
  }

  if (
    datos.motivo !== undefined &&
    (
      typeof datos.motivo !== "string" ||
      datos.motivo.length > 500
    )
  ) {
    throw new ErrorValidacionCita(
      "El motivo debe tener como máximo 500 caracteres"
    );
  }

  const motivo =
    typeof datos.motivo === "string"
      ? datos.motivo.trim()
      : "";

  if (
    datos.resultado === "no_asistio" &&
    motivo.length < 5
  ) {
    throw new ErrorValidacionCita(
      "Debes indicar el motivo de la inasistencia"
    );
  }

  return registrarResultadoCitaBD(
    authId,
    idCita,
    datos.resultado,
    motivo || null
  );
}


export async function cancelarMiCita(
  authId: string,
  idCita: string,
  entrada: unknown
) {
  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidValido.test(idCita)) {
    throw new ErrorValidacionCita(
      "Identificador de cita inválido"
    );
  }

  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionCita(
      "Debes indicar el motivo de cancelación"
    );
  }

  const datos = entrada as Record<string, unknown>;

  if (
    Object.keys(datos).some(
      campo => campo !== "motivo"
    )
  ) {
    throw new ErrorValidacionCita(
      "La solicitud contiene campos no permitidos"
    );
  }

  if (
    typeof datos.motivo !== "string" ||
    datos.motivo.trim().length < 5 ||
    datos.motivo.length > 500
  ) {
    throw new ErrorValidacionCita(
      "El motivo debe contener entre 5 y 500 caracteres"
    );
  }

  return cancelarCitaPacienteBD(
    authId,
    idCita,
    datos.motivo.trim()
  );
}


export async function solicitarMiReprogramacion(
  authId: string,
  idCita: string,
  entrada: unknown
) {
  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidValido.test(idCita)) {
    throw new ErrorValidacionCita(
      "Identificador de cita inválido"
    );
  }

  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionCita(
      "Debes enviar los datos de reprogramación"
    );
  }

  const datos = entrada as Record<string, unknown>;

  const camposPermitidos = [
    "fecha_nueva",
    "hora_inicio_nueva",
    "motivo"
  ];

  if (
    Object.keys(datos).some(
      campo => !camposPermitidos.includes(campo)
    )
  ) {
    throw new ErrorValidacionCita(
      "La solicitud contiene campos no permitidos"
    );
  }

  if (
    typeof datos.fecha_nueva !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(
      datos.fecha_nueva
    )
  ) {
    throw new ErrorValidacionCita(
      "La fecha debe tener formato YYYY-MM-DD"
    );
  }

  const fechaInterpretada = new Date(
    `${datos.fecha_nueva}T00:00:00Z`
  );

  if (
    Number.isNaN(fechaInterpretada.getTime()) ||
    fechaInterpretada.toISOString().slice(0, 10) !==
      datos.fecha_nueva
  ) {
    throw new ErrorValidacionCita(
      "La fecha nueva no es válida"
    );
  }

  if (
    typeof datos.hora_inicio_nueva !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(
      datos.hora_inicio_nueva
    )
  ) {
    throw new ErrorValidacionCita(
      "La hora debe tener formato HH:mm"
    );
  }

  if (
    typeof datos.motivo !== "string" ||
    datos.motivo.trim().length < 5 ||
    datos.motivo.length > 500
  ) {
    throw new ErrorValidacionCita(
      "El motivo debe tener entre 5 y 500 caracteres"
    );
  }

  return solicitarReprogramacionBD(
    authId,
    idCita,
    {
      fecha_nueva: datos.fecha_nueva,
      hora_inicio_nueva: datos.hora_inicio_nueva,
      motivo: datos.motivo.trim()
    }
  );
}


export async function resolverSolicitudReprogramacion(
  authId: string,
  idReprogramacion: string,
  entrada: unknown
) {
  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidValido.test(idReprogramacion)) {
    throw new ErrorValidacionCita(
      "Identificador de reprogramación inválido"
    );
  }

  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionCita(
      "Debes enviar los datos de resolución"
    );
  }

  const datos = entrada as Record<string, unknown>;

  if (
    Object.keys(datos).some(
      campo => !["decision", "motivo"].includes(campo)
    )
  ) {
    throw new ErrorValidacionCita(
      "La solicitud contiene campos no permitidos"
    );
  }

  if (
    datos.decision !== "aprobar" &&
    datos.decision !== "rechazar"
  ) {
    throw new ErrorValidacionCita(
      "La decisión debe ser aprobar o rechazar"
    );
  }

  if (
    typeof datos.motivo !== "string" ||
    datos.motivo.trim().length < 5 ||
    datos.motivo.length > 500
  ) {
    throw new ErrorValidacionCita(
      "El motivo debe tener entre 5 y 500 caracteres"
    );
  }

  return resolverReprogramacionBD(
    authId,
    idReprogramacion,
    datos.decision,
    datos.motivo.trim()
  );
}


export async function consultarReprogramacionesPendientes() {
  return listarReprogramacionesPendientesBD();
}
