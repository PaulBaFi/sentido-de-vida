
import "dotenv/config";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  subirDocumento,
  descargarDocumento,
  eliminarDocumento
} from "../src/shared/storage/storage.service";

// Genera un PDF pequeño sin información personal.
function crearPdfPrueba(): Buffer {
  const contenido =
    "BT\n/F1 14 Tf\n30 120 Td\n" +
    "(Comprobante de prueba) Tj\nET\n";

  const objetos = [
    `1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
`,
    `2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
`,
    `3 0 obj
<< /Type /Page /Parent 2 0 R
/MediaBox [0 0 300 200]
/Resources << /Font << /F1 4 0 R >> >>
/Contents 5 0 R >>
endobj
`,
    `4 0 obj
<< /Type /Font /Subtype /Type1
/BaseFont /Helvetica >>
endobj
`,
    `5 0 obj
<< /Length ${Buffer.byteLength(contenido)} >>
stream
${contenido}endstream
endobj
`
  ];

  let pdf = "%PDF-1.4\n";
  const posiciones: number[] = [];

  for (const objeto of objetos) {
    posiciones.push(Buffer.byteLength(pdf));
    pdf += objeto;
  }

  const inicioXref = Buffer.byteLength(pdf);

  pdf += `xref
0 ${objetos.length + 1}
0000000000 65535 f 
`;

  for (const posicion of posiciones) {
    pdf +=
      `${String(posicion).padStart(10, "0")} ` +
      "00000 n \n";
  }

  pdf += `trailer
<< /Size ${objetos.length + 1} /Root 1 0 R >>
startxref
${inicioXref}
%%EOF
`;

  return Buffer.from(pdf, "ascii");
}

async function probarStoragePagos() {
  const bucket = "comprobantes-pagos";

  const ruta =
    `pruebas-integracion/${randomUUID()}.pdf`;

  const documentoOriginal = crearPdfPrueba();

  let rutaGuardada: string | null = null;

  try {
    console.log("Iniciando prueba de Storage...");

    // 1. Subir comprobante.
    rutaGuardada = await subirDocumento(
      bucket,
      ruta,
      documentoOriginal
    );

    assert.ok(rutaGuardada);

    console.log("✅ PDF subido correctamente");

    // 2. Descargar comprobante.
    const documentoDescargado =
      await descargarDocumento(
        bucket,
        rutaGuardada
      );

    assert.ok(Buffer.isBuffer(documentoDescargado));

    console.log("✅ PDF descargado correctamente");

    // 3. Comprobar integridad de los bytes.
    assert.deepEqual(
      documentoDescargado,
      documentoOriginal,
      "El archivo descargado es diferente"
    );

    console.log("✅ Integridad del PDF verificada");

  
  } finally {
    if (rutaGuardada) {
      try {
        await eliminarDocumento(
          bucket,
          rutaGuardada
        );

        console.log(
          "✅ Archivo de prueba eliminado"
        );
      } catch (error) {
        console.error(
          "❌ No se pudo eliminar el archivo:",
          error
        );

        throw error;
      }
    }
  }
}

probarStoragePagos().catch(error => {
  console.error("❌ Prueba fallida:", error);
  process.exitCode = 1;
});
