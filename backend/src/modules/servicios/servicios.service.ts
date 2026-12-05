
import {
  listarServiciosActivos,
  insertarServicio,
  actualizarServicioPorId
} from "./servicios.repository";

import type {
  CambiosServicio
} from "./servicios.repository";

export class ErrorValidacionServicio extends Error {}

function validarDatos(
  entrada: unknown,
  nuevo: boolean
): CambiosServicio {
  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErrorValidacionServicio(
      "Debes enviar un objeto válido"
    );
  }

  const valores = entrada as Record<string, unknown>;
  const datos: CambiosServicio = {};

  const permitidos = [
    "nombre",
    "descripcion",
    "duracion_minutos",
    "tarifa",
    "activo"
  ];

  const campos = Object.keys(valores);

  if (campos.length === 0) {
    throw new ErrorValidacionServicio(
      "No se enviaron datos"
    );
  }

  for (const campo of campos) {
    if (
      !permitidos.includes(campo) ||
      (nuevo && campo === "activo")
    ) {
      throw new ErrorValidacionServicio(
        `No se permite modificar ${campo}`
      );
    }
  }

  if ("nombre" in valores) {
    const valor = valores.nombre;

    if (
      typeof valor !== "string" ||
      !valor.trim() ||
      valor.trim().length > 100
    ) {
      throw new ErrorValidacionServicio(
        "El nombre debe tener entre 1 y 100 caracteres"
      );
    }

    datos.nombre = valor.trim();
  }

  if ("descripcion" in valores) {
    const valor = valores.descripcion;

    if (
      valor !== null &&
      (
        typeof valor !== "string" ||
        valor.length > 2000
      )
    ) {
      throw new ErrorValidacionServicio(
        "Descripción inválida"
      );
    }

    datos.descripcion = valor;
  }

  if ("duracion_minutos" in valores) {
    const valor = valores.duracion_minutos;

    if (
      typeof valor !== "number" ||
      !Number.isInteger(valor) ||
      valor < 1 ||
      valor > 1440
    ) {
      throw new ErrorValidacionServicio(
        "La duración debe ser de 1 a 1440 minutos"
      );
    }

    datos.duracion_minutos = valor;
  }

  if ("tarifa" in valores) {
    const valor = valores.tarifa;

    if (
      typeof valor !== "string" &&
      typeof valor !== "number"
    ) {
      throw new ErrorValidacionServicio(
        "Tarifa inválida"
      );
    }

    const tarifa = String(valor);

    if (
      !/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(tarifa)
    ) {
      throw new ErrorValidacionServicio(
        "La tarifa debe ser positiva o cero y tener máximo dos decimales"
      );
    }

    datos.tarifa = tarifa;
  }

  if ("activo" in valores) {
    if (typeof valores.activo !== "boolean") {
      throw new ErrorValidacionServicio(
        "El estado debe ser verdadero o falso"
      );
    }

    datos.activo = valores.activo;
  }

  if (
    nuevo &&
    (
      datos.nombre === undefined ||
      datos.duracion_minutos === undefined ||
      datos.tarifa === undefined
    )
  ) {
    throw new ErrorValidacionServicio(
      "Nombre, duración y tarifa son obligatorios"
    );
  }

  return datos;
}

export async function consultarServicios() {
  return listarServiciosActivos();
}

export async function registrarServicio(
  entrada: unknown
) {
  const datos = validarDatos(entrada, true);

  return insertarServicio({
    nombre: datos.nombre!,
    descripcion: datos.descripcion ?? null,
    duracion_minutos: datos.duracion_minutos!,
    tarifa: datos.tarifa!
  });
}

export async function modificarServicio(
  idServicio: string,
  entrada: unknown
) {
  const datos = validarDatos(entrada, false);

  return actualizarServicioPorId(idServicio, datos);
}
