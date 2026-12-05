
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./MisPagos.css";

interface Cita {
  id_cita: string;
  fecha_cita: string;
  estado_cita: string;
  servicio: string;
}

interface ResumenPago {
  id_cita: string;
  estado_cita: string;
  tarifa_total: string;
  monto_anticipo: string;
  monto_saldo: string;
  anticipo_registrado: boolean;
  puede_enviar_anticipo: boolean;
}

interface ElementoPago {
  cita: Cita;
  resumen: ResumenPago | null;
  error?: string;
}

interface Props {
  token: string;
  onVolver: () => void;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
}

const estados: Record<string, string> = {
  pendiente_pago: "Pendiente de pago",
  pendiente_revision: "Pendiente de revisión",
  confirmada: "Confirmada",
  cancelada: "Cancelada",
  vencida: "Vencida",
  rechazada: "Rechazada",
  atendida: "Atendida",
  no_asistio: "No asistió"
};

function moneda(valor: string | number): string {
  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN"
  }).format(Number(valor));
}

function fechaVisible(fecha: string): string {
  const partes = fecha.slice(0, 10).split("-");

  if (partes.length !== 3) {
    return fecha;
  }

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

// ========================================
// FORMULARIO DE COMPROBANTE
// ========================================

function FormularioAnticipo({
  idCita,
  token,
  onExito
}: {
  idCita: string;
  token: string;
  onExito: (mensaje: string) => void;
}) {
  const [metodo, setMetodo] = useState("yape");
  const [numero, setNumero] = useState("");
  const [archivo, setArchivo] = useState<File | null>(
    null
  );

  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  async function enviar(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();
    setError("");

    if (!numero.trim()) {
      setError("Ingresa el número de operación.");
      return;
    }

    if (!archivo) {
      setError("Selecciona un comprobante PDF.");
      return;
    }

    if (
      !archivo.name.toLowerCase().endsWith(".pdf") ||
      archivo.size > 5 * 1024 * 1024 ||
      archivo.size === 0
    ) {
      setError(
        "Selecciona un PDF válido de hasta 5 MB."
      );
      return;
    }

    const formulario = new FormData();

    formulario.append("id_cita", idCita);
    formulario.append("metodo_pago", metodo);
    formulario.append(
      "numero_operacion",
      numero.trim()
    );
    formulario.append("archivo", archivo);

    setEnviando(true);

    try {
      const respuesta = await fetch(
        "/api/pagos/anticipos",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: formulario
        }
      );

      const datos: RespuestaAPI =
        await respuesta.json();

      if (!respuesta.ok || datos.success !== true) {
        throw new Error(
          datos.message ||
          "No se pudo enviar el comprobante"
        );
      }

      onExito(
        "Comprobante enviado correctamente. " +
        "Recepción deberá verificar el pago."
      );

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al enviar el comprobante"
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form
      className="pagos-formulario"
      onSubmit={enviar}
    >
      <h4>Enviar comprobante del adelanto</h4>

      <p>
        Registra los datos de una operación
        efectivamente realizada. El comprobante
        será revisado por recepción.
      </p>

      <div className="pagos-formulario-grid">
        <label>
          Método de pago

          <select
            value={metodo}
            onChange={(e) =>
              setMetodo(e.target.value)
            }
          >
            <option value="yape">Yape</option>
            <option value="plin">Plin</option>
            <option value="transferencia">
              Transferencia bancaria
            </option>
            <option value="deposito">
              Depósito
            </option>
          </select>
        </label>

        <label>
          Número de operación

          <input
            type="text"
            value={numero}
            onChange={(e) =>
              setNumero(e.target.value)
            }
            maxLength={100}
            placeholder="Número de operación"
            required
          />
        </label>
      </div>

      <label className="pagos-campo-archivo">
        Comprobante PDF (máximo 5 MB)

        <input
          type="file"
          accept=".pdf,application/pdf"
          onChange={(e) =>
            setArchivo(
              e.target.files?.[0] ?? null
            )
          }
          required
        />
      </label>

      {error && (
        <div
          className="pagos-error"
          role="alert"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        className="pagos-boton"
        disabled={enviando}
      >
        {enviando
          ? "Enviando comprobante..."
          : "Enviar para verificación"}
      </button>
    </form>
  );
}

// ========================================
// PANTALLA PRINCIPAL
// ========================================

export default function MisPagos({
  token,
  onVolver
}: Props) {
  const [elementos, setElementos] = useState<
    ElementoPago[]
  >([]);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  const [recarga, setRecarga] = useState(0);

  const [citaAbierta, setCitaAbierta] =
    useState<string | null>(null);

  // ========================================
  // CONSULTAR CITAS Y RESÚMENES
  // ========================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarPagos() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/citas/me",
          {
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        const datos: RespuestaAPI & {
          citas?: Cita[];
        } = await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.citas)
        ) {
          throw new Error(
            datos.message ||
            "No se pudieron consultar las citas"
          );
        }

        const resultados: ElementoPago[] =
          await Promise.all(
            datos.citas.map(async (cita) => {
              try {
                const respuestaResumen = await fetch(
                  `/api/pagos/citas/${cita.id_cita}/resumen`,
                  {
                    headers: {
                      Authorization: `Bearer ${token}`
                    },
                    cache: "no-store",
                    signal: controlador.signal
                  }
                );

                const datosResumen: RespuestaAPI & {
                  resumen?: ResumenPago;
                } = await respuestaResumen.json();

                if (
                  !respuestaResumen.ok ||
                  datosResumen.success !== true ||
                  !datosResumen.resumen
                ) {
                  throw new Error(
                    datosResumen.message ||
                    "Resumen no disponible"
                  );
                }

                return {
                  cita,
                  resumen: datosResumen.resumen
                };

              } catch (err) {
                return {
                  cita,
                  resumen: null,
                  error:
                    err instanceof Error
                      ? err.message
                      : "Error al consultar el pago"
                };
              }
            })
          );

        if (!controlador.signal.aborted) {
          setElementos(resultados);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar los pagos"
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

  function actualizar() {
    setAviso("");
    setRecarga((anterior) => anterior + 1);
  }

  function comprobanteEnviado(mensaje: string) {
    setAviso(mensaje);
    setCitaAbierta(null);
    setRecarga((anterior) => anterior + 1);
  }

  return (
    <section className="pagos-contenedor">
      <button
        type="button"
        className="pagos-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="pagos-encabezado">
        <div>
          <span className="pagos-etiqueta">
            PACIENTES
          </span>

          <h2>Mis pagos</h2>

          <p>
            Consulta los importes de tus citas
            y presenta tus comprobantes de adelanto.
          </p>
        </div>

        <button
          type="button"
          className="pagos-actualizar"
          onClick={actualizar}
          disabled={cargando}
        >
          Actualizar
        </button>
      </div>

      {aviso && (
        <div
          className="pagos-exito"
          role="status"
        >
          {aviso}
        </div>
      )}

      {cargando ? (
        <div className="pagos-vacio">
          Consultando información de pagos...
        </div>

      ) : error ? (
        <div className="pagos-error" role="alert">
          {error}

          <button
            type="button"
            onClick={actualizar}
          >
            Reintentar
          </button>
        </div>

      ) : elementos.length === 0 ? (
        <div className="pagos-vacio">
          <div className="pagos-vacio-icono">
            💳
          </div>

          <h3>No tienes pagos por consultar</h3>

          <p>
            Cuando registres una cita,
            aquí aparecerá el resumen de
            su adelanto y saldo.
          </p>
        </div>

      ) : (
        <div className="pagos-listado">
          {elementos.map(
            ({ cita, resumen, error: errorItem }) => (
              <article
                className="pagos-tarjeta"
                key={cita.id_cita}
              >
                <div className="pagos-tarjeta-cabecera">
                  <div>
                    <span className="pagos-etiqueta">
                      RESERVA
                    </span>

                    <h3>{cita.servicio}</h3>

                    <p>
                      Fecha:{" "}
                      {fechaVisible(cita.fecha_cita)}
                    </p>
                  </div>

                  <span className="pagos-estado">
                    {estados[cita.estado_cita] ??
                      cita.estado_cita}
                  </span>
                </div>

                {resumen ? (
                  <>
                    <div className="pagos-importes">
                      <div>
                        <span>Tarifa acordada</span>
                        <strong>
                          {moneda(
                            resumen.tarifa_total
                          )}
                        </strong>
                      </div>

                      <div>
                        <span>Adelanto del 50 %</span>
                        <strong>
                          {moneda(
                            resumen.monto_anticipo
                          )}
                        </strong>
                      </div>

                      <div>
                        <span>Saldo restante</span>
                        <strong>
                          {moneda(
                            resumen.monto_saldo
                          )}
                        </strong>
                      </div>
                    </div>

                    <div className="pagos-informacion">
                      {resumen.anticipo_registrado
                        ? "Existe un anticipo pendiente de verificación o ya verificado."
                        : "No figura un anticipo pendiente de verificación o verificado."}
                    </div>

                    {resumen.puede_enviar_anticipo && (
                      <>
                        <button
                          type="button"
                          className="pagos-boton"
                          onClick={() =>
                            setCitaAbierta(
                              citaAbierta === cita.id_cita
                                ? null
                                : cita.id_cita
                            )
                          }
                        >
                          {citaAbierta === cita.id_cita
                            ? "Ocultar formulario"
                            : "Enviar comprobante"}
                        </button>

                        {citaAbierta === cita.id_cita && (
                          <FormularioAnticipo
                            idCita={cita.id_cita}
                            token={token}
                            onExito={comprobanteEnviado}
                          />
                        )}
                      </>
                    )}

                    {cita.estado_cita ===
                      "pendiente_revision" && (
                      <p className="pagos-nota">
                        La cita está pendiente de revisión.
                        Las correcciones de comprobantes
                        observados se habilitarán en
                        una pantalla posterior.
                      </p>
                    )}
                  </>
                ) : (
                  <div
                    className="pagos-error"
                    role="alert"
                  >
                    {errorItem ||
                      "No se pudo consultar el resumen."}
                  </div>
                )}

                <div className="pagos-codigo">
                  Código de cita: {cita.id_cita}
                </div>
              </article>
            )
          )}
        </div>
      )}

      <p className="pagos-aclaracion">
        Los importes muestran la distribución
        del costo de cada cita. Esta pantalla
        todavía no presenta un estado de cuenta
        completo ni el historial de devoluciones.
        Enviar un comprobante no significa
        que el pago haya sido verificado.
      </p>
    </section>
  );
}
