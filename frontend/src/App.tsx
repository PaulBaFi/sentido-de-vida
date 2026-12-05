
import { useState, type FormEvent } from "react";

import PanelInicio, {
  type PerfilUsuario
} from "./components/PanelInicio";

import RegistroPaciente from "./components/RegistroPaciente";

import "./App.css";

// ========================================
// TIPOS DE RESPUESTA DEL BACKEND
// ========================================

interface RespuestaLogin {
  success?: boolean;
  message?: string;
  access_token?: string;

  session?: {
    access_token?: string;
  };
}

interface RespuestaPerfil {
  success?: boolean;
  message?: string;
  usuario?: PerfilUsuario;
}

// ========================================
// FUNCIONES AUXILIARES
// ========================================

async function obtenerJSON<T>(
  respuesta: Response
): Promise<T | null> {
  try {
    return (await respuesta.json()) as T;
  } catch {
    return null;
  }
}

// ========================================
// COMPONENTE PRINCIPAL
// ========================================

export default function App() {

  // ======================================
  // NAVEGACIÓN
  // ======================================

  const [
    mostrarRegistro,
    setMostrarRegistro
  ] = useState(false);

  // ======================================
  // FORMULARIO DE LOGIN
  // ======================================

  const [correo, setCorreo] =
    useState("");

  const [contrasena, setContrasena] =
    useState("");

  const [
    mostrarContrasena,
    setMostrarContrasena
  ] = useState(false);

  // ======================================
  // ESTADOS DE AUTENTICACIÓN
  // ======================================

  const [cargando, setCargando] =
    useState(false);

  const [error, setError] =
    useState("");

  const [token, setToken] =
    useState<string | null>(null);

  const [perfil, setPerfil] =
    useState<PerfilUsuario | null>(null);

  // ======================================
  // INICIAR SESIÓN
  // ======================================

  async function iniciarSesion(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (cargando) return;

    setCargando(true);
    setError("");

    try {

      // 1. AUTENTICACIÓN

      const respuestaLogin = await fetch(
        "/api/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            correo: correo.trim().toLowerCase(),
            contrasena
          })
        }
      );

      const datosLogin =
        await obtenerJSON<RespuestaLogin>(
          respuestaLogin
        );

      if (!respuestaLogin.ok) {
        throw new Error(
          datosLogin?.message ||
          "Correo o contraseña incorrectos."
        );
      }

      const accessToken =
        datosLogin?.access_token ??
        datosLogin?.session?.access_token;

      if (!accessToken) {
        throw new Error(
          "No se recibió el token de autenticación."
        );
      }

      // ====================================
      // 2. RECUPERAR PERFIL Y ROLES
      // ====================================

      const respuestaPerfil = await fetch(
        "/api/auth/me",
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`
          },
          cache: "no-store"
        }
      );

      const datosPerfil =
        await obtenerJSON<RespuestaPerfil>(
          respuestaPerfil
        );

      if (
        !respuestaPerfil.ok ||
        datosPerfil?.success !== true ||
        !datosPerfil.usuario
      ) {
        throw new Error(
          datosPerfil?.message ||
          "No se pudo recuperar tu perfil."
        );
      }

      // ====================================
      // 3. VALIDAR CUENTA
      // ====================================

      const usuario = datosPerfil.usuario;

      if (!usuario.activo) {
        throw new Error(
          "Tu cuenta se encuentra desactivada."
        );
      }

      if (
        !Array.isArray(usuario.roles) ||
        usuario.roles.length === 0
      ) {
        throw new Error(
          "Tu cuenta no tiene roles habilitados."
        );
      }

      // ====================================
      // 4. GUARDAR SESIÓN
      // ====================================

      setToken(accessToken);
      setPerfil(usuario);

      setContrasena("");
      setError("");

    } catch (err) {

      setToken(null);
      setPerfil(null);

      setError(
        err instanceof Error
          ? err.message
          : "No se pudo iniciar sesión."
      );

    } finally {
      setCargando(false);
    }
  }

  // ======================================
  // CERRAR SESIÓN
  // ======================================

  function cerrarSesion() {
    setToken(null);
    setPerfil(null);

    setCorreo("");
    setContrasena("");

    setMostrarRegistro(false);
    setMostrarContrasena(false);

    setError("");
  }

  // ======================================
  // ABRIR FORMULARIO DE REGISTRO
  // ======================================

  function abrirRegistro() {
    setError("");
    setContrasena("");
    setMostrarRegistro(true);
  }

  // ======================================
  // VOLVER AL LOGIN
  // ======================================

  function volverAlLogin() {
    setMostrarRegistro(false);
    setError("");
    setContrasena("");
  }

  // ======================================
  // VISTA 1: PANEL DE USUARIO
  // ======================================

  if (token && perfil) {
    return (
      <PanelInicio
        usuario={perfil}
        token={token}
        onSalir={cerrarSesion}
      onPerfilActualizado={(
        nombres,
        apellidoPaterno,
        apellidoMaterno
      ) => {
        setPerfil((actual) =>
          actual
            ? {
                ...actual,
                nombres,
                apellido_paterno: apellidoPaterno,
                apellido_materno: apellidoMaterno
              }
            : null
        );
      }}
    />
    );
  }

  // ======================================
  // VISTA 2: REGISTRO DE PACIENTE
  // ======================================

  if (mostrarRegistro) {
    return (
      <RegistroPaciente
        onVolver={volverAlLogin}
      />
    );
  }

  // ======================================
  // VISTA 3: INICIO DE SESIÓN
  // ======================================

  return (
    <main className="inicio-pagina">

      <section className="inicio-tarjeta">

        {/* LOGOTIPO */}

        <div className="inicio-logo">
          SV
        </div>

        {/* ENCABEZADO */}

        <div className="inicio-encabezado">

          <span className="inicio-etiqueta">
            CENTRO PSICOLÓGICO
          </span>

          <h1>Sentido de Vida</h1>

          <p>
            Sistema Web de Gestión de
            Citas Psicológicas
          </p>

        </div>

        {/* FORMULARIO */}

        <form
          className="inicio-formulario"
          onSubmit={(evento) =>
            void iniciarSesion(evento)
          }
        >

          <h2>Iniciar sesión</h2>

          <p className="inicio-descripcion">
            Accede a tu cuenta para gestionar
            tus citas y servicios.
          </p>

          {/* CORREO */}

          <div className="inicio-campo">

            <label htmlFor="inicio-correo">
              Correo electrónico
            </label>

            <input
              id="inicio-correo"
              type="email"
              placeholder="correo@ejemplo.com"
              value={correo}
              onChange={(evento) =>
                setCorreo(evento.target.value)
              }
              autoComplete="email"
              maxLength={254}
              required
              disabled={cargando}
            />

          </div>

          {/* CONTRASEÑA */}

          <div className="inicio-campo">

            <label htmlFor="inicio-contrasena">
              Contraseña
            </label>

            <input
              id="inicio-contrasena"
              type={
                mostrarContrasena
                  ? "text"
                  : "password"
              }
              placeholder="Ingresa tu contraseña"
              value={contrasena}
              onChange={(evento) =>
                setContrasena(evento.target.value)
              }
              autoComplete="current-password"
              required
              disabled={cargando}
            />

            <label className="inicio-mostrar">

              <input
                type="checkbox"
                checked={mostrarContrasena}
                onChange={(evento) =>
                  setMostrarContrasena(
                    evento.target.checked
                  )
                }
                disabled={cargando}
              />

              Mostrar contraseña

            </label>

          </div>

          {/* MENSAJES DE ERROR */}

          {error && (
            <div
              className="inicio-error"
              role="alert"
            >
              {error}
            </div>
          )}

          {/* BOTÓN LOGIN */}

          <button
            type="submit"
            className="inicio-boton"
            disabled={cargando}
          >
            {cargando
              ? "Iniciando sesión..."
              : "Iniciar sesión"}
          </button>

        </form>

        {/* REGISTRO PÚBLICO */}

        <div className="inicio-registro">

          <p>
            ¿Todavía no tienes una cuenta?
          </p>

          <button
            type="button"
            className="inicio-boton-registro"
            onClick={abrirRegistro}
            disabled={cargando}
          >
            Crear cuenta de paciente
          </button>

        </div>

        {/* PIE DE PÁGINA */}

        <div className="inicio-pie">
          <p>
            © Sentido de Vida
          </p>

          <p>
            Plataforma de gestión de
            citas psicológicas
          </p>
        </div>

      </section>

    </main>
  );
}
