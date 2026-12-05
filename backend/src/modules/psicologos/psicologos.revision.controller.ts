
import type { Request, Response } from "express";

import {
  consultarRequisitosPsicologoBD,
  cambiarHabilitacionPsicologoBD,
  verificarCertificadoAdminBD,
  ErrorRevisionPsicologo
} from "./psicologos.revision.repository";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function responderError(
  error: unknown,
  res: Response
): void {
  if (error instanceof ErrorRevisionPsicologo) {
    res.status(error.estadoHTTP).json({
      success: false,
      message: error.message
    });
    return;
  }

  console.error(
    "Error en revisión profesional:",
    error
  );

  res.status(500).json({
    success: false,
    message:
      "No se pudo procesar la revisión profesional"
  });
}

export async function obtenerRequisitosPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    if (!UUID.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const requisitos =
      await consultarRequisitosPsicologoBD(id);

    if (!requisitos) {
      res.status(404).json({
        success: false,
        message: "Psicólogo no encontrado"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      requisitos
    });

  } catch (error) {
    responderError(error, res);
  }
}

export async function cambiarEstadoRevisado(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    if (!UUID.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const {
      activo,
      credenciales_verificadas
    } = req.body ?? {};

    if (typeof activo !== "boolean") {
      res.status(400).json({
        success: false,
        message: "El estado debe ser booleano"
      });
      return;
    }

    if (
      activo &&
      credenciales_verificadas !== true
    ) {
      res.status(400).json({
        success: false,
        message:
          "Debes confirmar la revisión de las credenciales"
      });
      return;
    }

    const psicologo =
      await cambiarHabilitacionPsicologoBD(
        id,
        activo
      );

    res.status(200).json({
      success: true,
      message: activo
        ? "Psicólogo habilitado correctamente"
        : "Psicólogo desactivado correctamente",
      psicologo
    });

  } catch (error) {
    responderError(error, res);
  }
}

export async function verificarCertificadoRevisado(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    const idCertificacion = String(
      req.params.idCertificacion ?? ""
    );

    if (
      !UUID.test(id) ||
      !UUID.test(idCertificacion)
    ) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const {
      verificado,
      revision_confirmada
    } = req.body ?? {};

    if (typeof verificado !== "boolean") {
      res.status(400).json({
        success: false,
        message:
          "Debes indicar el estado de verificación"
      });
      return;
    }

    if (
      verificado &&
      revision_confirmada !== true
    ) {
      res.status(400).json({
        success: false,
        message:
          "Debes confirmar la revisión documental"
      });
      return;
    }

    const certificacion =
      await verificarCertificadoAdminBD(
        id,
        idCertificacion,
        verificado
      );

    res.status(200).json({
      success: true,
      message: verificado
        ? "Certificación verificada correctamente"
        : "Certificación marcada como no verificada",
      certificacion
    });

  } catch (error) {
    responderError(error, res);
  }
}
