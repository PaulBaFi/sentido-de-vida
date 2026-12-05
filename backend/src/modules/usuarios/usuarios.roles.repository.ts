
import { pool } from "../../config/database";

// =====================================
// TIPOS
// =====================================

export type RolDelegable =
  | "recepcionista"
  | "psicologo"
  | "administrador";

export type AccionRol =
  | "asignar"
  | "revocar";

export class ErrorGestionRoles extends Error {
  constructor(
    public readonly codigoHTTP: number,
    message: string
  ) {
    super(message);
    this.name = "ErrorGestionRoles";
  }
}

interface UsuarioDestino {
  id_usuario: string;
  id_persona: string;
  activo: boolean;
  dni: string | null;
  paciente_activo: boolean;
  tiene_rol_paciente: boolean;
}

interface ResultadoRoles {
  id_usuario: string;
  roles: string[];
}

// =====================================
// ASIGNAR O REVOCAR ROL
// =====================================

export async function modificarRolUsuarioBD(
  authIdAdministrador: string,
  idUsuarioDestino: string,
  rol: RolDelegable,
  accion: AccionRol
): Promise<ResultadoRoles> {

  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    // Serializa los cambios ejecutados
    // desde este módulo.
    await cliente.query(
      "SELECT pg_advisory_xact_lock(2026, 20)"
    );

    // =====================================
    // 1. VERIFICAR AL ADMINISTRADOR
    // =====================================

    const resultadoAdmin = await cliente.query<{
      id_usuario: string;
    }>(
      `
      SELECT u.id_usuario

      FROM public.usuarios u

      INNER JOIN public.usuario_roles ur
        ON ur.id_usuario = u.id_usuario

      INNER JOIN public.roles r
        ON r.id_rol = ur.id_rol

      WHERE u.auth_id = $1::uuid
        AND u.activo = TRUE
        AND r.nombre = 'administrador'
        AND r.activo = TRUE

      LIMIT 1
      `,
      [authIdAdministrador]
    );

    const idAdministrador =
      resultadoAdmin.rows[0]?.id_usuario;

    if (!idAdministrador) {
      throw new ErrorGestionRoles(
        403,
        "No tienes permisos para administrar roles"
      );
    }

    // El administrador no modifica sus
    // propios permisos.
    if (idAdministrador === idUsuarioDestino) {
      throw new ErrorGestionRoles(
        403,
        "No puedes modificar tus propios roles"
      );
    }

    // =====================================
    // 2. BUSCAR USUARIO DESTINO
    // =====================================

    const resultadoUsuario =
      await cliente.query<UsuarioDestino>(
        `
        SELECT
          u.id_usuario,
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
        [idUsuarioDestino]
      );

    const usuario = resultadoUsuario.rows[0];

    if (!usuario) {
      throw new ErrorGestionRoles(
        404,
        "Usuario no encontrado"
      );
    }

    if (!usuario.activo) {
      throw new ErrorGestionRoles(
        409,
        "La cuenta del usuario está inactiva"
      );
    }

    // =====================================
    // 3. VALIDAR DNI
    // =====================================

    if (
      !usuario.dni ||
      !/^[0-9]{8}$/.test(usuario.dni)
    ) {
      throw new ErrorGestionRoles(
        409,
        "El usuario debe tener un DNI válido registrado"
      );
    }

    // =====================================
    // 4. VALIDAR ROL BASE PACIENTE
    // =====================================

    if (
      !usuario.paciente_activo ||
      !usuario.tiene_rol_paciente
    ) {
      throw new ErrorGestionRoles(
        409,
        "El usuario debe contar con una ficha y un rol de paciente activos"
      );
    }

    // =====================================
    // 5. VALIDAR EL ROL SOLICITADO
    // =====================================

    const resultadoRol = await cliente.query<{
      id_rol: string;
    }>(
      `
      SELECT id_rol

      FROM public.roles

      WHERE nombre = $1
        AND activo = TRUE

      LIMIT 1
      `,
      [rol]
    );

    const idRol = resultadoRol.rows[0]?.id_rol;

    if (!idRol) {
      throw new ErrorGestionRoles(
        409,
        "El rol solicitado no está disponible"
      );
    }

    // =====================================
    // 6. ASIGNAR ROL
    // =====================================

    if (accion === "asignar") {

      // IMPORTANTE:
      // El rol psicólogo ya NO exige
      // un perfil profesional previamente
      // creado o activado.
      //
      // El profesional completará sus
      // datos después de recibir el rol.

      const insercion = await cliente.query(
        `
        INSERT INTO public.usuario_roles (
          id_usuario,
          id_rol
        )

        VALUES (
          $1::uuid,
          $2::uuid
        )

        ON CONFLICT (id_usuario, id_rol)
        DO NOTHING

        RETURNING id_usuario_rol
        `,
        [idUsuarioDestino, idRol]
      );

      if (insercion.rowCount === 0) {
        throw new ErrorGestionRoles(
          409,
          "El usuario ya tiene asignado ese rol"
        );
      }
    }

    // =====================================
    // 7. REVOCAR ROL
    // =====================================

    if (accion === "revocar") {

      // No retirar el rol psicólogo si
      // el perfil está activo.
      //
      // Primero administración debe
      // gestionar las citas comprometidas
      // y desactivar al profesional.

      if (rol === "psicologo") {

        const perfil = await cliente.query<{
          activo: boolean;
        }>(
          `
          SELECT activo

          FROM public.psicologos

          WHERE id_persona = $1::uuid

          FOR UPDATE
          `,
          [usuario.id_persona]
        );

        if (perfil.rows[0]?.activo) {
          throw new ErrorGestionRoles(
            409,
            "Primero debes desactivar el perfil profesional y revisar sus citas antes de retirar el rol psicólogo"
          );
        }
      }

      // Protección del último
      // administrador activo.

      if (rol === "administrador") {

        const administradores =
          await cliente.query<{
            total: number;
          }>(
            `
            SELECT COUNT(
              DISTINCT u.id_usuario
            )::integer AS total

            FROM public.usuarios u

            INNER JOIN public.usuario_roles ur
              ON ur.id_usuario = u.id_usuario

            INNER JOIN public.roles r
              ON r.id_rol = ur.id_rol

            WHERE u.activo = TRUE
              AND r.nombre = 'administrador'
              AND r.activo = TRUE
            `
          );

        if (
          (administradores.rows[0]?.total ?? 0) <= 1
        ) {
          throw new ErrorGestionRoles(
            409,
            "No se puede retirar el último administrador activo"
          );
        }
      }

      const eliminacion = await cliente.query(
        `
        DELETE FROM public.usuario_roles

        WHERE id_usuario = $1::uuid
          AND id_rol = $2::uuid

        RETURNING id_usuario_rol
        `,
        [idUsuarioDestino, idRol]
      );

      if (eliminacion.rowCount === 0) {
        throw new ErrorGestionRoles(
          409,
          "El usuario no tiene asignado ese rol"
        );
      }
    }

    // =====================================
    // 8. CONSULTAR ROLES ACTUALIZADOS
    // =====================================

    const resultadoFinal =
      await cliente.query<{
        roles: string[];
      }>(
        `
        SELECT ARRAY(

          SELECT r.nombre::text

          FROM public.usuario_roles ur

          INNER JOIN public.roles r
            ON r.id_rol = ur.id_rol

          WHERE ur.id_usuario = $1::uuid
            AND r.activo = TRUE

          ORDER BY r.nombre

        ) AS roles
        `,
        [idUsuarioDestino]
      );

    // =====================================
    // 9. CONFIRMAR TRANSACCIÓN
    // =====================================

    await cliente.query("COMMIT");

    return {
      id_usuario: idUsuarioDestino,
      roles: resultadoFinal.rows[0]?.roles ?? []
    };

  } catch (error) {

    await cliente.query("ROLLBACK");
    throw error;

  } finally {

    cliente.release();

  }
}
