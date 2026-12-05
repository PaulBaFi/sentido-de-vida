
import { pool } from "../../config/database";

export interface PerfilPersonal {
  id_persona: string;
  dni: string | null;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string | null;
  sexo: string | null;
  telefono: string | null;
  correo: string | null;
  direccion: string | null;
  fecha_registro: string;
  fecha_modificacion: string | null;
}

export interface DatosPerfil {
  dni: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  fecha_nacimiento: string | null;
  sexo: string | null;
  telefono: string | null;
  direccion: string | null;
}

export async function consultarMiPerfilBD(
  authId: string
): Promise<PerfilPersonal | null> {
  const resultado = await pool.query<PerfilPersonal>(
    `
    SELECT
      p.id_persona,
      p.dni,
      p.nombres,
      p.apellido_paterno,
      p.apellido_materno,
      p.fecha_nacimiento::text AS fecha_nacimiento,
      p.sexo,
      p.telefono,
      p.correo,
      p.direccion,
      p.fecha_registro,
      p.fecha_modificacion
    FROM public.usuarios u
    INNER JOIN public.personas p
      ON p.id_persona = u.id_persona
    WHERE u.auth_id = $1::uuid
      AND u.activo = TRUE
    LIMIT 1
    `,
    [authId]
  );

  return resultado.rows[0] ?? null;
}

export async function actualizarMiPerfilBD(
  authId: string,
  datos: DatosPerfil
): Promise<PerfilPersonal | null> {
  const resultado = await pool.query<PerfilPersonal>(
    `
    UPDATE public.personas AS p
    SET
      dni = $2,
      nombres = $3,
      apellido_paterno = $4,
      apellido_materno = $5,
      fecha_nacimiento = $6::date,
      sexo = $7,
      telefono = $8,
      direccion = $9
    WHERE p.id_persona = (
      SELECT u.id_persona
      FROM public.usuarios u
      WHERE u.auth_id = $1::uuid
        AND u.activo = TRUE
    )
    RETURNING
      p.id_persona,
      p.dni,
      p.nombres,
      p.apellido_paterno,
      p.apellido_materno,
      p.fecha_nacimiento::text AS fecha_nacimiento,
      p.sexo,
      p.telefono,
      p.correo,
      p.direccion,
      p.fecha_registro,
      p.fecha_modificacion
    `,
    [
      authId,
      datos.dni,
      datos.nombres,
      datos.apellido_paterno,
      datos.apellido_materno,
      datos.fecha_nacimiento,
      datos.sexo,
      datos.telefono,
      datos.direccion
    ]
  );

  return resultado.rows[0] ?? null;
}
