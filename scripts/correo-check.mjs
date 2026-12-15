process.env.IAN_API_KEY = "prueba-local";

import net from "node:net";
const { codigoDe, crearPase, enviarSmtp, huellaDe, juzgar, revisarPase, sinCodigo, smtpConfigurado } = await import("../api/correo.js");

for (const nombre of ["SMTP_FROM", "SMTP_HOST", "SMTP_PASSWORD", "SMTP_PORT", "SMTP_USER"]) delete process.env[nombre];
if (smtpConfigurado()) throw new Error("sin variables el correo no está configurado");

function datosDe(token) {
  const datos = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
  if (Object.values(datos).some((valor) => String(valor) === "42" || String(valor) === "10")) {
    throw new Error("el pase muestra el código");
  }
  return datos;
}

const token = crearPase("persona-1", "42");
datosDe(token);
if (!revisarPase(token, "cuarenta y dos").coincide) throw new Error("no reconoció el código dicho");
const mal = revisarPase(token, "10");
if (!mal.reintento || !mal.token) throw new Error("faltó el reintento");
if (datosDe(mal.token).n !== 1) throw new Error("el reintento no avanzó");
if (!revisarPase(token, "11").seguir) throw new Error("repetir el primer pase debe seguir");
if (!revisarPase(mal.token, "11").seguir) throw new Error("el segundo fallo debe seguir");

const exp = Date.now() + 60_000;
const fila = { persona_id: "persona-1", exp, huella: huellaDe("persona-1", "42", exp), intentos: 0 };
if (!juzgar(fila, "cuarenta y dos").coincide) throw new Error("no reconoció el código dicho");
if (!juzgar(fila, "42").coincide) throw new Error("no reconoció las cifras");
const fallo = juzgar(fila, "10");
if (!fallo.reintento) throw new Error("faltó el reintento de la fila");
if (JSON.stringify(fallo).match(/\d/)) throw new Error("la respuesta muestra cifras");
if (!juzgar({ ...fila, intentos: 1 }, "11").seguir) throw new Error("el segundo fallo debe seguir");
if (!juzgar({ ...fila, exp: Date.now() - 1000 }, "42").seguir) throw new Error("un código vencido debe seguir");
if (codigoDe("veinticinco") !== "25" || codigoDe("cuatro dos") !== "42" || codigoDe("dieciséis") !== "16") {
  throw new Error("no leyó el código hablado");
}
if (!sinCodigo({ nombre: "Carlos Alberto Valle", email: "a@b.c", sede: "sv" })) throw new Error("Carlos no debe pasar por el código");
if (!sinCodigo({ nombre: "Edwin Alexander Flores Escobar", email: "a@b.c", sede: "sv" })) throw new Error("Edwin no debe pasar por el código");
if (!sinCodigo({ nombre: "Krissia Yamileth Godoy Jovel", email: "a@b.c", sede: "sv" })) throw new Error("Krissia no debe pasar por el código");
if (!sinCodigo({ nombre: "Tanya Verónica Castillo Sánchez", email: null, sede: "sv" })) throw new Error("sin correo no pide código");
if (sinCodigo({ nombre: "Luis Hernán Farela Rosa", email: "alguien@red.com.sv", sede: "sv" })) throw new Error("con correo sí pide código");

const cuerpos = [];
const servidor = net.createServer((socket) => {
  socket.write("220 listo\r\n");
  let datos = false;
  let auth = 0;
  let buffer = "";
  socket.on("data", (trozo) => {
    buffer += trozo.toString("utf8");
    if (datos) {
      if (buffer.includes("\r\n.\r\n")) {
        cuerpos.push(buffer);
        socket.write("250 queued\r\n");
        datos = false;
        buffer = "";
      }
      return;
    }
    const lineas = buffer.split("\r\n");
    buffer = lineas.pop() ?? "";
    for (const linea of lineas) {
      if (linea.startsWith("EHLO")) socket.write("250-ian\r\n250 AUTH LOGIN\r\n");
      else if (linea.startsWith("AUTH")) socket.write("334 VXNlcm5hbWU6\r\n");
      else if (linea.startsWith("MAIL") || linea.startsWith("RCPT")) socket.write("250 ok\r\n");
      else if (linea === "DATA") {
        socket.write("354 go\r\n");
        datos = true;
        buffer = "";
      } else if (linea === "QUIT") socket.end();
      else if (auth < 2) {
        auth += 1;
        socket.write(auth === 1 ? "334 UGFzc3dvcmQ6\r\n" : "235 ok\r\n");
      } else socket.write("250 ok\r\n");
    }
  });
});
await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));
const puerto = servidor.address().port;
await enviarSmtp({
  host: "127.0.0.1",
  port: puerto,
  user: "usuario-prueba",
  password: "clave-falsa",
  from: "IAn <ian@example.com>",
  to: "persona@example.com",
  nombre: "Luis",
  codigo: "42",
});
servidor.close();
const mensaje = cuerpos.join("\n");
if (!mensaje.includes("persona@example.com") || !mensaje.includes("es 42.")) throw new Error("el smtp no armó el mensaje");
if (!mensaje.includes("#D4001A") || !mensaje.includes("#0B1F4D")) throw new Error("el correo perdió los colores");
if (!mensaje.includes("Hola Luis.") || !mensaje.includes("Vence en 10 minutos.")) throw new Error("el correo perdió el aviso");
if (mensaje.includes("clave-falsa") || mensaje.includes("usuario-prueba")) throw new Error("el mensaje llevó credenciales");

console.log("correo-ok");
