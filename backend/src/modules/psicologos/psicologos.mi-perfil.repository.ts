
import type { PoolClient } from "pg";

import { pool } from "../../config/database";

// =====================================
// TIPOS
// =====================================

export class ErrorPerfilProfesional extends Error {
  constructor(
    public readonly estadoHTTP: number,
    message: string
  ) {
    super(message);
    this.name = "ErrorPerfilProfesional";
  }
}

export interface DatosProfesionales {
  numero_colegiatura: string;
  especialidad: string | null;
  numero_rne: string | null;
  fecha_inicio_profesional: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
}

export interface MiPerfilProfesional {
  id_psicologo: string;
  numero_colegiatura: string;
  especialidad: string | null;
  numero_rne: string | null;
  fecha_inicio_profesional: string | null;
  fecha_ingreso_centro: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
  foto_perfil_url: string | null;
  curriculum_path: string | null;
  activo: boolean;
  fecha_registro: string;
  fecha_modificacion: string | null;
}

interface CuentaProfesional {
  id_persona: string;
  dni: string | null;
}

// =====================================
// CONSULTAR MI PERFIL
// =====================================

export async function consultarMiPerfilProfesionalBD(
  authId: string
): Promise<MiPerfilProfesional | null> {
  const resultado =
    await pool.query<MiPerfilProfesional>(
      `
      SELECT
        ps.id_psicologo,
        ps.numero_colegiatura,
        ps.especialidad,
        ps.numero_rne,
        ps.fecha_inicio_profesional::text
          AS fecha_inicio_profesional,
        ps.fecha_ingreso_centro::text
          AS fecha_ingreso_centro,
        ps.formacion_academica,
        ps.descripcion_profesional,
        ps.foto_perfil_url,
        ps.curriculum_path,
        ps.activo,
        ps.fecha_registro,
        ps.fecha_modificacion

      FROM public.usuarios u

      INNER JOIN public.psicologos ps
        ON ps.id_persona = u.id_persona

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

// =====================================
// OBTENER CUENTA AUTORIZADA
// =====================================

async function obtenerCuentaProfesional(
  cliente: PoolClient,
  authId: string
): Promise<CuentaProfesional> {
  const resultado =
    await cliente.query<CuentaProfesional>(
      `
      SELECT
        u.id_persona,
        p.dni

      FROM public.usuarios u

      INNER JOIN public.personas p
        ON p.id_persona = u.id_persona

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

        AND EXISTS (
          SELECT 1
          FROM public.pacientes pa
          WHERE pa.id_persona = u.id_persona
            AND pa.activo = TRUE
        )

      FOR UPDATE OF u
      `,
      [authId]
    );

  const cuenta = resultado.rows[0];

  if (!cuenta) {
    throw new ErrorPerfilProfesional(
      403,
      "Tu cuenta no está habilitada para gestionar un perfil profesional"
    );
  }

  if (
    !cuenta.dni ||
    !/^[0-9]{8}$/.test(cuenta.dni)
  ) {
    throw new ErrorPerfilProfesional(
      409,
      "Debes registrar un DNI válido en tu perfil personal"
    );
  }

  return cuenta;
}

// =====================================
// CREAR MI PERFIL PROFESIONAL
// =====================================

export async function crearMiPerfilProfesionalBD(
  authId: string,
  datos: DatosProfesionales
): Promise<MiPerfilProfesional> {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    // Coordinar con los cambios de roles.
    await cliente.query(
      "SELECT pg_advisory_xact_lock(2026, 20)"
    );

    const cuenta =
      await obtenerCuentaProfesional(
        cliente,
        authId
      );

    const existente = await cliente.query(
      `
      SELECT 1
      FROM public.psicologos
      WHERE id_persona = $1::uuid
      LIMIT 1
      `,
      [cuenta.id_persona]
    );

    if (existente.rowCount) {
      throw new ErrorPerfilProfesional(
        409,
        "Ya tienes un perfil profesional. Utiliza la opción Editar."
      );
    }

    const resultado =
      await cliente.query<MiPerfilProfesional>(
        `
        INSERT INTO public.psicologos (
          id_persona,
          numero_colegiatura,
          especialidad,
          numero_rne,
          fecha_inicio_profesional,
          formacion_academica,
          descripcion_profesional,
          activo
        )
        VALUES (
          $1::uuid,
          $2,
          $3,
          $4,
          $5::date,
          $6,
          $7,
          FALSE
        )
        RETURNING
          id_psicologo,
          numero_colegiatura,
          especialidad,
          numero_rne,
          fecha_inicio_profesional::text
            AS fecha_inicio_profesional,
          fecha_ingreso_centro::text
            AS fecha_ingreso_centro,
          formacion_academica,
          descripcion_profesional,
          foto_perfil_url,
          curriculum_path,
          activo,
          fecha_registro,
          fecha_modificacion
        `,
        [
          cuenta.id_persona,
          datos.numero_colegiatura,
          datos.especialidad,
          datos.numero_rne,
          datos.fecha_inicio_profesional,
          datos.formacion_academica,
          datos.descripcion_profesional
        ]
      );

    const perfil = resultado.rows[0];

    if (!perfil) {
      throw new ErrorPerfilProfesional(
        500,
        "No se pudo crear el perfil profesional"
      );
    }

    await cliente.query("COMMIT");

    return perfil;

  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;

  } finally {
    cliente.release();
  }
}

// =====================================
// ACTUALIZAR MI PERFIL PROFESIONAL
// =====================================

export async function actualizarMiPerfilProfesionalBD(
  authId: string,
  datos: DatosProfesionales
): Promise<MiPerfilProfesional> {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    await cliente.query(
      "SELECT pg_advisory_xact_lock(2026, 20)"
    );

    const cuenta =
      await obtenerCuentaProfesional(
        cliente,
        authId
      );

    const resultadoActual =
      await cliente.query<{
        id_psicologo: string;
        activo: boolean;
      }>(
        `
        SELECT id_psicologo, activo
        FROM public.psicologos
        WHERE id_persona = $1::uuid
        FOR UPDATE
        `,
        [cuenta.id_persona]
      );

    const actual = resultadoActual.rows[0];

    if (!actual) {
      throw new ErrorPerfilProfesional(
        404,
        "Todavía no has creado tu perfil profesional"
      );
    }

    // Por ahora, un perfil ya habilitado no
    // puede cambiar sus credenciales sin
    // un proceso de revisión administrativa.
    if (actual.activo) {
      throw new ErrorPerfilProfesional(
        409,
        "Tu perfil está habilitado. Solicita a administración la revisión de los cambios."
      );
    }

    const resultado =
      await cliente.query<MiPerfilProfesional>(
        `
        UPDATE public.psicologos
        SET
          numero_colegiatura = $2,
          especialidad = $3,
          numero_rne = $4,
          fecha_inicio_profesional = $5::date,
          formacion_academica = $6,
          descripcion_profesional = $7

        WHERE id_psicologo = $1::uuid

        RETURNING
          id_psicologo,
          numero_colegiatura,
          especialidad,
          numero_rne,
          fecha_inicio_profesional::text
            AS fecha_inicio_profesional,
          fecha_ingreso_centro::text
            AS fecha_ingreso_centro,
          formacion_academica,
          descripcion_profesional,
          foto_perfil_url,
          curriculum_path,
          activo,
          fecha_registro,
          fecha_modificacion
        `,
        [
          actual.id_psicologo,
          datos.numero_colegiatura,
          datos.especialidad,
          datos.numero_rne,
          datos.fecha_inicio_profesional,
          datos.formacion_academica,
          datos.descripcion_profesional
        ]
      );

    const perfil = resultado.rows[0];

    if (!perfil) {
      throw new ErrorPerfilProfesional(
        500,
        "No se pudo actualizar el perfil"
      );
    }

    await cliente.query("COMMIT");

    return perfil;

  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;

  } finally {
    cliente.release();
  }
}
