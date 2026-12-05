
import { pool } from "../../config/database";

export interface PerfilDocumental {
  id_psicologo: string;
  activo: boolean;
  curriculum_path: string | null;
  foto_perfil_url: string | null;
}

export interface CertificacionPropia {
  id_certificacion: string;
  nombre_certificacion: string;
  institucion_emisora: string | null;
  fecha_emision: string | null;
  archivo_path: string | null;
  verificado: boolean;
  fecha_registro: string;
}

export async function consultarPerfilDocumentalBD(
  authId: string
): Promise<PerfilDocumental | null> {
  const resultado = await pool.query<PerfilDocumental>(
    `
    SELECT
      ps.id_psicologo,
      ps.activo,
      ps.curriculum_path,
      ps.foto_perfil_url
    FROM public.psicologos ps
    INNER JOIN public.usuarios u
      ON u.id_persona = ps.id_persona
    WHERE u.auth_id = $1::uuid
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
    [authId]
  );

  return resultado.rows[0] ?? null;
}

export async function actualizarArchivoPropioBD(
  authId: string,
  idPsicologo: string,
  campo: "curriculum" | "foto",
  valorAnterior: string | null,
  nuevoValor: string
): Promise<boolean> {
  const columna =
    campo === "curriculum"
      ? "curriculum_path"
      : "foto_perfil_url";

  const resultado = await pool.query(
    `
    UPDATE public.psicologos ps
    SET ${columna} = $3
    WHERE ps.id_psicologo = $2::uuid
      AND ps.activo = FALSE
      AND ps.${columna}
          IS NOT DISTINCT FROM $4::text
      AND EXISTS (
        SELECT 1
        FROM public.usuarios u
        INNER JOIN public.usuario_roles ur
          ON ur.id_usuario = u.id_usuario
        INNER JOIN public.roles r
          ON r.id_rol = ur.id_rol
        WHERE u.id_persona = ps.id_persona
          AND u.auth_id = $1::uuid
          AND u.activo = TRUE
          AND r.nombre = 'psicologo'
          AND r.activo = TRUE
      )
    RETURNING ps.id_psicologo
    `,
    [
      authId,
      idPsicologo,
      nuevoValor,
      valorAnterior
    ]
  );

  return (resultado.rowCount ?? 0) === 1;
}

export async function registrarCertificacionPropiaBD(
  authId: string,
  idPsicologo: string,
  nombre: string,
  institucion: string | null,
  fecha: string | null,
  ruta: string
): Promise<CertificacionPropia | null> {
  const resultado =
    await pool.query<CertificacionPropia>(
      `
      INSERT INTO public.certificaciones_psicologos (
        id_psicologo,
        nombre_certificacion,
        institucion_emisora,
        fecha_emision,
        archivo_path,
        verificado
      )
      SELECT
        ps.id_psicologo,
        $3::text,
        $4::text,
        $5::date,
        $6::text,
        FALSE
      FROM public.psicologos ps
      INNER JOIN public.usuarios u
        ON u.id_persona = ps.id_persona
      WHERE ps.id_psicologo = $2::uuid
        AND ps.activo = FALSE
        AND u.auth_id = $1::uuid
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
      RETURNING
        id_certificacion,
        nombre_certificacion,
        institucion_emisora,
        fecha_emision::text AS fecha_emision,
        archivo_path,
        verificado,
        fecha_registro
      `,
      [
        authId,
        idPsicologo,
        nombre,
        institucion,
        fecha,
        ruta
      ]
    );

  return resultado.rows[0] ?? null;
}

export async function listarMisCertificacionesBD(
  authId: string
): Promise<CertificacionPropia[]> {
  const resultado =
    await pool.query<CertificacionPropia>(
      `
      SELECT
        c.id_certificacion,
        c.nombre_certificacion,
        c.institucion_emisora,
        c.fecha_emision::text AS fecha_emision,
        c.archivo_path,
        c.verificado,
        c.fecha_registro
      FROM public.certificaciones_psicologos c
      INNER JOIN public.psicologos ps
        ON ps.id_psicologo = c.id_psicologo
      INNER JOIN public.usuarios u
        ON u.id_persona = ps.id_persona
      WHERE u.auth_id = $1::uuid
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
      ORDER BY c.fecha_registro DESC
      `,
      [authId]
    );

  return resultado.rows;
}

export async function buscarMiCertificacionBD(
  authId: string,
  idCertificacion: string
): Promise<CertificacionPropia | null> {
  const resultado =
    await pool.query<CertificacionPropia>(
      `
      SELECT
        c.id_certificacion,
        c.nombre_certificacion,
        c.institucion_emisora,
        c.fecha_emision::text AS fecha_emision,
        c.archivo_path,
        c.verificado,
        c.fecha_registro
      FROM public.certificaciones_psicologos c
      INNER JOIN public.psicologos ps
        ON ps.id_psicologo = c.id_psicologo
      INNER JOIN public.usuarios u
        ON u.id_persona = ps.id_persona
      WHERE u.auth_id = $1::uuid
        AND u.activo = TRUE
        AND c.id_certificacion = $2::uuid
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
      [authId, idCertificacion]
    );

  return resultado.rows[0] ?? null;
}
