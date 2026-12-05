
import type { Request, Response } from "express";

import {
  registrarPacienteAuth
} from "./auth.registro-paciente.service";

export async function registrarPacientePublico(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const body = req.body;

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      res.status(400).json({
        success: false,
        message: "Datos de registro inválidos"
      });
      return;
    }

    // No aceptar solicitudes que intenten
    // asignar permisos administrativos.
    const camposPermitidos = new Set([
      "nombres",
      "apellido_paterno",
      "apellido_materno",
      "correo",
      "contrasena"
    ]);

    if (
      Object.keys(body).some(
        (campo) => !camposPermitidos.has(campo)
      )
    ) {
      res.status(400).json({
        success: false,
        message: "El formulario contiene campos no permitidos"
      });
      return;
    }

    const nombres = body.nombres;
    const apellidoPaterno = body.apellido_paterno;
    const apellidoMaterno = body.apellido_materno;
    const correo = body.correo;
    const contrasena = body.contrasena;

    if (
      typeof nombres !== "string" ||
      typeof apellidoPaterno !== "string" ||
      typeof correo !== "string" ||
      typeof contrasena !== "string" ||
      (
        apellidoMaterno !== undefined &&
        typeof apellidoMaterno !== "string"
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Los campos contienen valores inválidos"
      });
      return;
    }

    const nombresLimpios = nombres.trim();
    const paternoLimpio = apellidoPaterno.trim();
    const maternoLimpio =
      (apellidoMaterno || "").trim();

    const correoLimpio =
      correo.trim().toLowerCase();

    const correoValido =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        correoLimpio
      );

    if (
      nombresLimpios.length < 2 ||
      nombresLimpios.length > 100 ||
      paternoLimpio.length < 2 ||
      paternoLimpio.length > 100 ||
      maternoLimpio.length > 100 ||
      !correoValido ||
      correoLimpio.length > 254 ||
      contrasena.length < 10 ||
      contrasena.length > 128
    ) {
      res.status(400).json({
        success: false,
        message:
          "Verifica los nombres, correo y contraseña. " +
          "La contraseña debe tener entre 10 y 128 caracteres."
      });
      return;
    }

    await registrarPacienteAuth({
      nombres: nombresLimpios,
      apellido_paterno: paternoLimpio,
      apellido_materno: maternoLimpio,
      correo: correoLimpio,
      contrasena
    });

    res.status(200).json({
      success: true,
      message:
        "Si la dirección puede registrarse, " +
        "recibirás un correo para confirmar tu cuenta."
    });

  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "LIMITE_REGISTRO"
    ) {
      res.status(429).json({
        success: false,
        message:
          "Se alcanzó el límite temporal de registros. " +
          "Inténtalo más tarde."
      });
      return;
    }

    console.error(
      "No se pudo completar la solicitud de registro"
    );

    res.status(400).json({
      success: false,
      message:
        "No se pudo iniciar el registro. " +
        "Verifica los datos o inténtalo más tarde."
    });
  }
}
