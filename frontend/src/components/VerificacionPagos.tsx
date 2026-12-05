
import {
  useEffect,
  useRef,
  useState,
  type FormEvent
} from "react";

import "./VerificacionPagos.css";

interface PagoPendiente {
  id_pago: string;
  id_cita: string;
  tipo_pago: string;
  monto: string | number;
  metodo_pago: string;
  estado_pago: string;
  numero_operacion: string | null;
  comprobante_path: string | null;
  fecha_registro: string;
  fecha_cita: string;
  hora_inicio: string;
  estado_cita: string;
  paciente: string;
  servicio: string;
}

interface RespuestaPagos {
  success?: boolean;
  message?: string;
  total?: number;
  pagos?: PagoPendiente[];
}

interface RespuestaRevision {
  success?: boolean;
  message?: string;
  estado_cita?: string;
}

interface Props {
  token: string;
  onVolver: () => void;
}

type Decision = "aprobar" | "observar";

function moneda(monto: string | number): string {
  const numero = Number(monto);

  if (!Number.isFinite(numero)) {
    return "No disponible";
  }

  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN"
  }).format(numero);
}

function fechaCita(fecha: string): string {
  const partes = fecha.slice(0, 10).split("-");

  if (partes.length !== 3) {
    return fecha;
  }

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function fechaRegistro(fecha: string): string {
  const valor = new Date(fecha);

  if (Number.isNaN(valor.getTime())) {
    return "No disponible";
  }

  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "medium",
    timeStyle: "short"
  }).format(valor);
}

export default function VerificacionPagos({
  token,
  onVolver
}: Props) {

  // =====================================
  // LISTADO
  // =====================================

  const [pagos, setPagos] =
    useState<PagoPendiente[]>([]);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [recarga, setRecarga] = useState(0);

  // =====================================
  // REVISIÓN
  // =====================================

  const [idPagoSeleccionado, setIdPagoSeleccionado] =
    useState<string | null>(null);

  const [decision, setDecision] =
    useState<Decision>("aprobar");

  const [observaciones, setObservaciones] =
    useState("");

  const [confirmado, setConfirmado] =
    useState(false);

  const [procesando, setProcesando] =
    useState(false);

  const [errorRevision, setErrorRevision] =
    useState("");

  // =====================================
  // COMPROBANTE PDF PRIVADO
  // =====================================

  const [urlComprobante, setUrlComprobante] =
    useState<string | null>(null);

  const [idComprobanteRevisado, setIdComprobanteRevisado] =
    useState<string | null>(null);

  const [cargandoComprobante, setCargandoComprobante] =
    useState(false);

  const controladorPdf =
    useRef<AbortController | null>(null);

  // Liberar la URL temporal del PDF.
  useEffect(() => {
    return () => {
      if (urlComprobante) {
        URL.revokeObjectURL(urlComprobante);
      }
    };
  }, [urlComprobante]);

  // Cancelar descargas si se cierra la pantalla.
  useEffect(() => {
    return () => {
      controladorPdf.current?.abort();
    };
  }, []);

  // =====================================
  // CONSULTAR PAGOS PENDIENTES
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarPagos() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/pagos/pendientes",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        if (respuesta.status === 401) {
          throw new Error(
            "Tu sesión expiró. Inicia sesión nuevamente."
          );
        }

        if (respuesta.status === 403) {
          throw new Error(
            "No tienes permisos para revisar pagos."
          );
        }

        const datos: RespuestaPagos =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.pagos)
        ) {
          throw new Error(
            datos.message ||
            "No se pudieron consultar los pagos."
          );
        }

        if (!controlador.signal.aborted) {
          setPagos(datos.pagos);
        }

      } catch (err) {
        if (controlador.signal.aborted) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Error al obtener los pagos."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarPagos();

    return () => controlador.abort();
  }, [token, recarga]);

  // =====================================
  // SELECCIONAR UN PAGO
  // =====================================

  function seleccionarPago(idPago: string) {
    if (procesando) return;

    controladorPdf.current?.abort();
    controladorPdf.current = null;

    if (idPagoSeleccionado === idPago) {
      setIdPagoSeleccionado(null);
    } else {
      setIdPagoSeleccionado(idPago);
    }

    setUrlComprobante(null);
    setIdComprobanteRevisado(null);
    setCargandoComprobante(false);

    setDecision("aprobar");
    setObservaciones("");
    setConfirmado(false);
    setErrorRevision("");
    setAviso("");
  }

  // =====================================
  // OBTENER COMPROBANTE AUTENTICADO
  // =====================================

  async function abrirComprobante(idPago: string) {
    controladorPdf.current?.abort();

    const controlador = new AbortController();
    controladorPdf.current = controlador;

    setCargandoComprobante(true);
    setErrorRevision("");
    setUrlComprobante(null);
    setIdComprobanteRevisado(null);
    setConfirmado(false);

    try {
      const respuesta = await fetch(
        `/api/pagos/anticipos/${encodeURIComponent(idPago)}/comprobante`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`
          },
          cache: "no-store",
          signal: controlador.signal
        }
      );

      if (!respuesta.ok) {
        let mensaje = "No se pudo descargar el comprobante.";

        try {
          const datos: { message?: string } =
            await respuesta.json();

          mensaje = datos.message || mensaje;
        } catch {
          // Mantener mensaje general.
        }

        throw new Error(mensaje);
      }

      const archivo = await respuesta.blob();

      // Comprobar la firma del archivo PDF.
      const bytes = new Uint8Array(
        await archivo.slice(0, 5).arrayBuffer()
      );

      const firma = String.fromCharCode(...bytes);

      if (firma !== "%PDF-") {
        throw new Error(
          "El archivo recibido no es un PDF válido."
        );
      }

      if (controlador.signal.aborted) {
        return;
      }

      const nuevaUrl = URL.createObjectURL(archivo);

      setUrlComprobante(nuevaUrl);
      setIdComprobanteRevisado(idPago);

    } catch (err) {
      if (controlador.signal.aborted) {
        return;
      }

      setErrorRevision(
        err instanceof Error
          ? err.message
          : "Error al abrir el comprobante."
      );

    } finally {
      if (!controlador.signal.aborted) {
        setCargandoComprobante(false);
      }
    }
  }

  // =====================================
  // RESOLVER ANTICIPO
  // =====================================

  async function resolverPago(
    evento: FormEvent<HTMLFormElement>,
    idPago: string
  ) {
    evento.preventDefault();

    const texto = observaciones.trim();

    if (texto.length < 1 || texto.length > 1000) {
      setErrorRevision(
        "Las observaciones deben tener entre 1 y 1000 caracteres."
      );
      return;
    }

    if (idComprobanteRevisado !== idPago) {
      setErrorRevision(
        "Primero debes abrir el comprobante PDF."
      );
      return;
    }

    if (decision === "aprobar" && !confirmado) {
      setErrorRevision(
        "Confirma que has revisado y contrastado el pago."
      );
      return;
    }

    setProcesando(true);
    setErrorRevision("");

    try {
      const respuesta = await fetch(
        `/api/pagos/anticipos/${encodeURIComponent(idPago)}/revision`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            decision,
            observaciones: texto
          })
        }
      );

      const datos: RespuestaRevision =
        await respuesta.json();

      if (!respuesta.ok || datos.success !== true) {
        throw new Error(
          datos.message ||
          "No se pudo registrar la revisión."
        );
      }

      setAviso(
        decision === "aprobar"
          ? "Anticipo aprobado. La cita fue confirmada."
          : "Comprobante observado. El paciente deberá corregirlo."
      );

      setIdPagoSeleccionado(null);
      setUrlComprobante(null);
      setIdComprobanteRevisado(null);

      setObservaciones("");
      setConfirmado(false);
      setRecarga((valor) => valor + 1);

    } catch (err) {
      setErrorRevision(
        err instanceof Error
          ? err.message
          : "Error al registrar la revisión."
      );

    } finally {
      setProcesando(false);
    }
  }

  // =====================================
  // PANTALLA
  // =====================================

  return (
    <section className="verpag-contenedor">

      <button
        type="button"
        className="verpag-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="verpag-encabezado">
        <div>
          <span className="verpag-etiqueta">
            RECEPCIÓN
          </span>

          <h2>Verificación de pagos</h2>

          <p>
            Consulta los anticipos pendientes,
            revisa sus comprobantes y registra
            la decisión correspondiente.
          </p>
        </div>

        <button
          type="button"
          className="verpag-actualizar"
          disabled={cargando || procesando}
          onClick={() => {
            setAviso("");
            setRecarga((valor) => valor + 1);
          }}
        >
          Actualizar
        </button>
      </div>

      {aviso && (
        <div className="verpag-exito" role="status">
          {aviso}
        </div>
      )}

      <div className="verpag-resumen">
        <div className="verpag-indicador">
          <span>Anticipos pendientes</span>
          <strong>{pagos.length}</strong>
        </div>

        <div className="verpag-indicador">
          <span>Importe pendiente de revisión</span>
          <strong>
            {moneda(
              pagos.reduce(
                (total, pago) =>
                  total + Number(pago.monto),
                0
              )
            )}
          </strong>
        </div>
      </div>

      {cargando ? (
        <div className="verpag-vacio">
          Consultando anticipos pendientes...
        </div>

      ) : error ? (
        <div className="verpag-error" role="alert">
          <p>{error}</p>

          <button
            type="button"
            onClick={() =>
              setRecarga((valor) => valor + 1)
            }
          >
            Reintentar
          </button>
        </div>

      ) : pagos.length === 0 ? (
        <div className="verpag-vacio">
          <div className="verpag-vacio-icono">
            💳
          </div>

          <h3>No hay anticipos pendientes</h3>

          <p>
            Cuando un paciente presente un
            comprobante válido, aparecerá
            aquí para su revisión.
          </p>
        </div>

      ) : (
        <div className="verpag-listado">
          {pagos.map((pago) => (
            <article
              key={pago.id_pago}
              className="verpag-tarjeta"
            >
              <div className="verpag-tarjeta-cabecera">
                <div>
                  <span className="verpag-etiqueta">
                    ANTICIPO POR VERIFICAR
                  </span>

                  <h3>{pago.servicio}</h3>
                  <p>Paciente: {pago.paciente}</p>
                </div>

                <span className="verpag-estado">
                  Pendiente de verificación
                </span>
              </div>

              <div className="verpag-detalles">
                <div>
                  <span>Monto declarado</span>
                  <strong>{moneda(pago.monto)}</strong>
                </div>

                <div>
                  <span>Método de pago</span>
                  <strong>{pago.metodo_pago}</strong>
                </div>

                <div>
                  <span>Número de operación</span>
                  <strong>
                    {pago.numero_operacion || "Sin número"}
                  </strong>
                </div>

                <div>
                  <span>Fecha de la cita</span>
                  <strong>
                    {fechaCita(pago.fecha_cita)}
                  </strong>
                </div>

                <div>
                  <span>Horario</span>
                  <strong>
                    {pago.hora_inicio.slice(0, 5)}
                  </strong>
                </div>

                <div>
                  <span>Fecha de registro</span>
                  <strong>
                    {fechaRegistro(pago.fecha_registro)}
                  </strong>
                </div>
              </div>

              <div className="verpag-acciones">
                <button
                  type="button"
                  className="verpag-boton"
                  disabled={procesando}
                  onClick={() =>
                    seleccionarPago(pago.id_pago)
                  }
                >
                  {idPagoSeleccionado === pago.id_pago
                    ? "Cerrar revisión"
                    : "Revisar anticipo"}
                </button>
              </div>

              {idPagoSeleccionado === pago.id_pago && (
                <div className="verpag-revision">

                  <h4>Revisión del anticipo</h4>

                  <p>
                    Antes de aprobar, revisa el PDF
                    y contrasta el monto y número
                    de operación con el movimiento
                    recibido por el centro.
                  </p>

                  <button
                    type="button"
                    className="verpag-boton-secundario"
                    disabled={
                      cargandoComprobante || procesando
                    }
                    onClick={() =>
                      void abrirComprobante(pago.id_pago)
                    }
                  >
                    {cargandoComprobante
                      ? "Cargando comprobante..."
                      : "Abrir comprobante PDF"}
                  </button>

                  {urlComprobante && (
                    <div className="verpag-pdf">
                      <iframe
                        title={`Comprobante del pago ${pago.id_pago}`}
                        src={urlComprobante}
                      />
                    </div>
                  )}

                  <form
                    onSubmit={(evento) =>
                      void resolverPago(
                        evento,
                        pago.id_pago
                      )
                    }
                  >
                    <label htmlFor={`decision-${pago.id_pago}`}>
                      Decisión administrativa
                    </label>

                    <select
                      id={`decision-${pago.id_pago}`}
                      value={decision}
                      onChange={(evento) => {
                        setDecision(
                          evento.target.value as Decision
                        );
                        setConfirmado(false);
                      }}
                      disabled={procesando}
                    >
                      <option value="aprobar">
                        Aprobar anticipo
                      </option>

                      <option value="observar">
                        Observar comprobante
                      </option>
                    </select>

                    <label htmlFor={`observaciones-${pago.id_pago}`}>
                      Observaciones
                    </label>

                    <textarea
                      id={`observaciones-${pago.id_pago}`}
                      rows={4}
                      maxLength={1000}
                      value={observaciones}
                      onChange={(evento) =>
                        setObservaciones(
                          evento.target.value
                        )
                      }
                      placeholder={
                        decision === "aprobar"
                          ? "Indica qué datos verificaste."
                          : "Explica qué debe corregir el paciente."
                      }
                      required
                      disabled={procesando}
                    />

                    <small>
                      {observaciones.length}/1000 caracteres
                    </small>

                    {decision === "aprobar" && (
                      <label className="verpag-confirmacion">
                        <input
                          type="checkbox"
                          checked={confirmado}
                          onChange={(evento) =>
                            setConfirmado(
                              evento.target.checked
                            )
                          }
                          disabled={procesando}
                        />

                        <span>
                          Confirmo que revisé el comprobante
                          y verifiqué el pago recibido.
                        </span>
                      </label>
                    )}

                    {errorRevision && (
                      <div
                        className="verpag-error"
                        role="alert"
                      >
                        {errorRevision}
                      </div>
                    )}

                    <button
                      type="submit"
                      className={
                        decision === "aprobar"
                          ? "verpag-boton"
                          : "verpag-boton-observar"
                      }
                      disabled={
                        procesando ||
                        cargandoComprobante ||
                        idComprobanteRevisado !==
                          pago.id_pago ||
                        observaciones.trim().length === 0 ||
                        (decision === "aprobar" &&
                          !confirmado)
                      }
                    >
                      {procesando
                        ? "Registrando revisión..."
                        : decision === "aprobar"
                          ? "Confirmar aprobación"
                          : "Registrar observación"}
                    </button>
                  </form>
                </div>
              )}

              <div className="verpag-pie">
                Pago: {pago.id_pago}
                <span>
                  Cita: {pago.id_cita}
                </span>
              </div>

            </article>
          ))}
        </div>
      )}

      <p className="verpag-nota">
        Esta pantalla muestra anticipos pendientes
        de revisión. La confirmación debe realizarse
        únicamente después de verificar que el dinero
        ingresó realmente al centro. El comprobante
        PDF se obtiene mediante una ruta autenticada
        y no se publica mediante un enlace directo.
      </p>
    </section>
  );
}
