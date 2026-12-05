
import {
  consultarMiPerfilBD,
  actualizarMiPerfilBD,
  type DatosPerfil
} from "./perfil.repository";

export class ErrorPerfil extends Error {}

export function obtenerMiPerfil(authId: string) {
  return consultarMiPerfilBD(authId);
}

function textoObligatorio(
  valor: unknown,
  nombre: string,
  maximo: number
): string {
  if (typeof valor !== "string") {
    throw new ErrorPerfil(`${nombre} es obligatorio`);
  }

  const limpio = valor.trim();

  if (limpio.length < 2 || limpio.length > maximo) {
    throw new ErrorPerfil(
      `${nombre} debe tener entre 2 y ${maximo} caracteres`
    );
  }

  return limpio;
}

function textoOpcional(
  valor: unknown,
  nombre: string,
  maximo: number
): string | null {
  if (valor === null || valor === "") return null;

  if (typeof valor !== "string") {
    throw new ErrorPerfil(`${nombre} es inválido`);
  }

  const limpio = valor.trim();

  if (limpio.length > maximo) {
    throw new ErrorPerfil(
      `${nombre} supera los ${maximo} caracteres`
    );
  }

  return limpio || null;
}

function validarFecha(
  valor: unknown
): string | null {
  if (valor === null || valor === "") return null;

  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    throw new ErrorPerfil(
      "La fecha de nacimiento no es válida"
    );
  }

  const [anio, mes, dia] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  if (
    anio < 1900 ||
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() + 1 !== mes ||
    fecha.getUTCDate() !== dia
  ) {
    throw new ErrorPerfil(
      "La fecha de nacimiento no es válida"
    );
  }

  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const obtener = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? "";

  const hoy = [
    obtener("year"),
    obtener("month"),
    obtener("day")
  ].join("-");

  if (valor > hoy) {
    throw new ErrorPerfil(
      "La fecha de nacimiento no puede ser futura"
    );
  }

  return valor;
}

export async function modificarMiPerfil(
  authId: string,
  cuerpo: unknown
) {
  if (
    !cuerpo ||
    typeof cuerpo !== "object" ||
    Array.isArray(cuerpo)
  ) {
    throw new ErrorPerfil("Datos de perfil inválidos");
  }

  const datos = cuerpo as Record<string, unknown>;

  const permitidos = new Set([
    "dni",
    "nombres",
    "apellido_paterno",
    "apellido_materno",
    "fecha_nacimiento",
    "sexo",
    "telefono",
    "direccion"
  ]);

  if (
    Object.keys(datos).some(
      (campo) => !permitidos.has(campo)
    )
  ) {
    throw new ErrorPerfil(
      "Se enviaron campos no permitidos"
    );
  }

  if (
    typeof datos.dni !== "string" ||
    !/^\d{8}$/.test(datos.dni.trim())
  ) {
    throw new ErrorPerfil(
      "El DNI debe contener exactamente 8 dígitos"
    );
  }

  const telefono = textoOpcional(
    datos.telefono,
    "Teléfono",
    20
  );

  if (
    telefono &&
    !/^[0-9+ ()-]{6,20}$/.test(telefono)
  ) {
    throw new ErrorPerfil(
      "El número telefónico no es válido"
    );
  }

  const perfilValidado: DatosPerfil = {
    dni: datos.dni.trim(),
    nombres: textoObligatorio(
      datos.nombres, "Nombres", 100
    ),
    apellido_paterno: textoObligatorio(
      datos.apellido_paterno,
      "Apellido paterno",
      100
    ),
    apellido_materno: textoObligatorio(
      datos.apellido_materno,
      "Apellido materno",
      100
    ),
    fecha_nacimiento: validarFecha(
      datos.fecha_nacimiento
    ),
    sexo: textoOpcional(
      datos.sexo, "Sexo", 30
    ),
    telefono,
    direccion: textoOpcional(
      datos.direccion, "Dirección", 300
    )
  };

  return actualizarMiPerfilBD(
    authId,
    perfilValidado
  );
}
