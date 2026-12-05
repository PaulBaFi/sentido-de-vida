
import type { Request, Response } from "express";

import {
  consultarMisHorarios
} from "./horarios.psicologo.service";

export async function obtenerMisHorariosPsicologo(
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

    const resultado =
      await consultarMisHorarios(authId);

    if (!resultado) {
      res.status(404).json({
        success: false,
        message:
          "No se encontró un perfil profesional vinculado a tu cuenta"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: "Mis horarios obtenidos correctamente",
      id_psicologo: resultado.id_psicologo,
      total: resultado.horarios.length,
      horarios: resultado.horarios
    });

  } catch (error) {
    console.error(
      "Error al consultar mis horarios:",
      error
    );

    res.status(500).json({
      success: false,
      message: "No se pudieron obtener los horarios"
    });
  }
}
