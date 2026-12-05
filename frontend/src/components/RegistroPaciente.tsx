
import {
  useState,
  type FormEvent
} from "react";

import "./RegistroPaciente.css";

interface Props {
  onVolver: () => void;
}

interface RespuestaRegistro {
  success?: boolean;
  message?: string;
}

interface DatosFormulario {
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  correo: string;
  contrasena: string;
  confirmarContrasena: string;
}

const formularioInicial: DatosFormulario = {
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  correo: "",
  contrasena: "",
  confirmarContrasena: ""
};

export default function RegistroPaciente({
  onVolver
}: Props) {
  const [datos, setDatos] =
    useState<DatosFormulario>(formularioInicial);

  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [registrado, setRegistrado] = useState(false);

  const [mostrarContrasena, setMostrarContrasena] =
    useState(false);

  function actualizarCampo(
    campo: keyof DatosFormulario,
    valor: string
  ) {
    setDatos((actual) => ({
      ...actual,
      [campo]: valor
    }));

    setError("");
  }

  async function registrarPaciente(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (cargando) return;

    setError("");

    const nombres = datos.nombres.trim();
    const apellidoPaterno =
      datos.apellido_paterno.trim();

    const apellidoMaterno =
      datos.apellido_materno.trim();

    const correo = datos.correo.trim().toLowerCase();

    if (
      nombres.length < 2 ||
      apellidoPaterno.length < 2
    ) {
      setError(
        "Ingresa tus nombres y apellido paterno correctamente."
      );
      return;
    }

    if (
      nombres.length > 100 ||
      apellidoPaterno.length > 100 ||
      apellidoMaterno.length > 100
    ) {
      setError(
        "Los nombres y apellidos no pueden superar los 100 caracteres."
      );
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
    ) {
      setError(
        "Ingresa un correo electrónico válido."
      );
      return;
    }

    if (
      datos.contrasena.length < 10 ||
      datos.contrasena.length > 128
    ) {
      setError(
        "La contraseña debe tener entre 10 y 128 caracteres."
      );
      return;
    }

    if (
      datos.contrasena !== datos.confirmarContrasena
    ) {
      setError(
        "Las contraseñas no coinciden."
      );
      return;
    }

    setCargando(true);

    try {
      const respuesta = await fetch(
        "/api/auth/registro-paciente",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            nombres,
            apellido_paterno: apellidoPaterno,
            apellido_materno: apellidoMaterno,
            correo,
            contrasena: datos.contrasena
          })
        }
      );

      const resultado: RespuestaRegistro =
        await respuesta.json();

      if (
        !respuesta.ok ||
        resultado.success !== true
      ) {
        throw new Error(
          resultado.message ||
          "No se pudo completar el registro."
        );
      }

      setRegistrado(true);

      // No conservar contraseñas en el formulario.
      setDatos({ ...formularioInicial });

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo conectar con el servidor."
      );
    } finally {
      setCargando(false);
    }
  }

  // =====================================
  // CONFIRMACIÓN DEL REGISTRO
  // =====================================

  if (registrado) {
    return (
      <main className="registro-pagina">
        <section className="registro-tarjeta registro-confirmacion">
          <div className="registro-logo">SV</div>

          <div className="registro-icono-exito">
            ✉️
          </div>

          <h1>Revisa tu correo electrónico</h1>

          <p>
            Si tu dirección puede registrarse,
            recibirás un mensaje para confirmar
            tu cuenta de paciente.
          </p>

          <div className="registro-informacion">
            Abre el enlace de confirmación
            que recibirás por correo.
            Después podrás iniciar sesión
            en Sentido de Vida.
          </div>

          <button
            type="button"
            className="registro-boton-principal"
            onClick={onVolver}
          >
            Ir a iniciar sesión
          </button>
        </section>
      </main>
    );
  }

  // =====================================
  // FORMULARIO
  // =====================================

  return (
    <main className="registro-pagina">
      <section className="registro-tarjeta">
        <button
          type="button"
          className="registro-volver"
          onClick={onVolver}
          disabled={cargando}
        >
          ← Volver a iniciar sesión
        </button>

        <div className="registro-encabezado">
          <div className="registro-logo">SV</div>

          <span className="registro-etiqueta">
            SENTIDO DE VIDA
          </span>

          <h1>Crear cuenta de paciente</h1>

          <p>
            Regístrate para reservar citas
            psicológicas y consultar tus pagos
            y solicitudes.
          </p>
        </div>

        <form
          className="registro-formulario"
          onSubmit={(evento) =>
            void registrarPaciente(evento)
          }
        >
          <div className="registro-fila">
            <div className="registro-campo">
              <label htmlFor="registro-nombres">
                Nombres *
              </label>

              <input
                id="registro-nombres"
                type="text"
                value={datos.nombres}
                onChange={(e) =>
                  actualizarCampo(
                    "nombres",
                    e.target.value
                  )
                }
                placeholder="Ingresa tus nombres"
                autoComplete="given-name"
                minLength={2}
                maxLength={100}
                required
                disabled={cargando}
              />
            </div>

            <div className="registro-campo">
              <label htmlFor="registro-paterno">
                Apellido paterno *
              </label>

              <input
                id="registro-paterno"
                type="text"
                value={datos.apellido_paterno}
                onChange={(e) =>
                  actualizarCampo(
                    "apellido_paterno",
                    e.target.value
                  )
                }
                placeholder="Apellido paterno"
                minLength={2}
                maxLength={100}
                required
                disabled={cargando}
              />
            </div>
          </div>

          <div className="registro-campo">
            <label htmlFor="registro-materno">
              Apellido materno (opcional)
            </label>

            <input
              id="registro-materno"
              type="text"
              value={datos.apellido_materno}
              onChange={(e) =>
                actualizarCampo(
                  "apellido_materno",
                  e.target.value
                )
              }
              placeholder="Apellido materno"
              maxLength={100}
              disabled={cargando}
            />
          </div>

          <div className="registro-campo">
            <label htmlFor="registro-correo">
              Correo electrónico *
            </label>

            <input
              id="registro-correo"
              type="email"
              value={datos.correo}
              onChange={(e) =>
                actualizarCampo(
                  "correo",
                  e.target.value
                )
              }
              placeholder="ejemplo@correo.com"
              autoComplete="email"
              maxLength={254}
              required
              disabled={cargando}
            />
          </div>

          <div className="registro-campo">
            <label htmlFor="registro-contrasena">
              Contraseña *
            </label>

            <input
              id="registro-contrasena"
              type={
                mostrarContrasena
                  ? "text"
                  : "password"
              }
              value={datos.contrasena}
              onChange={(e) =>
                actualizarCampo(
                  "contrasena",
                  e.target.value
                )
              }
              placeholder="Mínimo 10 caracteres"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              required
              disabled={cargando}
            />

            <label className="registro-mostrar">
              <input
                type="checkbox"
                checked={mostrarContrasena}
                onChange={(e) =>
                  setMostrarContrasena(
                    e.target.checked
                  )
                }
                disabled={cargando}
              />
              Mostrar contraseñas
            </label>
          </div>

          <div className="registro-campo">
            <label htmlFor="registro-confirmar">
              Confirmar contraseña *
            </label>

            <input
              id="registro-confirmar"
              type={
                mostrarContrasena
                  ? "text"
                  : "password"
              }
              value={datos.confirmarContrasena}
              onChange={(e) =>
                actualizarCampo(
                  "confirmarContrasena",
                  e.target.value
                )
              }
              placeholder="Repite tu contraseña"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              required
              disabled={cargando}
            />
          </div>

          <div className="registro-aviso">
            Tu cuenta se registrará únicamente
            con el rol de paciente. Para habilitarla,
            debes confirmar tu dirección de correo.
          </div>

          {error && (
            <div
              className="registro-error"
              role="alert"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="registro-boton-principal"
            disabled={cargando}
          >
            {cargando
              ? "Enviando registro..."
              : "Crear mi cuenta"}
          </button>

          <p className="registro-pie">
            ¿Ya tienes una cuenta?{" "}
            <button
              type="button"
              onClick={onVolver}
              disabled={cargando}
            >
              Inicia sesión
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}
