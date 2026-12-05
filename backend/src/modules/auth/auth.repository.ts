
import { pool } from "../../config/database";

export async function obtenerUsuarioConRoles(
  authId: string
) {
  const consulta = `
    SELECT
      u.id_usuario,
      u.activo,
      p.nombres,
      p.apellido_paterno,
      p.apellido_materno,
      p.correo,
      r.nombre AS rol
    FROM public.usuarios u
    INNER JOIN public.personas p
      ON p.id_persona = u.id_persona
    LEFT JOIN public.usuario_roles ur
      ON ur.id_usuario = u.id_usuario
    LEFT JOIN public.roles r
      ON r.id_rol = ur.id_rol
      AND r.activo = TRUE
    WHERE u.auth_id = $1
  `;

  const resultado = await pool.query(
    consulta,
    [authId]
  );

  if (resultado.rows.length === 0) {
    return null;
  }

  const usuario = resultado.rows[0];

  return {
    id_usuario: usuario.id_usuario,
    nombres: usuario.nombres,
    apellido_paterno: usuario.apellido_paterno,
    apellido_materno: usuario.apellido_materno,
    correo: usuario.correo,
    activo: usuario.activo,
    roles: [
      ...new Set(
        resultado.rows
          .map((fila) => fila.rol as string | null)
          .filter((rol): rol is string => rol !== null)
      )
    ]
  };
}
