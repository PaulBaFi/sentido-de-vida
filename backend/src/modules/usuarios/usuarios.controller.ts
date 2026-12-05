
import type { Request, Response } from "express";

import {
  consultarUsuariosAdministrativos,
  ErrorUsuarios
} from "./usuarios.service";

export async function listarUsuariosAdministrativos(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const usuarios =
      await consultarUsuariosAdministrativos(
        req.query.buscar
      );

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message:
        "Usuarios administrativos obtenidos correctamente",
      total: usuarios.length,
      usuarios
    });

  } catch (error) {
    if (error instanceof ErrorUsuarios) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error(
      "Error al consultar usuarios:",
      error
    );

    res.status(500).json({
      success: false,
      message:
        "No se pudieron consultar los usuarios"
    });
  }
}
