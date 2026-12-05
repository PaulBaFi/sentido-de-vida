
import {
  useEffect,
  useRef,
  useState,
  type FormEvent
} from "react";

import "./DocumentosProfesionales.css";

interface Perfil {
  id_psicologo: string;
  activo: boolean;
  foto_perfil_url: string | null;
  curriculum_path: string | null;
}

interface Certificacion {
  id_certificacion: string;
  nombre_certificacion: string;
  institucion_emisora: string | null;
  fecha_emision: string | null;
  archivo_path: string | null;
  verificado: boolean;
  fecha_registro: string;
}

interface RespuestaCertificaciones {
  success: boolean;
  message?: string;
  certificaciones?: Certificacion[];
}

interface RespuestaOperacion {
  success: boolean;
  message?: string;
}

interface Props {
  token: string;
  perfil: Perfil;
  onActualizado: () => void;
}

const API = "/api/psicologos/mi-perfil";

async function leerError(
  respuesta: Response
): Promise<string> {
  try {
    const datos = await respuesta.json();

    return datos.message ||
      `Error HTTP ${respuesta.status}`;
  } catch {
    return `Error HTTP ${respuesta.status}`;
  }
}

export default function DocumentosProfesionales({
  token,
  perfil,
  onActualizado
}: Props) {
  const [certificaciones, setCertificaciones] =
    useState<Certificacion[]>([]);

  const [cargando, setCargando] = useState(true);
  const [recarga, setRecarga] = useState(0);

  const [ocupado, setOcupado] =
    useState<string | null>(null);

  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [foto, setFoto] = useState<File | null>(null);
  const [curriculum, setCurriculum] =
    useState<File | null>(null);

  const [nombreCertificacion, setNombreCertificacion] =
    useState("");

  const [institucion, setInstitucion] = useState("");
  const [fechaEmision, setFechaEmision] = useState("");

  const [archivoCertificacion, setArchivoCertificacion] =
    useState<File | null>(null);

  const fotoInput = useRef<HTMLInputElement>(null);
  const cvInput = useRef<HTMLInputElement>(null);
  const certificadoInput = useRef<HTMLInputElement>(null);

  const puedeEditar = !perfil.activo;

  // =====================================
  // CONSULTAR CERTIFICACIONES
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function consultar() {
      setCargando(true);

      try {
        const respuesta = await fetch(
          `${API}/certificaciones`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        if (!respuesta.ok) {
          throw new Error(
            await leerError(respuesta)
          );
        }

        const datos: RespuestaCertificaciones =
          await respuesta.json();

        if (
          !datos.success ||
          !Array.isArray(datos.certificaciones)
        ) {
          throw new Error(
            "No se pudieron consultar las certificaciones"
          );
        }

        if (!controlador.signal.aborted) {
          setCertificaciones(datos.certificaciones);
        }

      } catch (err) {
        if (!controlador.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "No se pudieron cargar los certificados"
          );
        }
      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void consultar();

    return () => controlador.abort();

  }, [token, recarga]);

  // =====================================
  // SUBIR ARCHIVO
  // =====================================

  async function enviarArchivo(
    tipo: "foto" | "curriculum",
    archivo: File | null
  ) {
    if (!archivo || ocupado || !puedeEditar) return;

    const maximo = tipo === "foto"
      ? 2 * 1024 * 1024
      : 5 * 1024 * 1024;

    if (archivo.size > maximo || archivo.size === 0) {
      setError(
        tipo === "foto"
          ? "La fotografía no puede superar los 2 MB."
          : "El PDF no puede superar los 5 MB."
      );
      return;
    }

    const datos = new FormData();

    datos.append(
      tipo === "foto" ? "foto" : "archivo",
      archivo
    );

    setOcupado(tipo);
    setError("");
    setMensaje("");

    try {
      const respuesta = await fetch(
        `${API}/${tipo === "foto" ? "foto" : "curriculum"}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: datos
        }
      );

      const resultado: RespuestaOperacion =
        await respuesta.json();

      if (!respuesta.ok || !resultado.success) {
        throw new Error(
          resultado.message ||
          "No se pudo subir el archivo."
        );
      }

      setMensaje(
        tipo === "foto"
          ? "Fotografía actualizada correctamente."
          : "Curriculum actualizado correctamente."
      );

      if (tipo === "foto") {
        setFoto(null);
        if (fotoInput.current) fotoInput.current.value = "";
      } else {
        setCurriculum(null);
        if (cvInput.current) cvInput.current.value = "";
      }

      onActualizado();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo subir el documento."
      );

    } finally {
      setOcupado(null);
    }
  }

  // =====================================
  // REGISTRAR CERTIFICACIÓN
  // =====================================

  async function guardarCertificacion(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (
      ocupado ||
      !puedeEditar ||
      !archivoCertificacion
    ) {
      return;
    }

    if (
      nombreCertificacion.trim().length < 3 ||
      nombreCertificacion.trim().length > 100
    ) {
      setError(
        "Ingresa un nombre de certificación válido."
      );
      return;
    }

    if (
      archivoCertificacion.size === 0 ||
      archivoCertificacion.size > 5 * 1024 * 1024
    ) {
      setError(
        "El certificado PDF debe tener máximo 5 MB."
      );
      return;
    }

    const datos = new FormData();

    datos.append(
      "nombre_certificacion",
      nombreCertificacion.trim()
    );

    datos.append(
      "institucion_emisora",
      institucion.trim()
    );

    datos.append(
      "fecha_emision",
      fechaEmision
    );

    datos.append(
      "archivo",
      archivoCertificacion
    );

    setOcupado("certificacion");
    setError("");
    setMensaje("");

    try {
      const respuesta = await fetch(
        `${API}/certificaciones`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: datos
        }
      );

      const resultado: RespuestaOperacion =
        await respuesta.json();

      if (!respuesta.ok || !resultado.success) {
        throw new Error(
          resultado.message ||
          "No se pudo registrar el certificado."
        );
      }

      setNombreCertificacion("");
      setInstitucion("");
      setFechaEmision("");
      setArchivoCertificacion(null);

      if (certificadoInput.current) {
        certificadoInput.current.value = "";
      }

      setMensaje(
        "Certificado registrado. Está pendiente de verificación."
      );

      setRecarga((actual) => actual + 1);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo registrar el certificado."
      );

    } finally {
      setOcupado(null);
    }
  }

  // =====================================
  // DESCARGAR PDF PRIVADO
  // =====================================

  async function descargar(
    ruta: string,
    nombre: string
  ) {
    if (ocupado) return;

    setOcupado(`descarga-${nombre}`);
    setError("");

    try {
      const respuesta = await fetch(ruta, {
        headers: {
          Authorization: `Bearer ${token}`
        },
        cache: "no-store"
      });

      if (!respuesta.ok) {
        throw new Error(
          await leerError(respuesta)
        );
      }

      const archivo = await respuesta.blob();

      const url = URL.createObjectURL(archivo);

      const enlace = document.createElement("a");

      enlace.href = url;
      enlace.download = nombre;

      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo descargar el documento."
      );

    } finally {
      setOcupado(null);
    }
  }

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <section className="dprof-tarjeta">
      <div className="dprof-encabezado">
        <div>
          <span className="dprof-etiqueta">
            DOCUMENTACIÓN PROFESIONAL
          </span>

          <h3>Mis documentos y certificaciones</h3>

          <p>
            Administra tus credenciales y consulta
            su estado de verificación.
          </p>
        </div>
      </div>

      {!puedeEditar && (
        <div className="dprof-advertencia">
          Tu perfil está activo. La sustitución de
          documentos requiere revisión administrativa.
          Puedes seguir consultando y descargando
          los archivos registrados.
        </div>
      )}

      {error && (
        <div className="dprof-error" role="alert">
          {error}
        </div>
      )}

      {mensaje && (
        <div className="dprof-exito" role="status">
          {mensaje}
        </div>
      )}

      <div className="dprof-grid">
        {/* FOTOGRAFÍA */}

        <div className="dprof-bloque">
          <h4>Fotografía profesional</h4>

          {perfil.foto_perfil_url ? (
            <img
              className="dprof-fotografia"
              src={perfil.foto_perfil_url}
              alt="Fotografía profesional actual"
            />
          ) : (
            <div className="dprof-foto-vacia">
              Sin fotografía
            </div>
          )}

          {puedeEditar && (
            <>
              <label htmlFor="dprof-foto">
                Seleccionar imagen
              </label>

              <input
                ref={fotoInput}
                id="dprof-foto"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                disabled={ocupado !== null}
                onChange={(e) =>
                  setFoto(e.target.files?.[0] ?? null)
                }
              />

              <button
                type="button"
                className="dprof-principal"
                disabled={!foto || ocupado !== null}
                onClick={() =>
                  void enviarArchivo("foto", foto)
                }
              >
                {ocupado === "foto"
                  ? "Subiendo..."
                  : "Guardar fotografía"}
              </button>
            </>
          )}

          <p className="dprof-ayuda">
            JPG, PNG o WebP. Máximo 2 MB.
            La fotografía será pública cuando
            tenga una URL de Storage.
          </p>
        </div>

        {/* CURRICULUM */}

        <div className="dprof-bloque">
          <h4>Curriculum vitae</h4>

          <div className="dprof-archivo-estado">
            <span>📄</span>

            <strong>
              {perfil.curriculum_path
                ? "PDF registrado"
                : "Sin curriculum"}
            </strong>
          </div>

          {perfil.curriculum_path && (
            <button
              type="button"
              className="dprof-secundario"
              disabled={ocupado !== null}
              onClick={() =>
                void descargar(
                  `${API}/curriculum`,
                  "curriculum.pdf"
                )
              }
            >
              Descargar mi CV
            </button>
          )}

          {puedeEditar && (
            <>
              <label htmlFor="dprof-cv">
                Seleccionar archivo PDF
              </label>

              <input
                ref={cvInput}
                id="dprof-cv"
                type="file"
                accept=".pdf,application/pdf"
                disabled={ocupado !== null}
                onChange={(e) =>
                  setCurriculum(
                    e.target.files?.[0] ?? null
                  )
                }
              />

              <button
                type="button"
                className="dprof-principal"
                disabled={
                  !curriculum ||
                  ocupado !== null
                }
                onClick={() =>
                  void enviarArchivo(
                    "curriculum",
                    curriculum
                  )
                }
              >
                {ocupado === "curriculum"
                  ? "Subiendo..."
                  : perfil.curriculum_path
                    ? "Reemplazar curriculum"
                    : "Subir curriculum"}
              </button>
            </>
          )}

          <p className="dprof-ayuda">
            Archivo PDF de máximo 5 MB.
            Se almacenará en un bucket privado.
          </p>
        </div>
      </div>

      {/* CERTIFICACIONES */}

      <div className="dprof-certificaciones">
        <h4>Certificaciones profesionales</h4>

        {puedeEditar && (
          <form
            className="dprof-formulario"
            onSubmit={(e) =>
              void guardarCertificacion(e)
            }
          >
            <div className="dprof-campo">
              <label htmlFor="dprof-nombre">
                Nombre de certificación *
              </label>

              <input
                id="dprof-nombre"
                value={nombreCertificacion}
                minLength={3}
                maxLength={100}
                onChange={(e) =>
                  setNombreCertificacion(e.target.value)
                }
                required
                disabled={ocupado !== null}
              />
            </div>

            <div className="dprof-campo">
              <label htmlFor="dprof-institucion">
                Institución emisora
              </label>

              <input
                id="dprof-institucion"
                value={institucion}
                maxLength={100}
                onChange={(e) =>
                  setInstitucion(e.target.value)
                }
                disabled={ocupado !== null}
              />
            </div>

            <div className="dprof-campo">
              <label htmlFor="dprof-fecha">
                Fecha de emisión
              </label>

              <input
                id="dprof-fecha"
                type="date"
                value={fechaEmision}
                onChange={(e) =>
                  setFechaEmision(e.target.value)
                }
                disabled={ocupado !== null}
              />
            </div>

            <div className="dprof-campo">
              <label htmlFor="dprof-cert-archivo">
                Certificado PDF *
              </label>

              <input
                ref={certificadoInput}
                id="dprof-cert-archivo"
                type="file"
                accept=".pdf,application/pdf"
                required
                disabled={ocupado !== null}
                onChange={(e) =>
                  setArchivoCertificacion(
                    e.target.files?.[0] ?? null
                  )
                }
              />
            </div>

            <div className="dprof-acciones">
              <button
                type="submit"
                className="dprof-principal"
                disabled={
                  ocupado !== null ||
                  !archivoCertificacion
                }
              >
                {ocupado === "certificacion"
                  ? "Registrando..."
                  : "Registrar certificación"}
              </button>
            </div>
          </form>
        )}

        <div className="dprof-listado">
          {cargando ? (
            <p className="dprof-ayuda">
              Consultando certificaciones...
            </p>
          ) : certificaciones.length === 0 ? (
            <div className="dprof-vacio">
              Todavía no tienes certificaciones registradas.
            </div>
          ) : (
            certificaciones.map((certificado) => (
              <article
                key={certificado.id_certificacion}
                className="dprof-certificado"
              >
                <div>
                  <strong>
                    {certificado.nombre_certificacion}
                  </strong>

                  <p>
                    {certificado.institucion_emisora ||
                      "Institución no registrada"}
                  </p>

                  <span>
                    {certificado.fecha_emision
                      ? `Emisión: ${certificado.fecha_emision
                          .slice(0, 10)}`
                      : "Sin fecha de emisión"}
                  </span>
                </div>

                <div className="dprof-certificado-derecha">
                  <span
                    className={
                      certificado.verificado
                        ? "dprof-badge verificado"
                        : "dprof-badge pendiente"
                    }
                  >
                    {certificado.verificado
                      ? "Verificado"
                      : "No verificado"}
                  </span>

                  {certificado.archivo_path && (
                    <button
                      type="button"
                      className="dprof-secundario"
                      disabled={ocupado !== null}
                      onClick={() =>
                        void descargar(
                          `${API}/certificaciones/` +
                          `${certificado.id_certificacion}/archivo`,
                          "certificacion.pdf"
                        )
                      }
                    >
                      Descargar PDF
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
