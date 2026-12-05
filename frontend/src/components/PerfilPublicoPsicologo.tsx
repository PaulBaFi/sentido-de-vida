
import {
  useEffect,
  useId,
  useRef,
  useState
} from "react";

import "./PerfilPublicoPsicologo.css";

interface Perfil {
  id_psicologo: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  numero_colegiatura: string;
  especialidad: string | null;
  numero_rne: string | null;
  fecha_inicio_profesional: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
  foto_perfil_url: string | null;
  cv_disponible: boolean;
}

interface Certificacion {
  id_certificacion: string;
  nombre_certificacion: string;
  institucion_emisora: string | null;
  fecha_emision: string | null;
  verificado: boolean;
  documento_disponible: boolean;
}

interface RespuestaPerfil {
  success: boolean;
  message?: string;
  perfil?: Perfil;
  certificaciones?: Certificacion[];
}

interface Props {
  token: string;
  idPsicologo: string | null | undefined;
}

function mostrarDato(
  valor: string | null | undefined
): string {
  return valor?.trim() || "No registrado";
}

function mostrarFecha(
  valor: string | null | undefined
): string {
  if (!valor) return "No registrada";

  const partes = valor.slice(0, 10).split("-");

  return partes.length === 3
    ? partes.reverse().join("/")
    : valor;
}

export default function PerfilPublicoPsicologo({
  token,
  idPsicologo
}: Props) {
  const tituloId = useId();

  const [abierto, setAbierto] = useState(false);

  const [perfil, setPerfil] =
    useState<Perfil | null>(null);

  const [certificaciones, setCertificaciones] =
    useState<Certificacion[]>([]);

  const [cargando, setCargando] = useState(false);
  const [procesando, setProcesando] = useState(false);

  const [error, setError] = useState("");

  const [pdfUrl, setPdfUrl] =
    useState<string | null>(null);

  const [pdfTitulo, setPdfTitulo] = useState("");

  const archivoTemporal = useRef<string | null>(null);

  // Limpiar PDF al desmontar el componente.
  useEffect(() => {
    return () => {
      if (archivoTemporal.current) {
        URL.revokeObjectURL(archivoTemporal.current);
      }
    };
  }, []);

  function limpiarPDF() {
    if (archivoTemporal.current) {
      URL.revokeObjectURL(archivoTemporal.current);
      archivoTemporal.current = null;
    }

    setPdfUrl(null);
    setPdfTitulo("");
  }

  function cerrar() {
    limpiarPDF();
    setAbierto(false);
  }

  // =====================================
  // CONSULTAR PERFIL
  // =====================================

  useEffect(() => {
    if (!abierto || !idPsicologo) return;

    const controlador = new AbortController();

    async function consultar() {
      setCargando(true);
      setError("");
      setPerfil(null);
      setCertificaciones([]);

      try {
        const respuesta = await fetch(
          `/api/psicologos/${encodeURIComponent(
            idPsicologo!
          )}/perfil-paciente`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        const datos: RespuestaPerfil =
          await respuesta.json();

        if (
          !respuesta.ok ||
          !datos.success ||
          !datos.perfil
        ) {
          throw new Error(
            datos.message ||
            "No se pudo consultar el perfil."
          );
        }

        if (controlador.signal.aborted) return;

        setPerfil(datos.perfil);

        setCertificaciones(
          Array.isArray(datos.certificaciones)
            ? datos.certificaciones
            : []
        );

      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Error al consultar el perfil."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void consultar();

    return () => controlador.abort();

  }, [abierto, idPsicologo, token]);

  // =====================================
  // CERRAR CON ESC
  // =====================================

  useEffect(() => {
    if (!abierto) return;

    function manejarEscape(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        cerrar();
      }
    }

    document.addEventListener(
      "keydown",
      manejarEscape
    );

    return () => {
      document.removeEventListener(
        "keydown",
        manejarEscape
      );
    };
  }, [abierto]);

  // =====================================
  // VISUALIZAR O DESCARGAR PDF
  // =====================================

  async function abrirDocumento(
    ruta: string,
    nombre: string,
    descargar: boolean
  ) {
    if (procesando) return;

    setProcesando(true);
    setError("");

    try {
      const respuesta = await fetch(ruta, {
        headers: {
          Authorization: `Bearer ${token}`
        },
        cache: "no-store"
      });

      if (!respuesta.ok) {
        let mensaje = "Documento no disponible.";

        try {
          const datos = await respuesta.json();
          mensaje = datos.message || mensaje;
        } catch {
          // El servidor no devolvió JSON.
        }

        throw new Error(mensaje);
      }

      const contenido = await respuesta.blob();

      const url = URL.createObjectURL(
        new Blob([contenido], {
          type: "application/pdf"
        })
      );

      if (descargar) {
        const enlace = document.createElement("a");

        enlace.href = url;
        enlace.download = nombre;

        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();

        window.setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 3000);

      } else {
        limpiarPDF();

        archivoTemporal.current = url;

        setPdfUrl(url);
        setPdfTitulo(nombre);
      }

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo abrir el documento."
      );

    } finally {
      setProcesando(false);
    }
  }

  const nombreCompleto = perfil
    ? [
        perfil.nombres,
        perfil.apellido_paterno,
        perfil.apellido_materno
      ].filter(Boolean).join(" ")
    : "";

  const rutaCV = idPsicologo
    ? `/api/psicologos/${idPsicologo}/cv-paciente`
    : "";

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <>
      <button
        type="button"
        className="pup-boton-ver"
        disabled={!idPsicologo}
        onClick={() => setAbierto(true)}
      >
        👁️ Ver perfil profesional completo
      </button>

      {abierto && (
        <div
          className="pup-fondo"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              cerrar();
            }
          }}
        >
          <section
            className="pup-ventana"
            role="dialog"
            aria-modal="true"
            aria-labelledby={tituloId}
          >
            <div className="pup-barra">
              <div>
                <span className="pup-etiqueta">
                  SENTIDO DE VIDA
                </span>

                <h2 id={tituloId}>
                  Perfil profesional completo
                </h2>
              </div>

              <button
                type="button"
                className="pup-cerrar"
                aria-label="Cerrar"
                onClick={cerrar}
              >
                ×
              </button>
            </div>

            {error && (
              <div className="pup-error" role="alert">
                {error}
              </div>
            )}

            {cargando ? (
              <div className="pup-mensaje">
                Consultando información profesional...
              </div>

            ) : perfil ? (
              <>
                {/* IDENTIDAD */}

                <div className="pup-identidad">
                  <div className="pup-foto">
                    {perfil.foto_perfil_url ? (
                      <img
                        src={perfil.foto_perfil_url}
                        alt={`Fotografía de ${nombreCompleto}`}
                      />
                    ) : (
                      <span>
                        {perfil.nombres.charAt(0)}
                      </span>
                    )}
                  </div>

                  <div className="pup-presentacion">
                    <span className="pup-etiqueta">
                      PROFESIONAL DE PSICOLOGÍA
                    </span>

                    <h3>{nombreCompleto}</h3>

                    <p>
                      {mostrarDato(perfil.especialidad)}
                    </p>

                    <span className="pup-colegiatura">
                      Colegiatura:{" "}
                      {perfil.numero_colegiatura}
                    </span>
                  </div>
                </div>

                {/* CREDENCIALES */}

                <div className="pup-seccion">
                  <h4>Información profesional</h4>

                  <div className="pup-datos">
                    <div>
                      <span>Especialidad</span>
                      <strong>
                        {mostrarDato(perfil.especialidad)}
                      </strong>
                    </div>

                    <div>
                      <span>Colegiatura</span>
                      <strong>
                        {perfil.numero_colegiatura}
                      </strong>
                    </div>

                    <div>
                      <span>Registro RNE</span>
                      <strong>
                        {mostrarDato(perfil.numero_rne)}
                      </strong>
                    </div>

                    <div>
                      <span>Inicio profesional</span>
                      <strong>
                        {mostrarFecha(
                          perfil.fecha_inicio_profesional
                        )}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* FORMACIÓN */}

                <div className="pup-seccion">
                  <h4>Formación académica</h4>

                  <p className="pup-texto">
                    {mostrarDato(
                      perfil.formacion_academica
                    )}
                  </p>
                </div>

                {/* DESCRIPCIÓN */}

                <div className="pup-seccion">
                  <h4>Presentación profesional</h4>

                  <p className="pup-texto">
                    {mostrarDato(
                      perfil.descripcion_profesional
                    )}
                  </p>
                </div>

                {/* CURRICULUM */}

                <div className="pup-seccion">
                  <h4>Curriculum vitae</h4>

                  {perfil.cv_disponible ? (
                    <div className="pup-documento">
                      <div>
                        <strong>📄 Curriculum profesional</strong>
                        <p>Documento PDF disponible</p>
                      </div>

                      <div className="pup-acciones-doc">
                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() =>
                            void abrirDocumento(
                              rutaCV,
                              "curriculum.pdf",
                              false
                            )
                          }
                        >
                          Ver PDF
                        </button>

                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() =>
                            void abrirDocumento(
                              rutaCV,
                              "curriculum.pdf",
                              true
                            )
                          }
                        >
                          Descargar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="pup-texto">
                      Curriculum no disponible.
                    </p>
                  )}
                </div>

                {/* CERTIFICACIONES */}

                <div className="pup-seccion">
                  <h4>
                    Certificaciones profesionales verificadas
                  </h4>

                  {certificaciones.length === 0 ? (
                    <p className="pup-texto">
                      No hay certificaciones verificadas
                      disponibles para consulta.
                    </p>
                  ) : (
                    <div className="pup-certificados">
                      {certificaciones.map((cert) => {

                        const ruta =
                          `/api/psicologos/${idPsicologo}` +
                          `/certificaciones-paciente/` +
                          `${cert.id_certificacion}/archivo`;

                        return (
                          <div
                            key={cert.id_certificacion}
                            className="pup-documento"
                          >
                            <div>
                              <strong>
                                {cert.nombre_certificacion}
                              </strong>

                              <p>
                                {mostrarDato(
                                  cert.institucion_emisora
                                )}
                              </p>

                              <p>
                                Emisión:{" "}
                                {mostrarFecha(
                                  cert.fecha_emision
                                )}
                              </p>

                              <span className="pup-verificado">
                                ✓ Verificada
                              </span>
                            </div>

                            <div className="pup-acciones-doc">
                              <button
                                type="button"
                                disabled={procesando}
                                onClick={() =>
                                  void abrirDocumento(
                                    ruta,
                                    "certificacion.pdf",
                                    false
                                  )
                                }
                              >
                                Ver PDF
                              </button>

                              <button
                                type="button"
                                disabled={procesando}
                                onClick={() =>
                                  void abrirDocumento(
                                    ruta,
                                    "certificacion.pdf",
                                    true
                                  )
                                }
                              >
                                Descargar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* VISOR PDF */}

                {pdfUrl && (
                  <div className="pup-seccion">
                    <div className="pup-visor-encabezado">
                      <h4>{pdfTitulo}</h4>

                      <button
                        type="button"
                        className="pup-cerrar-pdf"
                        onClick={limpiarPDF}
                      >
                        Cerrar documento
                      </button>
                    </div>

                    <iframe
                      className="pup-visor-pdf"
                      src={pdfUrl}
                      title={`Vista previa de ${pdfTitulo}`}
                    />
                  </div>
                )}

                <div className="pup-aviso">
                  Los documentos profesionales se
                  consultan para conocer las credenciales
                  del psicólogo antes de reservar.
                  El paciente no tiene acceso a
                  información administrativa privada.
                </div>
              </>
            ) : null}

            <div className="pup-pie">
              <button
                type="button"
                className="pup-boton-cerrar"
                onClick={cerrar}
              >
                Volver a mi reserva
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
