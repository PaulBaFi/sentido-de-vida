
import type { Request, Response } from "express";

import { pool } from "../../config/database";

import {
  descargarDocumento
} from "../../shared/storage/storage.service";

const BUCKET = "psicologos-documentos";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PerfilPublico {
  id_psicologo: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  numero_colegiatura: string;
  especialidad: string | null;
  numero_rne: string | null;
  fecha_inicio_profesional: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
  foto_perfil_url: string | null;
  cv_disponible: boolean;
}

interface DocumentoPrivado {
  id_psicologo: string;
  archivo_path: string;
}

function obtenerId(
  valor: unknown
): string | null {
  const id = String(valor ?? "");

  return UUID.test(id) ? id : null;
}

function enviarPDF(
  res: Response,
  contenido: Buffer,
  nombre: string
): void {
  res.setHeader(
    "Content-Type",
    "application/pdf"
  );

  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${nombre}"`
  );

  res.setHeader(
    "Cache-Control",
    "private, no-store"
  );

  res.setHeader(
    "X-Content-Type-Options",
    "nosniff"
  );

  res.status(200).end(contenido);
}

async function obtenerDocumento(
  res: Response,
  documento: DocumentoPrivado | undefined,
  nombre: string
): Promise<void> {
  if (!documento?.archivo_path) {
    res.status(404).json({
      success: false,
      message: "Documento no disponible"
    });
    return;
  }

  // Impide consultar rutas de otros profesionales.
  if (
    !documento.archivo_path.startsWith(
      `${documento.id_psicologo}/`
    ) ||
    documento.archivo_path.split("/").includes("..")
  ) {
    res.status(404).json({
      success: false,
      message: "Documento no disponible"
    });
    return;
  }

  const contenido = await descargarDocumento(
    BUCKET,
    documento.archivo_path
  );

  enviarPDF(res, contenido, nombre);
}

// =====================================
// PERFIL PROFESIONAL PARA PACIENTES
// =====================================

export async function obtenerPerfilParaPaciente(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = obtenerId(req.params.id);

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const resultado =
      await pool.query<PerfilPublico>(
        `
        SELECT
          ps.id_psicologo,
          p.nombres,
          p.apellido_paterno,
          p.apellido_materno,
          ps.numero_colegiatura,
          ps.especialidad,
          ps.numero_rne,

          ps.fecha_inicio_profesional::text
            AS fecha_inicio_profesional,

          ps.formacion_academica,
          ps.descripcion_profesional,
          ps.foto_perfil_url,

          (
            NULLIF(
              BTRIM(ps.curriculum_path),
              ''
            ) IS NOT NULL
          ) AS cv_disponible

        FROM public.psicologos ps

        INNER JOIN public.personas p
          ON p.id_persona = ps.id_persona

        INNER JOIN public.usuarios u
          ON u.id_persona = ps.id_persona

        WHERE ps.id_psicologo = $1::uuid
          AND ps.activo = TRUE
          AND u.activo = TRUE
          AND EXISTS (
            SELECT 1
            FROM public.usuario_roles ur
            INNER JOIN public.roles r
              ON r.id_rol = ur.id_rol
            WHERE ur.id_usuario = u.id_usuario
              AND r.nombre = 'psicologo'
              AND r.activo = TRUE
          )

        LIMIT 1
        `,
        [id]
      );

    const perfil = resultado.rows[0];

    if (!perfil) {
      res.status(404).json({
        success: false,
        message:
          "El perfil profesional no está disponible"
      });
      return;
    }

    const certificados = await pool.query(
      `
      SELECT
        id_certificacion,
        nombre_certificacion,
        institucion_emisora,

        fecha_emision::text
          AS fecha_emision,

        TRUE AS verificado,

        (
          NULLIF(
            BTRIM(archivo_path),
            ''
          ) IS NOT NULL
        ) AS documento_disponible

      FROM public.certificaciones_psicologos

      WHERE id_psicologo = $1::uuid
        AND verificado = TRUE
        AND NULLIF(
          BTRIM(archivo_path),
          ''
        ) IS NOT NULL

      ORDER BY fecha_emision DESC NULLS LAST
      `,
      [id]
    );

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      perfil,
      certificaciones: certificados.rows
    });

  } catch (error) {
    console.error(
      "Error al consultar perfil para paciente:",
      error
    );

    res.status(500).json({
      success: false,
      message:
        "No se pudo consultar el perfil profesional"
    });
  }
}

// =====================================
// DESCARGAR CURRICULUM
// =====================================

export async function descargarCVParaPaciente(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = obtenerId(req.params.id);

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const resultado =
      await pool.query<DocumentoPrivado>(
        `
        SELECT
          ps.id_psicologo,
          ps.curriculum_path AS archivo_path

        FROM public.psicologos ps

        INNER JOIN public.usuarios u
          ON u.id_persona = ps.id_persona

        WHERE ps.id_psicologo = $1::uuid
          AND ps.activo = TRUE
          AND u.activo = TRUE
          AND NULLIF(
            BTRIM(ps.curriculum_path),
            ''
          ) IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.usuario_roles ur
            INNER JOIN public.roles r
              ON r.id_rol = ur.id_rol
            WHERE ur.id_usuario = u.id_usuario
              AND r.nombre = 'psicologo'
              AND r.activo = TRUE
          )

        LIMIT 1
        `,
        [id]
      );

    await obtenerDocumento(
      res,
      resultado.rows[0],
      "curriculum-profesional.pdf"
    );

  } catch (error) {
    console.error(
      "Error al descargar CV:",
      error
    );

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "No se pudo descargar el CV"
      });
    }
  }
}

// =====================================
// DESCARGAR CERTIFICACIÓN VERIFICADA
// =====================================

export async function descargarCertificadoParaPaciente(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const id = obtenerId(req.params.id);

    const idCertificacion = obtenerId(
      req.params.idCertificacion
    );

    if (!id || !idCertificacion) {
      res.status(400).json({
        success: false,
        message: "Identificador inválido"
      });
      return;
    }

    const resultado =
      await pool.query<DocumentoPrivado>(
        `
        SELECT
          ps.id_psicologo,
          c.archivo_path

        FROM public.certificaciones_psicologos c

        INNER JOIN public.psicologos ps
          ON ps.id_psicologo = c.id_psicologo

        INNER JOIN public.usuarios u
          ON u.id_persona = ps.id_persona

        WHERE ps.id_psicologo = $1::uuid
          AND c.id_certificacion = $2::uuid

          AND ps.activo = TRUE
          AND u.activo = TRUE
          AND c.verificado = TRUE

          AND NULLIF(
            BTRIM(c.archivo_path),
            ''
          ) IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.usuario_roles ur
            INNER JOIN public.roles r
              ON r.id_rol = ur.id_rol
            WHERE ur.id_usuario = u.id_usuario
              AND r.nombre = 'psicologo'
              AND r.activo = TRUE
          )

        LIMIT 1
        `,
        [id, idCertificacion]
      );

    await obtenerDocumento(
      res,
      resultado.rows[0],
      "certificacion-verificada.pdf"
    );

  } catch (error) {
    console.error(
      "Error al descargar certificación:",
      error
    );

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message:
          "No se pudo descargar la certificación"
      });
    }
  }
}
