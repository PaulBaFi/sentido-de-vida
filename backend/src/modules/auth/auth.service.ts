
import { obtenerUsuarioConRoles } from "./auth.repository";

export async function obtenerPerfilUsuario(authId: string) {
  const usuario = await obtenerUsuarioConRoles(authId);

  if (!usuario) {
    return {
      estado: "no_registrado" as const
    };
  }

  if (!usuario.activo) {
    return {
      estado: "inactivo" as const
    };
  }

  return {
    estado: "correcto" as const,
    usuario
  };
}
