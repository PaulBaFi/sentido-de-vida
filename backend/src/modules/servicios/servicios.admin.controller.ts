
import type { Request, Response } from "express";

import {
  obtenerServiciosAdmin
} from "./servicios.admin.service";

export async function listarServiciosAdministracion(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const servicios = await obtenerServiciosAdmin();

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: "Servicios administrativos obtenidos correctamente",
      total: servicios.length,
      servicios
    });

  } catch (error) {
    console.error(
      "Error al consultar servicios:",
      error
    );

    res.status(500).json({
      success: false,
      message: "No se pudieron consultar los servicios"
    });
  }
}
