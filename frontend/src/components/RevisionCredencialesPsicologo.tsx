
import { useEffect, useState } from "react";
import "./RevisionCredencialesPsicologo.css";

interface Requisitos {
  id_psicologo: string;
  activo: boolean;
  total_certificaciones: number;
  certificaciones_verificadas: number;
  certificaciones_pendientes: number;
  cv_registrado: boolean;
  foto_registrada: boolean;
  faltantes: string[];
  puede_activar: boolean;
}

interface Certificacion {
  id_certificacion: string;
  nombre_certificacion: string;
  institucion_emisora: string | null;
  fecha_emision: string | null;
  archivo_path: string | null;
  verificado: boolean;
}

interface Props {
  token: string;
  idPsicologo: string;
  nombrePsicologo: string;
  onActualizado: () => void;
}

const API = "/api/psicologos";

async function obtenerJSON(
  respuesta: Response
): Promise<any> {
  const datos = await respuesta.json();

  if (!respuesta.ok || datos.success !== true) {
    throw new Error(
      datos.message ||
      `Solicitud rechazada: HTTP ${respuesta.status}`
    );
  }

  return datos;
}

export default function RevisionCredencialesPsicologo({
  token,
  idPsicologo,
  nombrePsicologo,
  onActualizado
}: Props) {
  const [requisitos, setRequisitos] =
    useState<Requisitos | null>(null);

  const [certificados, setCertificados] =
    useState<Certificacion[]>([]);

  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);

  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [confirmado, setConfirmado] = useState(false);
  const [recarga, setRecarga] = useState(0);

  // =====================================
  // CONSULTAR DOCUMENTOS Y REQUISITOS
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargar() {
      setCargando(true);
      setError("");

      try {
        const headers = {
          Authorization: `Bearer ${token}`
        };

        const [r1, r2] = await Promise.all([
          fetch(
            `${API}/administracion/${idPsicologo}/requisitos`,
            {
              headers,
              cache: "no-store",
              signal: controlador.signal
            }
          ),
          fetch(
            `${API}/${idPsicologo}/certificaciones`,
            {
              headers,
              cache: "no-store",
              signal: controlador.signal
            }
          )
        ]);

        const datosRequisitos = await obtenerJSON(r1);
        const datosCertificados = await obtenerJSON(r2);

        if (
          !datosRequisitos.requisitos ||
          !Array.isArray(
            datosCertificados.certificaciones
          )
        ) {
          throw new Error(
            "La respuesta del servidor es inválida"
          );
        }

        if (controlador.signal.aborted) return;

        setRequisitos(datosRequisitos.requisitos);

        setCertificados(
          datosCertificados.certificaciones
        );

      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "No se pudo cargar la revisión"
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargar();

    return () => controlador.abort();

  }, [token, idPsicologo, recarga]);

  function actualizar() {
    setConfirmado(false);
    setRecarga((actual) => actual + 1);
  }

  // =====================================
  // DESCARGAR PDF PRIVADO
  // =====================================

  async function descargarPDF(
    ruta: string,
    nombre: string
  ) {
    if (ocupado) return;

    setOcupado(true);
    setError("");

    try {
      const respuesta = await fetch(ruta, {
        headers: {
          Authorization: `Bearer ${token}`
        },
        cache: "no-store"
      });

      if (!respuesta.ok) {
        let mensajeError =
          `Error HTTP ${respuesta.status}`;

        try {
          const datos = await respuesta.json();
          mensajeError = datos.message || mensajeError;
        } catch {
          // La respuesta no era JSON.
        }

        throw new Error(mensajeError);
      }

      const archivo = await respuesta.blob();

      const url = URL.createObjectURL(archivo);
      const enlace = document.createElement("a");

      enlace.href = url;
      enlace.download = nombre;

      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();

      window.setTimeout(
        () => URL.revokeObjectURL(url),
        1000
      );

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al descargar documento"
      );

    } finally {
      setOcupado(false);
    }
  }

  // =====================================
  // VERIFICAR CERTIFICADO
  // =====================================

  async function modificarCertificado(
    certificado: Certificacion
  ) {
    if (ocupado || requisitos?.activo) return;

    const nuevoEstado = !certificado.verificado;

    const pregunta = nuevoEstado
      ? `¿Confirmas que revisaste y comprobaste la autenticidad de "${certificado.nombre_certificacion}"?`
      : `¿Deseas retirar la verificación de "${certificado.nombre_certificacion}"?`;

    if (!window.confirm(pregunta)) return;

    setOcupado(true);
    setError("");
    setMensaje("");

    try {
      const respuesta = await fetch(
        `${API}/${idPsicologo}/certificaciones/` +
        `${certificado.id_certificacion}/verificacion`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            verificado: nuevoEstado,
            revision_confirmada: nuevoEstado
          })
        }
      );

      await obtenerJSON(respuesta);

      setMensaje(
        nuevoEstado
          ? "Certificación verificada correctamente."
          : "Se retiró la verificación del certificado."
      );

      setConfirmado(false);
      actualizar();
      onActualizado();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el certificado"
      );

    } finally {
      setOcupado(false);
    }
  }

  // =====================================
  // ACTIVAR O DESACTIVAR
  // =====================================

  async function cambiarEstado() {
    if (!requisitos || ocupado) return;

    const nuevoEstado = !requisitos.activo;

    if (
      nuevoEstado &&
      (!requisitos.puede_activar || !confirmado)
    ) {
      setError(
        "Debes cumplir los requisitos y confirmar la revisión."
      );
      return;
    }

    const pregunta = nuevoEstado
      ? `¿Confirmas que verificaste las credenciales de ${nombrePsicologo} y deseas habilitarlo para reservas?`
      : `¿Deseas desactivar a ${nombrePsicologo}? El sistema comprobará sus citas pendientes.`;

    if (!window.confirm(pregunta)) return;

    setOcupado(true);
    setError("");
    setMensaje("");

    try {
      const respuesta = await fetch(
        `${API}/${idPsicologo}/estado`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(
            nuevoEstado
              ? {
                  activo: true,
                  credenciales_verificadas: true
                }
              : {
                  activo: false
                }
          )
        }
      );

      await obtenerJSON(respuesta);

      setMensaje(
        nuevoEstado
          ? "Psicólogo habilitado correctamente."
          : "Psicólogo desactivado correctamente."
      );

      setConfirmado(false);
      actualizar();
      onActualizado();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo modificar el estado"
      );

    } finally {
      setOcupado(false);
    }
  }

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <section className="revpsi-contenedor">

      <div className="revpsi-encabezado">
        <div>
          <h4>Revisión de credenciales</h4>
          <p>
            Revisa los documentos antes de
            autorizar la atención a pacientes.
          </p>
        </div>

        <button
          type="button"
          className="revpsi-secundario"
          onClick={actualizar}
          disabled={ocupado || cargando}
        >
          Actualizar
        </button>
      </div>

      {mensaje && (
        <div className="revpsi-exito" role="status">
          {mensaje}
        </div>
      )}

      {error && (
        <div className="revpsi-error" role="alert">
          {error}
        </div>
      )}

      {cargando ? (
        <p>Consultando documentación...</p>
      ) : requisitos ? (
        <>
          <div className="revpsi-resumen">
            <div>
              <span>Certificaciones registradas</span>
              <strong>
                {requisitos.total_certificaciones}
              </strong>
            </div>

            <div>
              <span>Verificadas</span>
              <strong>
                {requisitos.certificaciones_verificadas}
              </strong>
            </div>

            <div>
              <span>Pendientes</span>
              <strong>
                {requisitos.certificaciones_pendientes}
              </strong>
            </div>
          </div>

          {/* CURRICULUM */}

          <div className="revpsi-bloque">
            <h4>Curriculum vitae</h4>

            <p>
              {requisitos.cv_registrado
                ? "PDF registrado en almacenamiento privado."
                : "El profesional todavía no registró su CV."}
            </p>

            <button
              type="button"
              className="revpsi-secundario"
              disabled={
                !requisitos.cv_registrado ||
                ocupado
              }
              onClick={() =>
                void descargarPDF(
                  `${API}/${idPsicologo}/curriculum`,
                  "curriculum-psicologo.pdf"
                )
              }
            >
              Descargar CV
            </button>
          </div>

          {/* CERTIFICACIONES */}

          <div className="revpsi-bloque">
            <h4>Certificaciones</h4>

            {certificados.length === 0 ? (
              <p>
                Este profesional no tiene
                certificados registrados.
              </p>
            ) : (
              <div className="revpsi-listado">
                {certificados.map((c) => (
                  <article
                    className="revpsi-certificado"
                    key={c.id_certificacion}
                  >
                    <div className="revpsi-cert-info">
                      <strong>
                        {c.nombre_certificacion}
                      </strong>

                      <span>
                        {c.institucion_emisora ||
                          "Institución no registrada"}
                      </span>

                      <span>
                        {c.verificado
                          ? "Verificado"
                          : "Pendiente de verificación"}
                      </span>
                    </div>

                    <div className="revpsi-acciones">
                      <button
                        type="button"
                        className="revpsi-secundario"
                        disabled={
                          !c.archivo_path ||
                          ocupado
                        }
                        onClick={() =>
                          void descargarPDF(
                            `${API}/${idPsicologo}/certificaciones/` +
                            `${c.id_certificacion}/archivo`,
                            "certificacion.pdf"
                          )
                        }
                      >
                        Descargar PDF
                      </button>

                      <button
                        type="button"
                        className={
                          c.verificado
                            ? "revpsi-peligro"
                            : "revpsi-principal"
                        }
                        disabled={
                          ocupado ||
                          requisitos.activo ||
                          !c.archivo_path
                        }
                        onClick={() =>
                          void modificarCertificado(c)
                        }
                      >
                        {c.verificado
                          ? "Retirar verificación"
                          : "Verificar"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* REQUISITOS */}

          <div className="revpsi-bloque">
            <h4>Requisitos para habilitación</h4>

            {requisitos.puede_activar ? (
              <div className="revpsi-exito">
                Los requisitos registrados
                están completos.
              </div>
            ) : (
              <div className="revpsi-advertencia">
                El profesional todavía
                no cumple todos los requisitos.
              </div>
            )}

            {requisitos.faltantes.length > 0 && (
              <ul className="revpsi-faltantes">
                {requisitos.faltantes.map(
                  (faltante) => (
                    <li key={faltante}>
                      {faltante}
                    </li>
                  )
                )}
              </ul>
            )}

            {!requisitos.activo && (
              <label className="revpsi-confirmacion">
                <input
                  type="checkbox"
                  checked={confirmado}
                  disabled={
                    ocupado ||
                    !requisitos.puede_activar
                  }
                  onChange={(e) =>
                    setConfirmado(e.target.checked)
                  }
                />

                <span>
                  Confirmo que revisé personalmente
                  la colegiatura, CV, certificaciones
                  y demás credenciales presentadas.
                </span>
              </label>
            )}

            <button
              type="button"
              className={
                requisitos.activo
                  ? "revpsi-peligro"
                  : "revpsi-principal"
              }
              disabled={
                ocupado ||
                (!requisitos.activo &&
                  (!requisitos.puede_activar ||
                    !confirmado))
              }
              onClick={() =>
                void cambiarEstado()
              }
            >
              {ocupado
                ? "Procesando..."
                : requisitos.activo
                  ? "Desactivar profesional"
                  : "Habilitar profesional"}
            </button>
          </div>
        </>
      ) : (
        <p>No se encontraron requisitos.</p>
      )}
    </section>
  );
}
