
import type { Request, Response } from "express";
import { obtenerPerfilUsuario } from "./auth.service";

export async function obtenerMiPerfil(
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

    const resultado = await obtenerPerfilUsuario(authId);

    if (resultado.estado === "no_registrado") {
      res.status(404).json({
        success: false,
        message: "Usuario no registrado en el sistema"
      });
      return;
    }

    if (resultado.estado === "inactivo") {
      res.status(403).json({
        success: false,
        message: "Cuenta desactivada"
      });
      return;
    }

    res.json({
      success: true,
      message: "Perfil obtenido correctamente",
      usuario: resultado.usuario
    });

  } catch (error) {
    console.error("Error al obtener perfil:", error);

    res.status(500).json({
      success: false,
      message: "Error interno del servidor"
    });
  }
}
