
import {
  listarPsicologosAdminBD
} from "./psicologos.admin.repository";

export async function obtenerPsicologosAdmin() {
  return listarPsicologosAdminBD();
}
