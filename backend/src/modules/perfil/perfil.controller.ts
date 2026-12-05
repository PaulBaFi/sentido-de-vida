
import type { Request, Response } from "express";

import {
  obtenerMiPerfil,
  modificarMiPerfil,
  ErrorPerfil
} from "./perfil.service";

export async function consultarPerfil(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "No autenticado"
      });
      return;
    }

    const perfil = await obtenerMiPerfil(authId);

    if (!perfil) {
      res.status(404).json({
        success: false,
        message: "Perfil no encontrado"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: "Perfil obtenido correctamente",
      perfil
    });

  } catch (error) {
    console.error("Error al consultar el perfil:", error);

    res.status(500).json({
      success: false,
      message: "No se pudo consultar el perfil"
    });
  }
}

export async function actualizarPerfil(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "No autenticado"
      });
      return;
    }

    const perfil = await modificarMiPerfil(
      authId,
      req.body
    );

    if (!perfil) {
      res.status(404).json({
        success: false,
        message: "Perfil no encontrado"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: "Perfil actualizado correctamente",
      perfil
    });

  } catch (error: unknown) {
    if (error instanceof ErrorPerfil) {
      res.status(400).json({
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
          "El DNI ya está registrado. Si te pertenece, " +
          "comunícate con administración."
      });
      return;
    }

    if (codigo === "23514") {
      res.status(400).json({
        success: false,
        message:
          "Uno de los datos no cumple las validaciones"
      });
      return;
    }

    console.error("Error al actualizar perfil:", error);

    res.status(500).json({
      success: false,
      message: "No se pudo actualizar el perfil"
    });
  }
}
