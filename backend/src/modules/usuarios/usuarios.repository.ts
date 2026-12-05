
import { pool } from "../../config/database";

export interface UsuarioAdministrativo {
  id_usuario: string;
  id_persona: string;

  dni: string | null;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;

  correo: string | null;
  telefono: string | null;
  sexo: string | null;
  fecha_nacimiento: string | null;
  direccion: string | null;

  usuario_activo: boolean;
  paciente_activo: boolean;

  tiene_perfil_psicologo: boolean;
  psicologo_activo: boolean;

  roles: string[];

  fecha_registro: string;
}

export async function listarUsuariosAdministrativosBD(
  buscar: string
): Promise<UsuarioAdministrativo[]> {
  const resultado = await pool.query<UsuarioAdministrativo>(
    `
    SELECT
      u.id_usuario,
      u.id_persona,

      p.dni,
      p.nombres,
      p.apellido_paterno,
      p.apellido_materno,

      p.correo,
      p.telefono,
      p.sexo,
      p.fecha_nacimiento::text AS fecha_nacimiento,
      p.direccion,

      u.activo AS usuario_activo,

      EXISTS (
        SELECT 1
        FROM public.pacientes pa
        WHERE pa.id_persona = u.id_persona
          AND pa.activo = TRUE
      ) AS paciente_activo,

      EXISTS (
        SELECT 1
        FROM public.psicologos ps
        WHERE ps.id_persona = u.id_persona
      ) AS tiene_perfil_psicologo,

      EXISTS (
        SELECT 1
        FROM public.psicologos ps
        WHERE ps.id_persona = u.id_persona
          AND ps.activo = TRUE
      ) AS psicologo_activo,

      ARRAY(
        SELECT r.nombre::text
        FROM public.usuario_roles ur
        INNER JOIN public.roles r
          ON r.id_rol = ur.id_rol
        WHERE ur.id_usuario = u.id_usuario
          AND r.activo = TRUE
        ORDER BY r.nombre
      ) AS roles,

      u.fecha_registro

    FROM public.usuarios u

    INNER JOIN public.personas p
      ON p.id_persona = u.id_persona

    WHERE (
      $1::text = ''

      OR p.nombres ILIKE '%' || $1 || '%'

      OR p.apellido_paterno
        ILIKE '%' || $1 || '%'

      OR COALESCE(
        p.apellido_materno, ''
      ) ILIKE '%' || $1 || '%'

      OR COALESCE(
        p.dni, ''
      ) LIKE '%' || $1 || '%'

      OR COALESCE(
        p.correo, ''
      ) ILIKE '%' || $1 || '%'
    )

    ORDER BY
      u.fecha_registro DESC,
      u.id_usuario DESC

    LIMIT 50
    `,
    [buscar]
  );

  return resultado.rows;
}
