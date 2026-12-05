
import type { Request, Response } from "express";

import {
  calcularDisponibilidad,
  ErrorValidacionDisponibilidad
} from "./disponibilidad.service";

export async function consultarDisponibilidad(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const resultado = await calcularDisponibilidad(
      req.query
    );

    if (resultado.estado === "no_disponible") {
      res.status(404).json({
        success: false,
        message:
          "Psicólogo o servicio no disponible"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.json({
      success: true,
      fecha: resultado.fecha,
      modalidad: resultado.modalidad,
      duracion_minutos: resultado.duracion_minutos,
      total: resultado.total,
      horarios: resultado.horarios
    });

  } catch (error) {
    if (
      error instanceof ErrorValidacionDisponibilidad
    ) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error(
      "Error al calcular disponibilidad:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al consultar disponibilidad"
    });
  }
}
