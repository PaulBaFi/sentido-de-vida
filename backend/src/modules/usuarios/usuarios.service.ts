
import {
  listarUsuariosAdministrativosBD
} from "./usuarios.repository";

export class ErrorUsuarios extends Error {}

export async function consultarUsuariosAdministrativos(
  buscar: unknown
) {
  if (
    buscar !== undefined &&
    typeof buscar !== "string"
  ) {
    throw new ErrorUsuarios(
      "El parámetro de búsqueda es inválido"
    );
  }

  const texto = (
    typeof buscar === "string"
      ? buscar
      : ""
  ).trim();

  if (texto.length > 100) {
    throw new ErrorUsuarios(
      "La búsqueda no puede superar 100 caracteres"
    );
  }

  return listarUsuariosAdministrativosBD(texto);
}
