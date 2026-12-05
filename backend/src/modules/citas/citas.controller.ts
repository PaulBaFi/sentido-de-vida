
import type { Request, Response } from "express";

import {
  solicitarCita,
  ErrorValidacionCita,
  consultarMisCitas,
  consultarCitasAdministracion,
  registrarResultadoCita,
  cancelarMiCita,
  solicitarMiReprogramacion,
  resolverSolicitudReprogramacion,
  consultarReprogramacionesPendientes
} from "./citas.service";

export async function crearCita(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const cita = await solicitarCita(
      authId,
      req.body
    );

    if (!cita) {
      res.status(409).json({
        success: false,
        message:
          "No se puede reservar el horario solicitado. Verifica el perfil, servicio y disponibilidad"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Cita registrada, pendiente de pago",
      cita
    });

  } catch (error) {

    if (error instanceof ErrorValidacionCita) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    const codigo =
      (error as { code?: string })?.code;

    if (codigo === "23P01") {
      res.status(409).json({
        success: false,
        message:
          "El horario ya está reservado o se superpone con otra cita"
      });
      return;
    }

    if (codigo === "23503" || codigo === "23514") {
      res.status(409).json({
        success: false,
        message:
          "La cita incumple una restricción del sistema"
      });
      return;
    }

    console.error("Error al registrar cita:", error);

    res.status(500).json({
      success: false,
      message: "Error interno al registrar la cita"
    });
  }
}


export async function obtenerMisCitas(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const citas = await consultarMisCitas(authId);

    res.json({
      success: true,
      message: "Citas obtenidas correctamente",
      total: citas.length,
      citas
    });

  } catch (error) {
    console.error("Error al consultar citas:", error);

    res.status(500).json({
      success: false,
      message: "Error al consultar las citas"
    });
  }
}


export async function obtenerCitasAdministracion(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const citas = await consultarCitasAdministracion(
      req.query.fecha,
      req.query.estado
    );

    res.setHeader("Cache-Control", "no-store");

    res.json({
      success: true,
      message: "Citas obtenidas correctamente",
      total: citas.length,
      citas
    });

  } catch (error) {
    if (error instanceof ErrorValidacionCita) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error(
      "Error al consultar citas administrativas:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al consultar las citas"
    });
  }
}


export async function actualizarResultadoCita(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;
    const idCita = String(req.params.idCita ?? "");

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const resultado = await registrarResultadoCita(
      authId,
      idCita,
      req.body
    );

    if (resultado.estado === "no_autorizado") {
      res.status(403).json({
        success: false,
        message: "Usuario no habilitado"
      });
      return;
    }

    if (resultado.estado === "no_encontrada") {
      res.status(404).json({
        success: false,
        message: "Cita no encontrada"
      });
      return;
    }

    if (resultado.estado === "pago_incompleto") {
      res.status(409).json({
        success: false,
        message:
          "La cita no tiene el pago total verificado"
      });
      return;
    }

    if (resultado.estado !== "correcto") {
      res.status(409).json({
        success: false,
        message:
          "La cita debe estar confirmada y haber finalizado"
      });
      return;
    }

    res.json({
      success: true,
      message: "Resultado de cita registrado correctamente",
      cita: resultado.cita
    });

  } catch (error) {
    if (error instanceof ErrorValidacionCita) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error(
      "Error al actualizar resultado de cita:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al actualizar el resultado"
    });
  }
}


export async function cancelarCitaPaciente(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;
    const idCita = String(req.params.idCita ?? "");

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const resultado = await cancelarMiCita(
      authId,
      idCita,
      req.body
    );

    if (resultado.estado === "no_encontrada") {
      res.status(404).json({
        success: false,
        message: "Cita no encontrada"
      });
      return;
    }

    if (resultado.estado === "fuera_plazo") {
      res.status(409).json({
        success: false,
        message:
          "La cancelación requiere 24 horas de anticipación"
      });
      return;
    }

    if (resultado.estado !== "correcto") {
      res.status(409).json({
        success: false,
        message:
          "La cita no admite cancelación ordinaria"
      });
      return;
    }

    res.json({
      success: true,
      message: "Cita cancelada correctamente",
      cita: resultado.cita
    });

  } catch (error) {
    if (error instanceof ErrorValidacionCita) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error("Error al cancelar cita:", error);

    res.status(500).json({
      success: false,
      message: "Error al cancelar la cita"
    });
  }
}


export async function solicitarReprogramacionCita(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;
    const idCita = String(req.params.idCita ?? "");

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const resultado = await solicitarMiReprogramacion(
      authId,
      idCita,
      req.body
    );

    if (resultado.estado === "no_encontrada") {
      res.status(404).json({
        success: false,
        message: "Cita no encontrada"
      });
      return;
    }

    const mensajes: Record<string, string> = {
      no_disponible:
        "La cita debe estar confirmada",

      fuera_plazo:
        "La reprogramación requiere 12 horas de anticipación",

      mismo_horario:
        "Debes seleccionar un horario diferente",

      limite_alcanzado:
        "La cita alcanzó el máximo de dos reprogramaciones",

      solicitud_pendiente:
        "Ya existe una solicitud pendiente",

      anticipo_no_verificado:
        "El anticipo debe estar verificado",

      horario_no_disponible:
        "El horario solicitado no está disponible"
    };

    if (resultado.estado !== "correcto") {
      res.status(409).json({
        success: false,
        message:
          mensajes[resultado.estado] ??
          "No se puede solicitar la reprogramación"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message:
        "Reprogramación enviada para revisión",
      solicitud: resultado.solicitud
    });

  } catch (error: any) {
    if (error instanceof ErrorValidacionCita) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    // Índice único de solicitud pendiente.
    if (error?.code === "23505") {
      res.status(409).json({
        success: false,
        message:
          "Ya existe una solicitud pendiente"
      });
      return;
    }

    console.error(
      "Error al solicitar reprogramación:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al solicitar la reprogramación"
    });
  }
}


export async function resolverReprogramacionCita(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;

    const idReprogramacion = String(
      req.params.idReprogramacion ?? ""
    );

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const resultado =
      await resolverSolicitudReprogramacion(
        authId,
        idReprogramacion,
        req.body
      );

    if (resultado.estado === "no_encontrada") {
      res.status(404).json({
        success: false,
        message: "Solicitud de reprogramación no encontrada"
      });
      return;
    }

    if (resultado.estado === "no_autorizado") {
      res.status(403).json({
        success: false,
        message: "Usuario no habilitado"
      });
      return;
    }

    const mensajes: Record<string, string> = {
      ya_resuelta:
        "La solicitud ya fue resuelta",

      cita_no_confirmada:
        "La cita ya no se encuentra confirmada",

      solicitud_desactualizada:
        "La cita original fue modificada",

      fuera_plazo:
        "No se cumple la anticipación de 12 horas",

      limite_alcanzado:
        "Se alcanzó el máximo de dos reprogramaciones",

      anticipo_no_verificado:
        "El anticipo no está verificado",

      horario_no_disponible:
        "El nuevo horario ya no está disponible"
    };

    if (resultado.estado !== "correcto") {
      res.status(409).json({
        success: false,
        message:
          mensajes[resultado.estado] ??
          "No se puede resolver la reprogramación"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.json({
      success: true,
      message:
        resultado.solicitud.estado === "aprobada"
          ? "Reprogramación aprobada correctamente"
          : "Reprogramación rechazada correctamente",
      solicitud: resultado.solicitud,
      estado_cita: resultado.estado_cita
    });

  } catch (error: unknown) {
    if (error instanceof ErrorValidacionCita) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23P01"
    ) {
      res.status(409).json({
        success: false,
        message:
          "Otro paciente ocupó el horario solicitado"
      });
      return;
    }

    console.error(
      "Error al resolver reprogramación:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al resolver la reprogramación"
    });
  }
}


export async function obtenerReprogramacionesPendientes(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const solicitudes =
      await consultarReprogramacionesPendientes();

    res.setHeader("Cache-Control", "no-store");

    res.json({
      success: true,
      message:
        "Reprogramaciones pendientes obtenidas correctamente",
      total: solicitudes.length,
      solicitudes
    });

  } catch (error) {
    console.error(
      "Error al listar reprogramaciones:",
      error
    );

    res.status(500).json({
      success: false,
      message:
        "Error al consultar las reprogramaciones"
    });
  }
}
