
import type { Request, Response } from "express";

import {
  obtenerPsicologosAdmin
} from "./psicologos.admin.service";

export async function listarPsicologosAdministracion(
  _req: Request,
  res: Response
): Promise<void> {

  try {
    const psicologos =
      await obtenerPsicologosAdmin();

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message:
        "Psicólogos administrativos obtenidos correctamente",
      total: psicologos.length,
      psicologos
    });

  } catch (error) {
    console.error(
      "Error al listar psicólogos administrativos:",
      error
    );

    res.status(500).json({
      success: false,
      message:
        "No se pudieron consultar los profesionales"
    });
  }
}
