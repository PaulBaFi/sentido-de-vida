
import "dotenv/config";
import app from "./app";

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log("================================");
  console.log("Sistema de Citas Psicológicas");
  console.log(`Servidor: http://localhost:${PORT}`);
  console.log("Estado: Servidor iniciado");
  console.log("================================");
});
