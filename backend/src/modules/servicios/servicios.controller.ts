
import type { Request, Response } from "express";

import {
  consultarServicios,
  registrarServicio,
  modificarServicio,
  ErrorValidacionServicio
} from "./servicios.service";

const uuidValido =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function manejarError(
  error: unknown,
  res: Response
): void {
  if (error instanceof ErrorValidacionServicio) {
    res.status(400).json({
      success: false,
      message: error.message
    });
    return;
  }

  console.error("Error en servicios:", error);

  res.status(500).json({
    success: false,
    message: "Error interno al gestionar servicios"
  });
}

// GET: consultar servicios activos
export async function obtenerServicios(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const servicios = await consultarServicios();

    res.json({
      success: true,
      total: servicios.length,
      servicios
    });
  } catch (error) {
    manejarError(error, res);
  }
}

// POST: registrar servicio
export async function crearServicio(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const servicio = await registrarServicio(req.body);

    res.status(201).json({
      success: true,
      message: "Servicio registrado correctamente",
      servicio
    });
  } catch (error) {
    manejarError(error, res);
  }
}

// PATCH: actualizar servicio
export async function actualizarServicio(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const servicio = await modificarServicio(
      id,
      req.body
    );

    if (!servicio) {
      res.status(404).json({
        success: false,
        message: "Servicio no encontrado"
      });
      return;
    }

    res.json({
      success: true,
      message: "Servicio actualizado correctamente",
      servicio
    });
  } catch (error) {
    manejarError(error, res);
  }
}
