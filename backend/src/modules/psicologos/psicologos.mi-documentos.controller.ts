
import type { Request, Response } from "express";

import {
  guardarMiCurriculum,
  descargarMiCurriculum,
  guardarMiFotografia,
  registrarMiCertificacion,
  consultarMisCertificaciones,
  descargarMiCertificacion,
  ErrorMisDocumentos
} from "./psicologos.mi-documentos.service";

function obtenerAuthId(res: Response): string {
  const authId = res.locals.usuario?.auth_id;

  if (typeof authId !== "string") {
    throw new ErrorMisDocumentos(
      401,
      "Usuario no autenticado"
    );
  }

  return authId;
}

function responderError(
  error: unknown,
  res: Response
): void {
  if (error instanceof ErrorMisDocumentos) {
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
      message: "El registro ya existe"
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
      message: "Los datos no cumplen las validaciones"
    });
    return;
  }

  console.error(
    "Error al gestionar documentos profesionales:",
    error
  );

  res.status(500).json({
    success: false,
    message: "No se pudo procesar el documento"
  });
}

function enviarPDF(
  res: Response,
  archivo: Buffer,
  nombre: string
): void {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${nombre}"`
  );
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  res.status(200).end(archivo);
}

// =====================================
// CURRICULUM
// =====================================

export async function subirMiCV(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const resultado = await guardarMiCurriculum(
      obtenerAuthId(res),
      req.file
    );

    res.status(200).json({
      success: true,
      message: "Curriculum actualizado correctamente",
      ...resultado
    });

  } catch (error) {
    responderError(error, res);
  }
}

export async function descargarMiCV(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const archivo = await descargarMiCurriculum(
      obtenerAuthId(res)
    );

    enviarPDF(res, archivo, "curriculum.pdf");

  } catch (error) {
    responderError(error, res);
  }
}

// =====================================
// FOTOGRAFÍA
// =====================================

export async function subirMiFoto(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const resultado = await guardarMiFotografia(
      obtenerAuthId(res),
      req.file
    );

    res.status(200).json({
      success: true,
      message: "Fotografía actualizada correctamente",
      ...resultado
    });

  } catch (error) {
    responderError(error, res);
  }
}

// =====================================
// CERTIFICACIONES
// =====================================

export async function registrarMiCertificado(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const certificado = await registrarMiCertificacion(
      obtenerAuthId(res),
      req.body,
      req.file
    );

    res.status(201).json({
      success: true,
      message:
        "Certificación registrada, pendiente de verificación",
      certificacion: certificado
    });

  } catch (error) {
    responderError(error, res);
  }
}

export async function listarMisCertificados(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const certificados =
      await consultarMisCertificaciones(
        obtenerAuthId(res)
      );

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      total: certificados.length,
      certificaciones: certificados
    });

  } catch (error) {
    responderError(error, res);
  }
}

export async function descargarMiCertificado(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const archivo = await descargarMiCertificacion(
      obtenerAuthId(res),
      String(req.params.idCertificacion ?? "")
    );

    enviarPDF(res, archivo, "certificacion.pdf");

  } catch (error) {
    responderError(error, res);
  }
}
