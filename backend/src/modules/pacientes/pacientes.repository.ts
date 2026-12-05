
import { pool } from "../../config/database";

export async function obtenerPacientePorAuthId(
  authId: string
) {
  const resultado = await pool.query(
    `
    SELECT
      pa.id_paciente,
      pa.activo,
      p.id_persona,
      p.nombres,
      p.apellido_paterno,
      p.apellido_materno,
      p.correo,
      p.telefono
    FROM public.pacientes pa
    INNER JOIN public.personas p
      ON p.id_persona = pa.id_persona
    INNER JOIN public.usuarios u
      ON u.id_persona = p.id_persona
    WHERE u.auth_id = $1
      AND u.activo = TRUE
    `,
    [authId]
  );

  return resultado.rows[0] ?? null;
}

export async function registrarPaciente(
  authId: string
) {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    // Bloquear el registro durante la operación
    const usuario = await cliente.query(
      `
      SELECT id_persona
      FROM public.usuarios
      WHERE auth_id = $1
        AND activo = TRUE
      FOR UPDATE
      `,
      [authId]
    );

    if (usuario.rows.length === 0) {
      await cliente.query("ROLLBACK");
      return null;
    }

    const idPersona = usuario.rows[0].id_persona;

    // Evitar registrar dos veces al paciente
    await cliente.query(
      `
      INSERT INTO public.pacientes (
        id_paciente,
        id_persona,
        activo,
        fecha_registro
      )
      SELECT
        gen_random_uuid(),
        $1,
        TRUE,
        NOW()
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.pacientes
        WHERE id_persona = $1
      )
      `,
      [idPersona]
    );

    await cliente.query("COMMIT");

    return await obtenerPacientePorAuthId(authId);

  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;
  } finally {
    cliente.release();
  }
}

export async function actualizarContactoPaciente(
  authId: string,
  telefono: string | null
) {
  const resultado = await pool.query(
    `
    UPDATE public.personas AS p
    SET
      telefono = $2,
      fecha_modificacion = NOW()
    FROM public.usuarios AS u
    INNER JOIN public.pacientes AS pa
      ON pa.id_persona = u.id_persona
    WHERE p.id_persona = u.id_persona
      AND u.auth_id = $1
      AND u.activo = TRUE
      AND pa.activo = TRUE
    RETURNING p.id_persona
    `,
    [authId, telefono]
  );


if (resultado.rows.length === 0) {
return null;
}

return obtenerPacientePorAuthId(authId);
}


