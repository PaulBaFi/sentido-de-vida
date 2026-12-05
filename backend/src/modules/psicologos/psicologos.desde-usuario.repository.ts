
import { pool } from "../../config/database";

export class ErrorVinculacionPsicologo extends Error {
  constructor(
    public readonly estadoHTTP: number,
    message: string
  ) {
    super(message);
    this.name = "ErrorVinculacionPsicologo";
  }
}

export interface DatosProfesionales {
  numero_colegiatura: string;
  especialidad: string | null;
  numero_rne: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
}

export interface PsicologoVinculado {
  id_psicologo: string;
  id_persona: string;
  numero_colegiatura: string;
  especialidad: string | null;
  activo: boolean;
}

interface UsuarioExistente {
  id_persona: string;
  activo: boolean;
  dni: string | null;
  paciente_activo: boolean;
  tiene_rol_paciente: boolean;
}

export async function vincularPsicologoBD(
  idUsuario: string,
  datos: DatosProfesionales
): Promise<PsicologoVinculado> {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    // =====================================
    // 1. LOCALIZAR Y BLOQUEAR LA CUENTA
    // =====================================

    const resultadoUsuario =
      await cliente.query<UsuarioExistente>(
        `
        SELECT
          u.id_persona,
          u.activo,
          p.dni,

          EXISTS (
            SELECT 1
            FROM public.pacientes pa
            WHERE pa.id_persona = u.id_persona
              AND pa.activo = TRUE
          ) AS paciente_activo,

          EXISTS (
            SELECT 1
            FROM public.usuario_roles ur
            INNER JOIN public.roles r
              ON r.id_rol = ur.id_rol
            WHERE ur.id_usuario = u.id_usuario
              AND r.nombre = 'paciente'
              AND r.activo = TRUE
          ) AS tiene_rol_paciente

        FROM public.usuarios u

        INNER JOIN public.personas p
          ON p.id_persona = u.id_persona

        WHERE u.id_usuario = $1::uuid

        FOR UPDATE OF u
        `,
        [idUsuario]
      );

    const usuario = resultadoUsuario.rows[0];

    if (!usuario) {
      throw new ErrorVinculacionPsicologo(
        404,
        "Usuario no encontrado"
      );
    }

    if (!usuario.activo) {
      throw new ErrorVinculacionPsicologo(
        409,
        "La cuenta del usuario está inactiva"
      );
    }

    if (
      !usuario.dni ||
      !/^[0-9]{8}$/.test(usuario.dni)
    ) {
      throw new ErrorVinculacionPsicologo(
        409,
        "El usuario debe tener un DNI registrado"
      );
    }

    if (
      !usuario.paciente_activo ||
      !usuario.tiene_rol_paciente
    ) {
      throw new ErrorVinculacionPsicologo(
        409,
        "El usuario debe estar registrado como paciente activo"
      );
    }

    // =====================================
    // 2. EVITAR DUPLICAR PERFIL
    // =====================================

    const existente = await cliente.query(
      `
      SELECT id_psicologo
      FROM public.psicologos
      WHERE id_persona = $1::uuid
      LIMIT 1
      `,
      [usuario.id_persona]
    );

    if (existente.rowCount) {
      throw new ErrorVinculacionPsicologo(
        409,
        "Esta persona ya tiene un perfil profesional. Utiliza la opción Editar perfil."
      );
    }

    // =====================================
    // 3. CREAR PERFIL INACTIVO
    // =====================================

    const resultado =
      await cliente.query<PsicologoVinculado>(
        `
        INSERT INTO public.psicologos (
          id_persona,
          numero_colegiatura,
          especialidad,
          numero_rne,
          formacion_academica,
          descripcion_profesional,
          activo
        )
        VALUES (
          $1::uuid,
          $2,
          $3,
          $4,
          $5,
          $6,
          FALSE
        )
        RETURNING
          id_psicologo,
          id_persona,
          numero_colegiatura,
          especialidad,
          activo
        `,
        [
          usuario.id_persona,
          datos.numero_colegiatura,
          datos.especialidad,
          datos.numero_rne,
          datos.formacion_academica,
          datos.descripcion_profesional
        ]
      );

    const psicologo = resultado.rows[0];

    if (!psicologo) {
      throw new ErrorVinculacionPsicologo(
        500,
        "No se pudo crear el perfil profesional"
      );
    }

    await cliente.query("COMMIT");

    return psicologo;

  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;

  } finally {
    cliente.release();
  }
}
