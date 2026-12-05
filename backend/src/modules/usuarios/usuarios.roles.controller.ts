
import type { Request, Response } from "express";

import {
  gestionarRolUsuario
} from "./usuarios.roles.service";

import {
  ErrorGestionRoles
} from "./usuarios.roles.repository";

export async function cambiarRolUsuario(
  req: Request,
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

    const resultado = await gestionarRolUsuario(
      authId,
      req.params.idUsuario,
      req.body
    );

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: "Roles actualizados correctamente",
      usuario: resultado
    });

  } catch (error) {
    if (error instanceof ErrorGestionRoles) {
      res.status(error.codigoHTTP).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error(
      "Error al gestionar el rol de usuario:",
      error
    );

    res.status(500).json({
      success: false,
      message: "No se pudo modificar el rol del usuario"
    });
  }
}
