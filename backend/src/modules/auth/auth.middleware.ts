
import {
  Request,
  Response,
  NextFunction
} from "express";

import { supabase } from "../../config/supabase";

export async function verificarAutenticacion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "No se proporcionó un token válido"
    });
    return;
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    res.status(401).json({
      success: false,
      message: "Token vacío"
    });
    return;
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      res.status(401).json({
        success: false,
        message: "Sesión inválida o expirada"
      });
      return;
    }

    res.locals.usuario = {
      auth_id: data.user.id,
      correo: data.user.email
    };

    next();
  } catch (error) {
    console.error("Error de autenticación:", error);

    res.status(503).json({
      success: false,
      message: "No se pudo verificar la sesión"
    });
  }
}
