
import type {
  Request,
  Response,
  NextFunction
} from "express";

import { obtenerPerfilUsuario } from "./auth.service";

export type RolSistema =
  | "administrador"
  | "recepcionista"
  | "psicologo"
  | "paciente";

export function autorizarRoles(
  ...rolesPermitidos: RolSistema[]
) {
  return async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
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

      if (resultado.estado !== "correcto") {
        res.status(403).json({
          success: false,
          message: "Usuario no autorizado"
        });
        return;
      }

      const tienePermiso = rolesPermitidos.some(
        rol => resultado.usuario.roles.includes(rol)
      );

      if (!tienePermiso) {
        res.status(403).json({
          success: false,
          message: "No tienes permisos para esta operación"
        });
        return;
      }

      // Guardar el perfil validado
      res.locals.perfil = resultado.usuario;

      next();

    } catch (error) {
      console.error("Error al verificar permisos:", error);

      res.status(500).json({
        success: false,
        message: "Error al verificar permisos"
      });
    }
  };
}
