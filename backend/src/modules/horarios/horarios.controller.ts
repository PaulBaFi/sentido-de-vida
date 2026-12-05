
import type { Request, Response } from "express";

import {
  consultarHorariosPublicos,
  consultarHorariosAdmin,
  registrarHorario,
  modificarHorario,
  ErrorValidacionHorario
} from "./horarios.service";

const uuidValido =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function manejarError(
  error: unknown,
  res: Response
): void {
  if (error instanceof ErrorValidacionHorario) {
    res.status(400).json({
      success: false,
      message: error.message
    });
    return;
  }

  const codigo = (error as { code?: string })?.code;

  if (codigo === "23P01" || codigo === "23505") {
    res.status(409).json({
      success: false,
      message: "El horario se superpone con otro existente"
    });
    return;
  }

  if (codigo === "23503") {
    res.status(404).json({
      success: false,
      message: "El psicólogo indicado no existe"
    });
    return;
  }

  if (codigo === "23514") {
    res.status(400).json({
      success: false,
      message: "El horario incumple una restricción"
    });
    return;
  }

  console.error("Error en horarios:", error);

  res.status(500).json({
    success: false,
    message: "Error interno al gestionar horarios"
  });
}

export async function obtenerHorariosPublicos(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.idPsicologo ?? "");

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const horarios = await consultarHorariosPublicos(id);

    res.json({
      success: true,
      total: horarios.length,
      horarios
    });
  } catch (error) {
    manejarError(error, res);
  }
}

export async function obtenerHorariosAdmin(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.idPsicologo ?? "");

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const horarios = await consultarHorariosAdmin(id);

    res.json({
      success: true,
      total: horarios.length,
      horarios
    });
  } catch (error) {
    manejarError(error, res);
  }
}

export async function crearHorario(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const horario = await registrarHorario(req.body);

    res.status(201).json({
      success: true,
      message: "Horario registrado correctamente",
      horario
    });
  } catch (error) {
    manejarError(error, res);
  }
}

export async function actualizarHorario(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador de horario inválido"
      });
      return;
    }

    const horario = await modificarHorario(id, req.body);

    if (!horario) {
      res.status(404).json({
        success: false,
        message: "Horario no encontrado"
      });
      return;
    }

    res.json({
      success: true,
      message: "Horario actualizado correctamente",
      horario
    });
  } catch (error) {
    manejarError(error, res);
  }
}
