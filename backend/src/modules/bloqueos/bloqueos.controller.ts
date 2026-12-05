
import type { Request, Response } from "express";

import {
  crearBloqueo,
  consultarBloqueos,
  ErrorValidacionBloqueo
} from "./bloqueos.service";

const uuidValido =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function manejarError(
  error: unknown,
  res: Response
): void {
  if (error instanceof ErrorValidacionBloqueo) {
    res.status(400).json({
      success: false,
      message: error.message
    });
    return;
  }

  const codigo = (error as { code?: string })?.code;

  if (codigo === "23P01") {
    res.status(409).json({
      success: false,
      message: "El bloqueo se superpone con otro existente"
    });
    return;
  }

  if (codigo === "23503") {
    res.status(404).json({
      success: false,
      message: "El psicólogo no existe"
    });
    return;
  }

  if (codigo === "23514") {
    res.status(400).json({
      success: false,
      message: "El bloqueo incumple una restricción de la base de datos"
    });
    return;
  }

  console.error("Error en bloqueos:", error);

  res.status(500).json({
    success: false,
    message: "Error interno al gestionar bloqueos"
  });
}

export async function registrarBloqueo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const bloqueo = await crearBloqueo(req.body);

    res.status(201).json({
      success: true,
      message: "Bloqueo registrado correctamente",
      bloqueo
    });
  } catch (error) {
    manejarError(error, res);
  }
}

export async function obtenerBloqueosPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(
      req.params.idPsicologo ?? ""
    );

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const bloqueos = await consultarBloqueos(id);

    res.json({
      success: true,
      total: bloqueos.length,
      bloqueos
    });
  } catch (error) {
    manejarError(error, res);
  }
}
