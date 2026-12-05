
import {
  listarServiciosAdminBD
} from "./servicios.admin.repository";

export async function obtenerServiciosAdmin() {
  return listarServiciosAdminBD();
}
