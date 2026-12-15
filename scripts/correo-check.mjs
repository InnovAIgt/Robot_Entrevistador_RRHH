process.env.IAN_API_KEY = "prueba-local";

const { codigoDe, crearPase, huellaDe, juzgar, revisarPase, sinCodigo } = await import("../api/correo.js");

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

console.log("correo-ok");
