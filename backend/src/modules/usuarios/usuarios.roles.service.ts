
import {
  modificarRolUsuarioBD,
  ErrorGestionRoles,
  type RolDelegable,
  type AccionRol
} from "./usuarios.roles.repository";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const rolesPermitidos = [
  "administrador",
  "recepcionista",
  "psicologo"
];

const accionesPermitidas = [
  "asignar",
  "revocar"
];

export async function gestionarRolUsuario(
  authId: string,
  idUsuario: unknown,
  cuerpo: unknown
) {
  if (
    typeof idUsuario !== "string" ||
    !UUID.test(idUsuario)
  ) {
    throw new ErrorGestionRoles(
      400,
      "Identificador de usuario inválido"
    );
  }

  if (
    !cuerpo ||
    typeof cuerpo !== "object" ||
    Array.isArray(cuerpo)
  ) {
    throw new ErrorGestionRoles(
      400,
      "Datos de solicitud inválidos"
    );
  }

  const datos = cuerpo as Record<string, unknown>;

  const campos = Object.keys(datos);

  if (
    campos.length !== 2 ||
    !campos.includes("rol") ||
    !campos.includes("accion")
  ) {
    throw new ErrorGestionRoles(
      400,
      "Solo se permiten los campos rol y accion"
    );
  }

  if (
    typeof datos.rol !== "string" ||
    !rolesPermitidos.includes(datos.rol)
  ) {
    throw new ErrorGestionRoles(
      400,
      "Rol no permitido"
    );
  }

  if (
    typeof datos.accion !== "string" ||
    !accionesPermitidas.includes(datos.accion)
  ) {
    throw new ErrorGestionRoles(
      400,
      "Acción no permitida"
    );
  }

  return modificarRolUsuarioBD(
    authId,
    idUsuario,
    datos.rol as RolDelegable,
    datos.accion as AccionRol
  );
}
