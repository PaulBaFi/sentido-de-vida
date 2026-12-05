
import type { Request, Response } from "express";

import {
  obtenerPsicologosDisponibles,
  obtenerDetallePsicologo,
  crearPerfilPsicologo,
  modificarPerfilPsicologo,
  modificarEstadoPsicologo,
  cargarCurriculumPsicologo,
  obtenerCurriculumPsicologo,
  registrarCertificacionProfesional,
  consultarCertificacionesPsicologo,
  descargarCertificacionProfesional,
  verificarCertificacionProfesional,
  registrarFotoPsicologo
} from "./psicologos.service";

export async function obtenerPsicologos(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const psicologos = await obtenerPsicologosDisponibles();

    res.json({
      success: true,
      message: "Psicólogos obtenidos correctamente",
      total: psicologos.length,
      psicologos
    });
  } catch (error) {
    console.error("Error al listar psicólogos:", error);

    res.status(500).json({
      success: false,
      message: "Error al consultar los psicólogos"
    });
  }
}

export async function obtenerPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador de psicólogo inválido"
      });
      return;
    }

    const psicologo = await obtenerDetallePsicologo(id);

    if (!psicologo) {
      res.status(404).json({
        success: false,
        message: "Psicólogo no encontrado"
      });
      return;
    }

    res.json({
      success: true,
      psicologo
    });
  } catch (error) {
    console.error("Error al consultar psicólogo:", error);

    res.status(500).json({
      success: false,
      message: "Error al consultar el psicólogo"
    });
  }
}


export async function crearPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const {
      id_persona,
      numero_colegiatura,
      especialidad
    } = req.body ?? {};

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      typeof id_persona !== "string" ||
      !uuidValido.test(id_persona)
    ) {
      res.status(400).json({
        success: false,
        message: "Identificador de persona inválido"
      });
      return;
    }

    if (
      typeof numero_colegiatura !== "string" ||
      !numero_colegiatura.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "El número de colegiatura es obligatorio"
      });
      return;
    }

    if (
      especialidad !== undefined &&
      especialidad !== null &&
      typeof especialidad !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Especialidad inválida"
      });
      return;
    }

    const psicologo = await crearPerfilPsicologo({
      id_persona,
      numero_colegiatura: numero_colegiatura.trim(),
      especialidad: especialidad?.trim() || null
    });

    if (!psicologo) {
      res.status(409).json({
        success: false,
        message:
          "Persona no habilitada, perfil existente o colegiatura duplicada"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Psicólogo registrado, pendiente de validación",
      psicologo
    });

  } catch (error) {
    console.error("Error al registrar psicólogo:", error);

    res.status(500).json({
      success: false,
      message: "Error al registrar el psicólogo"
    });
  }
}


export async function actualizarPerfilPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador de psicólogo inválido"
      });
      return;
    }

    const resultado = await modificarPerfilPsicologo(
      id,
      req.body
    );

    if (resultado.estado === "invalido") {
      res.status(400).json({
        success: false,
        message: resultado.mensaje
      });
      return;
    }

    if (resultado.estado === "no_encontrado") {
      res.status(404).json({
        success: false,
        message: "Psicólogo no encontrado"
      });
      return;
    }

    res.json({
      success: true,
      message: "Perfil profesional actualizado correctamente",
      psicologo: resultado.psicologo
    });

  } catch (error) {
    console.error("Error al actualizar psicólogo:", error);

    res.status(500).json({
      success: false,
      message: "Error al actualizar el perfil profesional"
    });
  }
}


export async function actualizarEstadoPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador de psicólogo inválido"
      });
      return;
    }

    const {
      activo,
      credenciales_verificadas
    } = req.body ?? {};

    const resultado = await modificarEstadoPsicologo(
      id,
      activo,
      credenciales_verificadas
    );

    if (resultado.estado === "invalido") {
      res.status(400).json({
        success: false,
        message: resultado.mensaje
      });
      return;
    }

    if (resultado.estado === "no_disponible") {
      res.status(409).json({
        success: false,
        message: resultado.mensaje
      });
      return;
    }

    res.json({
      success: true,
      message: activo
        ? "Psicólogo activado correctamente"
        : "Psicólogo desactivado correctamente",
      psicologo: resultado.psicologo
    });

  } catch (error) {
    console.error("Error al cambiar estado:", error);

    res.status(500).json({
      success: false,
      message: "Error al modificar el estado del psicólogo"
    });
  }
}


export async function subirCurriculumPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador de psicólogo inválido"
      });
      return;
    }

    if (
      !Buffer.isBuffer(req.body) ||
      req.body.length === 0 ||
      req.body.subarray(0, 5).toString() !== "%PDF-"
    ) {
      res.status(400).json({
        success: false,
        message: "Debes proporcionar un archivo PDF"
      });
      return;
    }

    const psicologo = await cargarCurriculumPsicologo(
      id,
      req.body
    );

    if (!psicologo) {
      res.status(409).json({
        success: false,
        message: "Psicólogo inexistente o currículum ya registrado"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Currículum registrado correctamente",
      psicologo
    });

  } catch (error) {
    console.error("Error al registrar currículum:", error);

    res.status(500).json({
      success: false,
      message: "Error al registrar el currículum"
    });
  }
}


export async function descargarCurriculumPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const documento = await obtenerCurriculumPsicologo(id);

    if (!documento) {
      res.status(404).json({
        success: false,
        message: "El psicólogo no tiene currículum registrado"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="curriculum-psicologo.pdf"'
    );
    res.type("application/pdf");
    res.send(documento);

  } catch (error) {
    console.error("Error al descargar currículum:", error);

    res.status(500).json({
      success: false,
      message: "Error al descargar el currículum"
    });
  }
}


export async function crearCertificacionPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const idPsicologo = String(req.params.id ?? "");

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidValido.test(idPsicologo)) {
      res.status(400).json({
        success: false,
        message: "Identificador de psicólogo inválido"
      });
      return;
    }

    const {
      nombre_certificacion,
      institucion_emisora,
      fecha_emision
    } = req.body ?? {};

    if (
      typeof nombre_certificacion !== "string" ||
      !nombre_certificacion.trim() ||
      nombre_certificacion.length > 150 ||
      typeof institucion_emisora !== "string" ||
      !institucion_emisora.trim() ||
      institucion_emisora.length > 150
    ) {
      res.status(400).json({
        success: false,
        message: "Nombre e institución son obligatorios"
      });
      return;
    }

    const fecha = fecha_emision || null;

    if (fecha !== null) {
      if (
        typeof fecha !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
        !Number.isFinite(Date.parse(`${fecha}T00:00:00Z`)) ||
        new Date(`${fecha}T00:00:00Z`)
          .toISOString().slice(0, 10) !== fecha
      ) {
        res.status(400).json({
          success: false,
          message: "Fecha de emisión inválida"
        });
        return;
      }
    }

    if (
      !req.file ||
      req.file.mimetype !== "application/pdf" ||
      req.file.buffer.subarray(0, 5).toString() !== "%PDF-"
    ) {
      res.status(400).json({
        success: false,
        message: "Debes adjuntar un archivo PDF válido"
      });
      return;
    }

    const certificacion =
      await registrarCertificacionProfesional(
        idPsicologo,
        nombre_certificacion.trim(),
        institucion_emisora.trim(),
        fecha,
        req.file.buffer
      );

    if (!certificacion) {
      res.status(404).json({
        success: false,
        message: "Psicólogo no encontrado"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Certificación registrada correctamente",
      certificacion
    });

  } catch (error) {
    console.error("Error al registrar certificación:", error);

    res.status(500).json({
      success: false,
      message: "Error al registrar la certificación"
    });
  }
}


export async function obtenerCertificacionesPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador de psicólogo inválido"
      });
      return;
    }

    const certificaciones =
      await consultarCertificacionesPsicologo(id);

    if (!certificaciones) {
      res.status(404).json({
        success: false,
        message: "Psicólogo no encontrado"
      });
      return;
    }

    res.json({
      success: true,
      message: "Certificaciones obtenidas correctamente",
      total: certificaciones.length,
      certificaciones
    });

  } catch (error) {
    console.error("Error al consultar certificaciones:", error);

    res.status(500).json({
      success: false,
      message: "Error al consultar certificaciones"
    });
  }
}


export async function descargarArchivoCertificacion(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const idPsicologo = String(req.params.id ?? "");
    const idCertificacion = String(
      req.params.idCertificacion ?? ""
    );

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      !uuidValido.test(idPsicologo) ||
      !uuidValido.test(idCertificacion)
    ) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const documento =
      await descargarCertificacionProfesional(
        idPsicologo,
        idCertificacion
      );

    if (!documento) {
      res.status(404).json({
        success: false,
        message: "Certificación no encontrada"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="certificacion.pdf"'
    );
    res.type("application/pdf");

    res.end(documento);

  } catch (error) {
    console.error(
      "Error al descargar certificación:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al descargar la certificación"
    });
  }
}


export async function actualizarVerificacionCertificacion(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const idPsicologo = String(req.params.id ?? "");
    const idCertificacion = String(
      req.params.idCertificacion ?? ""
    );

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      !uuidValido.test(idPsicologo) ||
      !uuidValido.test(idCertificacion)
    ) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const {
      verificado,
      revision_confirmada
    } = req.body ?? {};

    if (typeof verificado !== "boolean") {
      res.status(400).json({
        success: false,
        message: "El estado de verificación es obligatorio"
      });
      return;
    }

    if (verificado && revision_confirmada !== true) {
      res.status(400).json({
        success: false,
        message: "Debes confirmar la revisión documental"
      });
      return;
    }

    const certificacion =
      await verificarCertificacionProfesional(
        idPsicologo,
        idCertificacion,
        verificado
      );

    if (!certificacion) {
      res.status(409).json({
        success: false,
        message:
          "Certificación inexistente o no habilitada para verificación"
      });
      return;
    }

    res.json({
      success: true,
      message: verificado
        ? "Certificación verificada correctamente"
        : "Certificación marcada como no verificada",
      certificacion
    });

  } catch (error) {
    console.error(
      "Error al verificar certificación:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al actualizar la certificación"
    });
  }
}


export async function subirFotoPsicologo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");

    const uuidValido =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidValido.test(id)) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const archivo = req.file;

    if (!archivo) {
      res.status(400).json({
        success: false,
        message: "Debes adjuntar una fotografía"
      });
      return;
    }

    const tipo = archivo.mimetype;
    const buffer = archivo.buffer;

    const esJpeg =
      tipo === "image/jpeg" &&
      buffer.subarray(0, 3).equals(
        Buffer.from([0xff, 0xd8, 0xff])
      );

    const esPng =
      tipo === "image/png" &&
      buffer.subarray(0, 8).equals(
        Buffer.from("89504e470d0a1a0a", "hex")
      );

    const esWebp =
      tipo === "image/webp" &&
      buffer.subarray(0, 4).toString() === "RIFF" &&
      buffer.subarray(8, 12).toString() === "WEBP";

    if (!esJpeg && !esPng && !esWebp) {
      res.status(400).json({
        success: false,
        message: "Formato de imagen no permitido"
      });
      return;
    }

    const psicologo = await registrarFotoPsicologo(
      id,
      buffer,
      tipo as "image/jpeg" | "image/png" | "image/webp"
    );

    if (!psicologo) {
      res.status(409).json({
        success: false,
        message: "Psicólogo inexistente o fotografía ya registrada"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Fotografía registrada correctamente",
      psicologo
    });

  } catch (error) {
    console.error("Error al subir fotografía:", error);

    res.status(500).json({
      success: false,
      message: "Error al registrar la fotografía"
    });
  }
}

