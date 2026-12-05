
import { Router } from "express";
import { createClient } from "@supabase/supabase-js";
import { verificarAutenticacion } from "./auth.middleware";
import { obtenerMiPerfil } from "./auth.controller";
import { autorizarRoles } from "./auth.authorization.middleware";

import {
  registrarPacientePublico
} from "./auth.registro-paciente.controller";

const router = Router();

// Iniciar sesión
router.post("/login", async (req, res) => {
  try {
    const { correo, contrasena } = req.body ?? {};

    if (
      typeof correo !== "string" ||
      typeof contrasena !== "string" ||
      !correo.trim() ||
      !contrasena
    ) {
      res.status(400).json({
        success: false,
        message: "Correo y contraseña son obligatorios"
      });
      return;
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error("Supabase Auth no está configurado");
    }

    // Cliente independiente para cada inicio de sesión
    const authClient = createClient(
      supabaseUrl,
      supabaseKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        }
      }
    );

    const { data, error } =
      await authClient.auth.signInWithPassword({
        email: correo.trim(),
        password: contrasena
      });

    
    if (error || !data.session || !data.user) {
      console.error("Error Supabase Auth:", {
        codigo: error?.code ?? "sin_codigo",
        mensaje: error?.message ?? "No se recibió una sesión",
        estado: error?.status ?? 401
      });

      res.status(401).json({
        success: false,
        message: "No se pudo iniciar sesión"
      });
      return;
    }


    res.json({
      success: true,
      message: "Inicio de sesión exitoso",
      usuario: {
        auth_id: data.user.id,
        correo: data.user.email
      },
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    });

  } catch (error) {
    console.error("Error al iniciar sesión:", error);

    res.status(500).json({
      success: false,
      message: "Error interno al iniciar sesión"
    });
  }
});

// Obtener usuario autenticado

router.post(
  "/registro-paciente",
  registrarPacientePublico
);

router.get(
  "/me",
  verificarAutenticacion,
  obtenerMiPerfil
);


// Ruta temporal para comprobar permisos
if (process.env.NODE_ENV !== "production") {
  router.get(
    "/prueba-admin",
    verificarAutenticacion,
    autorizarRoles("administrador"),
    (_req, res) => {
      res.json({
        success: true,
        message: "Acceso autorizado como administrador"
      });
    }
  );
}

export default router;
