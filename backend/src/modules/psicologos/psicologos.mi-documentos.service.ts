
import { randomUUID } from "node:crypto";

import {
  subirDocumento,
  descargarDocumento,
  eliminarDocumento,
  subirFotoPublica
} from "../../shared/storage/storage.service";

import {
  consultarPerfilDocumentalBD,
  actualizarArchivoPropioBD,
  registrarCertificacionPropiaBD,
  listarMisCertificacionesBD,
  buscarMiCertificacionBD
} from "./psicologos.mi-documentos.repository";

const BUCKET_DOCUMENTOS = "psicologos-documentos";
const BUCKET_FOTOS = "psicologos-fotos";

const MAX_PDF = 5 * 1024 * 1024;
const MAX_FOTO = 2 * 1024 * 1024;

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ArchivoRecibido {
  buffer: Buffer;
  size: number;
  mimetype: string;
}

export class ErrorMisDocumentos extends Error {
  constructor(
    public readonly estadoHTTP: number,
    message: string
  ) {
    super(message);
    this.name = "ErrorMisDocumentos";
  }
}

async function obtenerPerfilPropio(
  authId: string,
  requiereEdicion = false
) {
  const perfil =
    await consultarPerfilDocumentalBD(authId);

  if (!perfil) {
    throw new ErrorMisDocumentos(
      404,
      "Primero debes completar tu perfil profesional"
    );
  }

  if (requiereEdicion && perfil.activo) {
    throw new ErrorMisDocumentos(
      409,
      "Tu perfil está habilitado. Los cambios documentales requieren revisión administrativa."
    );
  }

  return perfil;
}

function validarPDF(
  archivo: ArchivoRecibido | undefined
): Buffer {
  if (
    !archivo ||
    !Buffer.isBuffer(archivo.buffer) ||
    archivo.size === 0 ||
    archivo.size > MAX_PDF ||
    archivo.mimetype !== "application/pdf" ||
    archivo.buffer.subarray(0, 5).toString() !== "%PDF-"
  ) {
    throw new ErrorMisDocumentos(
      400,
      "Debes adjuntar un PDF válido de máximo 5 MB"
    );
  }

  return archivo.buffer;
}

function validarFoto(
  archivo: ArchivoRecibido | undefined
): {
  buffer: Buffer;
  tipo: "image/jpeg" | "image/png" | "image/webp";
  extension: string;
} {
  if (
    !archivo ||
    !Buffer.isBuffer(archivo.buffer) ||
    archivo.size === 0 ||
    archivo.size > MAX_FOTO
  ) {
    throw new ErrorMisDocumentos(
      400,
      "La fotografía debe tener máximo 2 MB"
    );
  }

  const buffer = archivo.buffer;

  const jpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  const png =
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([
        137, 80, 78, 71, 13, 10, 26, 10
      ])
    );

  const webp =
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";

  if (jpeg && archivo.mimetype === "image/jpeg") {
    return {
      buffer,
      tipo: "image/jpeg",
      extension: "jpg"
    };
  }

  if (png && archivo.mimetype === "image/png") {
    return {
      buffer,
      tipo: "image/png",
      extension: "png"
    };
  }

  if (webp && archivo.mimetype === "image/webp") {
    return {
      buffer,
      tipo: "image/webp",
      extension: "webp"
    };
  }

  throw new ErrorMisDocumentos(
    400,
    "La fotografía debe ser JPG, PNG o WebP"
  );
}

async function limpiarArchivo(
  bucket: string,
  ruta: string
): Promise<void> {
  try {
    await eliminarDocumento(bucket, ruta);
  } catch (error) {
    console.error(
      "No se pudo limpiar un archivo de Storage:",
      error
    );
  }
}

function comprobarRutaPropia(
  ruta: string,
  idPsicologo: string
): void {
  if (
    !ruta.startsWith(`${idPsicologo}/`) ||
    ruta.split("/").includes("..")
  ) {
    throw new ErrorMisDocumentos(
      409,
      "La ruta del documento no es válida"
    );
  }
}

function obtenerRutaFotoAnterior(
  url: string | null,
  idPsicologo: string
): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url);

    const prefijo =
      "/storage/v1/object/public/psicologos-fotos/";

    const posicion = parsed.pathname.indexOf(prefijo);

    if (posicion === -1) return null;

    const ruta = decodeURIComponent(
      parsed.pathname.slice(
        posicion + prefijo.length
      )
    );

    return ruta.startsWith(`${idPsicologo}/perfil/`)
      ? ruta
      : null;

  } catch {
    return null;
  }
}

// =====================================
// CURRICULUM
// =====================================

export async function guardarMiCurriculum(
  authId: string,
  archivo: ArchivoRecibido | undefined
) {
  const contenido = validarPDF(archivo);

  const perfil = await obtenerPerfilPropio(
    authId,
    true
  );

  const nuevaRuta =
    `${perfil.id_psicologo}/curriculum/` +
    `${randomUUID()}.pdf`;

  await subirDocumento(
    BUCKET_DOCUMENTOS,
    nuevaRuta,
    contenido
  );

  let actualizado = false;

  try {
    actualizado = await actualizarArchivoPropioBD(
      authId,
      perfil.id_psicologo,
      "curriculum",
      perfil.curriculum_path,
      nuevaRuta
    );

    if (!actualizado) {
      throw new ErrorMisDocumentos(
        409,
        "El perfil cambió durante la carga. Actualiza e inténtalo nuevamente."
      );
    }
  } catch (error) {
    await limpiarArchivo(
      BUCKET_DOCUMENTOS,
      nuevaRuta
    );
    throw error;
  }

  const anterior = perfil.curriculum_path;

  if (
    anterior &&
    anterior !== nuevaRuta &&
    anterior.startsWith(
      `${perfil.id_psicologo}/curriculum/`
    )
  ) {
    await limpiarArchivo(
      BUCKET_DOCUMENTOS,
      anterior
    );
  }

  return {
    curriculum_registrado: true
  };
}

export async function descargarMiCurriculum(
  authId: string
): Promise<Buffer> {
  const perfil = await obtenerPerfilPropio(authId);

  if (!perfil.curriculum_path) {
    throw new ErrorMisDocumentos(
      404,
      "Todavía no tienes un CV registrado"
    );
  }

  comprobarRutaPropia(
    perfil.curriculum_path,
    perfil.id_psicologo
  );

  return descargarDocumento(
    BUCKET_DOCUMENTOS,
    perfil.curriculum_path
  );
}

// =====================================
// FOTOGRAFÍA
// =====================================

export async function guardarMiFotografia(
  authId: string,
  archivo: ArchivoRecibido | undefined
) {
  const foto = validarFoto(archivo);

  const perfil = await obtenerPerfilPropio(
    authId,
    true
  );

  const ruta =
    `${perfil.id_psicologo}/perfil/` +
    `${randomUUID()}.${foto.extension}`;

  const url = await subirFotoPublica(
    ruta,
    foto.buffer,
    foto.tipo
  );

  try {
    const actualizado =
      await actualizarArchivoPropioBD(
        authId,
        perfil.id_psicologo,
        "foto",
        perfil.foto_perfil_url,
        url
      );

    if (!actualizado) {
      throw new ErrorMisDocumentos(
        409,
        "El perfil cambió durante la carga. Actualiza e inténtalo nuevamente."
      );
    }

  } catch (error) {
    await limpiarArchivo(BUCKET_FOTOS, ruta);
    throw error;
  }

  const rutaAnterior = obtenerRutaFotoAnterior(
    perfil.foto_perfil_url,
    perfil.id_psicologo
  );

  if (rutaAnterior && rutaAnterior !== ruta) {
    await limpiarArchivo(
      BUCKET_FOTOS,
      rutaAnterior
    );
  }

  return {
    foto_perfil_url: url
  };
}

// =====================================
// CERTIFICACIONES
// =====================================

function validarTexto(
  valor: unknown,
  nombre: string,
  maximo: number,
  obligatorio: boolean
): string | null {
  if (valor === undefined || valor === null) {
    if (!obligatorio) return null;
    throw new ErrorMisDocumentos(
      400,
      `${nombre} es obligatorio`
    );
  }

  if (typeof valor !== "string") {
    throw new ErrorMisDocumentos(
      400,
      `${nombre} debe ser texto`
    );
  }

  const limpio = valor.trim();

  if (!limpio && !obligatorio) return null;

  if (
    limpio.length > maximo ||
    (obligatorio && limpio.length < 3)
  ) {
    throw new ErrorMisDocumentos(
      400,
      `${nombre} contiene un valor inválido`
    );
  }

  return limpio;
}

function validarFecha(
  valor: unknown
): string | null {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) return null;

  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    throw new ErrorMisDocumentos(
      400,
      "Fecha de emisión inválida"
    );
  }

  const [anio, mes, dia] =
    valor.split("-").map(Number);

  const fecha = new Date(
    Date.UTC(anio, mes - 1, dia)
  );

  if (
    anio < 1900 ||
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() + 1 !== mes ||
    fecha.getUTCDate() !== dia ||
    fecha.getTime() > Date.now()
  ) {
    throw new ErrorMisDocumentos(
      400,
      "Fecha de emisión inválida"
    );
  }

  return valor;
}

export async function registrarMiCertificacion(
  authId: string,
  cuerpo: unknown,
  archivo: ArchivoRecibido | undefined
) {
  if (
    !cuerpo ||
    typeof cuerpo !== "object" ||
    Array.isArray(cuerpo)
  ) {
    throw new ErrorMisDocumentos(
      400,
      "Datos de certificación inválidos"
    );
  }

  const datos = cuerpo as Record<string, unknown>;

  const permitidos = new Set([
    "nombre_certificacion",
    "institucion_emisora",
    "fecha_emision"
  ]);

  if (
    Object.keys(datos).some(
      (campo) => !permitidos.has(campo)
    )
  ) {
    throw new ErrorMisDocumentos(
      400,
      "Se enviaron campos no permitidos"
    );
  }

  const nombre = validarTexto(
    datos.nombre_certificacion,
    "Nombre de certificación",
    100,
    true
  );

  const institucion = validarTexto(
    datos.institucion_emisora,
    "Institución emisora",
    100,
    false
  );

  const fecha = validarFecha(datos.fecha_emision);
  const contenido = validarPDF(archivo);

  const perfil = await obtenerPerfilPropio(
    authId,
    true
  );

  const ruta =
    `${perfil.id_psicologo}/certificaciones/` +
    `${randomUUID()}.pdf`;

  await subirDocumento(
    BUCKET_DOCUMENTOS,
    ruta,
    contenido
  );

  try {
    const certificacion =
      await registrarCertificacionPropiaBD(
        authId,
        perfil.id_psicologo,
        nombre!,
        institucion,
        fecha,
        ruta
      );

    if (!certificacion) {
      throw new ErrorMisDocumentos(
        409,
        "No se pudo registrar el certificado. Actualiza tu perfil."
      );
    }

    return certificacion;

  } catch (error) {
    await limpiarArchivo(
      BUCKET_DOCUMENTOS,
      ruta
    );
    throw error;
  }
}

export async function consultarMisCertificaciones(
  authId: string
) {
  await obtenerPerfilPropio(authId);

  return listarMisCertificacionesBD(authId);
}

export async function descargarMiCertificacion(
  authId: string,
  idCertificacion: string
): Promise<Buffer> {
  if (!UUID.test(idCertificacion)) {
    throw new ErrorMisDocumentos(
      400,
      "Identificador de certificado inválido"
    );
  }

  const perfil = await obtenerPerfilPropio(authId);

  const certificado = await buscarMiCertificacionBD(
    authId,
    idCertificacion
  );

  if (!certificado?.archivo_path) {
    throw new ErrorMisDocumentos(
      404,
      "Documento de certificación no encontrado"
    );
  }

  comprobarRutaPropia(
    certificado.archivo_path,
    perfil.id_psicologo
  );

  return descargarDocumento(
    BUCKET_DOCUMENTOS,
    certificado.archivo_path
  );
}
