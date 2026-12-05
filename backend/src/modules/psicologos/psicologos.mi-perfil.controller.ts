
import type {
  Request,
  Response
} from "express";

import {
  consultarPerfilProfesional,
  registrarPerfilProfesional,
  modificarPerfilProfesional
} from "./psicologos.mi-perfil.service";

import {
  ErrorPerfilProfesional
} from "./psicologos.mi-perfil.repository";

// =====================================
// MANEJAR ERRORES
// =====================================

function responderError(
  error: unknown,
  res: Response
): void {
  if (error instanceof ErrorPerfilProfesional) {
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
        "La persona, colegiatura o RNE ya está registrado"
    });
    return;
  }

  if (
    codigo === "23514" ||
    codigo === "23502" ||
    codigo === "22001" ||
    codigo === "22007"
  ) {
    res.status(400).json({
      success: false,
      message:
        "Los datos no cumplen las restricciones del registro profesional"
    });
    return;
  }

  console.error(
    "Error en el perfil profesional:",
    error
  );

  res.status(500).json({
    success: false,
    message:
      "No se pudo procesar el perfil profesional"
  });
}

// =====================================
// CONSULTAR MI PERFIL
// =====================================

export async function obtenerMiPerfilProfesional(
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

    const perfil =
      await consultarPerfilProfesional(authId);

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: perfil
        ? "Perfil profesional obtenido correctamente"
        : "Todavía no tienes un perfil profesional",
      tiene_perfil: perfil !== null,
      perfil
    });

  } catch (error) {
    responderError(error, res);
  }
}

// =====================================
// CREAR MI PERFIL
// =====================================

export async function crearMiPerfilProfesional(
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

    const perfil =
      await registrarPerfilProfesional(
        authId,
        req.body
      );

    res.setHeader("Cache-Control", "no-store");

    res.status(201).json({
      success: true,
      message:
        "Perfil profesional registrado. Se encuentra pendiente de revisión administrativa.",
      perfil
    });

  } catch (error) {
    responderError(error, res);
  }
}

// =====================================
// ACTUALIZAR MI PERFIL
// =====================================

export async function guardarMiPerfilProfesional(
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

    const perfil =
      await modificarPerfilProfesional(
        authId,
        req.body
      );

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message:
        "Información profesional actualizada correctamente",
      perfil
    });

  } catch (error) {
    responderError(error, res);
  }
}
