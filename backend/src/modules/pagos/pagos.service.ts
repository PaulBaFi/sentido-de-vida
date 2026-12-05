
import { obtenerResumenPagoBD,
        registrarAnticipoBD,
        listarPagosPendientesBD,
        obtenerRutaComprobanteBD,
        revisarAnticipoBD,
        obtenerCorreccionAnticipoBD,
        corregirAnticipoBD,
        registrarSaldoBD 
 } from "./pagos.repository";


import { randomUUID } from "node:crypto";

import {
  subirDocumento,
  eliminarDocumento,
  descargarDocumento
} from "../../shared/storage/storage.service";


export class ErrorValidacionPago extends Error {}

const uuidValido =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


export async function consultarResumenPago(
  authId: string,
  idCita: string
) {
  if (!uuidValido.test(idCita)) {
    throw new ErrorValidacionPago(
      "Identificador de cita inválido"
    );
  }

  const resumen = await obtenerResumenPagoBD(
    authId,
    idCita
  );

  if (!resumen) {
    return null;
  }

  return {
    ...resumen,
    puede_enviar_anticipo:
      resumen.estado_cita === "pendiente_pago" &&
      !resumen.anticipo_registrado
  };
}


export async function enviarAnticipo(
  authId: string,
  idCita: string,
  metodoPago: string,
  numeroOperacion: string,
  archivo: Buffer
) {
  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidValido.test(idCita)) {
    throw new ErrorValidacionPago(
      "Identificador de cita inválido"
    );
  }

  const metodosPermitidos = [
    "yape",
    "plin",
    "transferencia",
    "deposito"
  ];

  if (!metodosPermitidos.includes(metodoPago)) {
    throw new ErrorValidacionPago(
      "Método de pago no permitido"
    );
  }

  if (
    typeof numeroOperacion !== "string" ||
    !numeroOperacion.trim() ||
    numeroOperacion.length > 100
  ) {
    throw new ErrorValidacionPago(
      "Número de operación inválido"
    );
  }

  if (
    !Buffer.isBuffer(archivo) ||
    archivo.length < 5 ||
    archivo.subarray(0, 5).toString() !== "%PDF-"
  ) {
    throw new ErrorValidacionPago(
      "Debes adjuntar un PDF válido"
    );
  }

  // Comprobación previa para evitar cargas innecesarias.
  const resumen = await obtenerResumenPagoBD(
    authId,
    idCita
  );

  if (!resumen) {
    return { estado: "no_encontrada" as const };
  }

  if (
    resumen.estado_cita !== "pendiente_pago" ||
    resumen.anticipo_registrado
  ) {
    return { estado: "no_disponible" as const };
  }

  const bucket = "comprobantes-pagos";

  const ruta =
    `${idCita}/anticipos/${randomUUID()}.pdf`;

  let rutaGuardada: string | null = null;
  let registroConfirmado = false;

  try {
    rutaGuardada = await subirDocumento(
      bucket,
      ruta,
      archivo
    );

    // Revalidación transaccional dentro del repositorio.
    const resultado = await registrarAnticipoBD(
      authId,
      idCita,
      metodoPago,
      numeroOperacion.trim(),
      rutaGuardada
    );

    registroConfirmado =
      resultado.estado === "correcto";

    return resultado;

  } finally {
    // Compensar la carga si PostgreSQL rechaza el pago.
    if (rutaGuardada && !registroConfirmado) {
      try {
        await eliminarDocumento(bucket, rutaGuardada);
      } catch (error) {
        console.error(
          "No se pudo eliminar el comprobante sin registro:",
          error
        );
      }
    }
  }
}


export async function consultarPagosPendientes() {
  return listarPagosPendientesBD();
}


export async function obtenerComprobanteAnticipo(
  idPago: string
): Promise<Buffer | null> {

  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidValido.test(idPago)) {
    throw new ErrorValidacionPago(
      "Identificador de pago inválido"
    );
  }

  const ruta = await obtenerRutaComprobanteBD(idPago);

  if (!ruta) {
    return null;
  }

  return descargarDocumento(
    "comprobantes-pagos",
    ruta
  );
}


export async function revisarAnticipo(
  idPago: string,
  authIdRevisor: string,
  entrada: unknown
) {
  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidValido.test(idPago)) {
    throw new ErrorValidacionPago(
      "Identificador de pago inválido"
    );
  }

  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionPago(
      "Debes enviar los datos de la revisión"
    );
  }

  const datos = entrada as Record<string, unknown>;

  if (
    Object.keys(datos).some(
      campo => !["decision", "observaciones"].includes(campo)
    )
  ) {
    throw new ErrorValidacionPago(
      "La solicitud contiene campos no permitidos"
    );
  }

  if (
    datos.decision !== "aprobar" &&
    datos.decision !== "observar"
  ) {
    throw new ErrorValidacionPago(
      "La decisión debe ser aprobar u observar"
    );
  }

  if (
    typeof datos.observaciones !== "string" ||
    !datos.observaciones.trim() ||
    datos.observaciones.length > 1000
  ) {
    throw new ErrorValidacionPago(
      "Debes registrar una observación de 1 a 1000 caracteres"
    );
  }

  return revisarAnticipoBD(
    idPago,
    authIdRevisor,
    datos.decision,
    datos.observaciones.trim()
  );
}


export async function reenviarComprobanteAnticipo(
  authId: string,
  idPago: string,
  archivo: Buffer
) {
  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidValido.test(idPago)) {
    throw new ErrorValidacionPago(
      "Identificador de pago inválido"
    );
  }

  if (
    !Buffer.isBuffer(archivo) ||
    archivo.length < 5 ||
    archivo.length > 5 * 1024 * 1024 ||
    archivo.subarray(0, 5).toString() !== "%PDF-"
  ) {
    throw new ErrorValidacionPago(
      "Debes adjuntar un PDF válido de hasta 5 MB"
    );
  }

  const datos = await obtenerCorreccionAnticipoBD(
    authId,
    idPago
  );

  if (!datos) {
    return { estado: "no_encontrado" as const };
  }

  if (
    datos.estado_pago !== "observado" ||
    datos.estado_cita !== "pendiente_revision" ||
    !datos.cita_futura
  ) {
    return { estado: "no_disponible" as const };
  }

  if (!datos.plazo_valido) {
    return { estado: "plazo_vencido" as const };
  }

  const bucket = "comprobantes-pagos";
  const ruta =
    `${datos.id_cita}/correcciones/${randomUUID()}.pdf`;

  let rutaGuardada: string | null = null;
  let guardadoEnBD = false;

  try {
    rutaGuardada = await subirDocumento(
      bucket,
      ruta,
      archivo
    );

    // La base de datos vuelve a validar el estado
    // y el plazo con los registros bloqueados.
    const resultado = await corregirAnticipoBD(
      authId,
      idPago,
      rutaGuardada
    );

    guardadoEnBD = resultado.estado === "correcto";

    return resultado;

  } finally {
    if (rutaGuardada && !guardadoEnBD) {
      try {
        await eliminarDocumento(bucket, rutaGuardada);
      } catch (error) {
        console.error(
          "Error al limpiar archivo:",
          error
        );
      }
    }
  }
}


export async function registrarSaldo(
  authIdRevisor: string,
  entrada: unknown
) {
  const uuidValido =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionPago(
      "Debes proporcionar los datos del saldo"
    );
  }

  const datos = entrada as Record<string, unknown>;

  const camposPermitidos = [
    "id_cita",
    "metodo_pago",
    "numero_operacion",
    "observaciones"
  ];

  if (
    Object.keys(datos).some(
      campo => !camposPermitidos.includes(campo)
    )
  ) {
    throw new ErrorValidacionPago(
      "La solicitud contiene campos no permitidos"
    );
  }

  if (
    typeof datos.id_cita !== "string" ||
    !uuidValido.test(datos.id_cita)
  ) {
    throw new ErrorValidacionPago(
      "Identificador de cita inválido"
    );
  }

  const metodosPermitidos = [
    "efectivo",
    "yape",
    "plin",
    "transferencia",
    "deposito"
  ];

  if (
    typeof datos.metodo_pago !== "string" ||
    !metodosPermitidos.includes(datos.metodo_pago)
  ) {
    throw new ErrorValidacionPago(
      "Método de pago no permitido"
    );
  }

  const numeroOperacion = datos.numero_operacion;

  if (
    numeroOperacion != null &&
    (
      typeof numeroOperacion !== "string" ||
      numeroOperacion.length > 100
    )
  ) {
    throw new ErrorValidacionPago(
      "Número de operación inválido"
    );
  }

  if (
    datos.metodo_pago !== "efectivo" &&
    (
      typeof numeroOperacion !== "string" ||
      !numeroOperacion.trim()
    )
  ) {
    throw new ErrorValidacionPago(
      "Debes ingresar el número de operación"
    );
  }

  const observaciones = datos.observaciones;

  if (
    observaciones != null &&
    (
      typeof observaciones !== "string" ||
      observaciones.length > 500
    )
  ) {
    throw new ErrorValidacionPago(
      "Las observaciones no deben superar 500 caracteres"
    );
  }

  return registrarSaldoBD(authIdRevisor, {
    id_cita: datos.id_cita,
    metodo_pago: datos.metodo_pago,
    numero_operacion:
      typeof numeroOperacion === "string"
        ? numeroOperacion.trim() || null
        : null,
    observaciones:
      typeof observaciones === "string"
        ? observaciones.trim() || null
        : null
  });
}
