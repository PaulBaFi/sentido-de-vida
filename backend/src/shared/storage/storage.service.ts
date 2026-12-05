
import { supabaseStorage } from "../../config/storage";

export async function subirDocumento(
  bucket: string,
  ruta: string,
  archivo: Buffer
): Promise<string> {
  const { data, error } = await supabaseStorage
    .storage
    .from(bucket)
    .upload(ruta, archivo, {
      contentType: "application/pdf",
      upsert: false
    });

  if (error) {
    throw new Error(
      `Error al subir documento: ${error.message}`
    );
  }

  return data.path;
}

export async function eliminarDocumento(
  bucket: string,
  ruta: string
): Promise<void> {
  const { error } = await supabaseStorage
    .storage
    .from(bucket)
    .remove([ruta]);

  if (error) {
    throw new Error(
      `Error al eliminar documento: ${error.message}`
    );
  }
}


export async function descargarDocumento(
  bucket: string,
  ruta: string
): Promise<Buffer> {
  const { data, error } = await supabaseStorage
    .storage
    .from(bucket)
    .download(ruta);

  if (error || !data) {
    throw new Error(
      `No se pudo descargar el documento: ${error?.message}`
    );
  }

  const contenido = await data.arrayBuffer();

  return Buffer.from(contenido);
}


export async function subirFotoPublica(
  ruta: string,
  archivo: Buffer,
  tipo: "image/jpeg" | "image/png" | "image/webp"
): Promise<string> {
  const bucket = "psicologos-fotos";

  const { data, error } = await supabaseStorage
    .storage
    .from(bucket)
    .upload(ruta, archivo, {
      contentType: tipo,
      upsert: false
    });

  if (error) {
    throw new Error(
      `Error al subir fotografía: ${error.message}`
    );
  }

  const { data: urlData } = supabaseStorage
    .storage
    .from(bucket)
    .getPublicUrl(data.path);

  return urlData.publicUrl;
}

