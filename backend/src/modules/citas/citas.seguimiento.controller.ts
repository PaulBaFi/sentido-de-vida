
import type { Request, Response } from "express";

import {
  consultarMisReprogramaciones
} from "./citas.seguimiento.service";

export async function obtenerMisReprogramaciones(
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

    const solicitudes =
      await consultarMisReprogramaciones(authId);

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message:
        "Mis reprogramaciones obtenidas correctamente",
      total: solicitudes.length,
      solicitudes
    });

  } catch (error) {
    console.error(
      "Error al consultar mis reprogramaciones:",
      error
    );

    res.status(500).json({
      success: false,
      message:
        "Error al consultar las solicitudes de reprogramación"
    });
  }
}
