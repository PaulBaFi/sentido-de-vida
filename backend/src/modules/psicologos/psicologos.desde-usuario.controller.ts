
import type { Request, Response } from "express";

import {
  registrarPsicologoDesdeUsuario
} from "./psicologos.desde-usuario.service";

import {
  ErrorVinculacionPsicologo
} from "./psicologos.desde-usuario.repository";

export async function crearPsicologoDesdeUsuario(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const resultado =
      await registrarPsicologoDesdeUsuario(
        req.params.idUsuario,
        req.body
      );

    res.setHeader("Cache-Control", "no-store");

    res.status(201).json({
      success: true,
      message:
        "Perfil profesional creado correctamente. Permanece inactivo hasta su verificación.",
      psicologo: resultado
    });

  } catch (error) {
    if (error instanceof ErrorVinculacionPsicologo) {
      res.status(error.estadoHTTP).json({
        success: false,
        message: error.message
      });
      return;
    }

    const codigo = (
      error as { code?: string } | null
    )?.code;

    if (codigo === "23505") {
      res.status(409).json({
        success: false,
        message:
          "La persona, colegiatura o RNE ya figura en un perfil profesional"
      });
      return;
    }

    if (codigo === "23503" || codigo === "23514") {
      res.status(409).json({
        success: false,
        message:
          "Los datos profesionales no cumplen las restricciones de registro"
      });
      return;
    }

    console.error(
      "Error al vincular perfil profesional:",
      error
    );

    res.status(500).json({
      success: false,
      message:
        "No se pudo registrar el perfil profesional"
    });
  }
}
