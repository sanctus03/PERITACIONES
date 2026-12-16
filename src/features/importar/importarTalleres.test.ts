// Pruebas de la importación de la lista de talleres (el CSV de «Exportar talleres»).
import { useAlmacen } from "@/datos/almacen";
import { crearCsvTalleres } from "@/datos/copia";
import type { Coche, Taller } from "@/datos/tipos";

import {
  decodificarTexto,
  elegirHojaYInterpretar,
  interpretarTabla,
  leerCsv,
} from "./leerTabla";

// "Hoy" fijo.
const REF = new Date(2026, 11, 9);

// Talleres inventados.
const origen: Taller[] = [
  { id: "a", nombre: "AUTOS ZETA", telefono: "600000001 / 600000002" },
  { id: "b", nombre: "BOXES NORTE", telefono: "", excedencia: true },
  { id: "c", nombre: "CHAPA SUR", telefono: "911000111" },
];
const cocheDe = (id: string, tallerId: string): Coche => ({
  id,
  tallerId,
  siniestros: [],
  modelo: "SEAT IBIZA",
  matricula: `${id}111AAA`,
  taxiDiaLibre: "",
  fechaEntrada: "2026-11-01",
  fechaCita: "",
  estado: "",
  observaciones: "",
  creado: "",
});

beforeEach(() => {
  useAlmacen.setState({ talleres: [], coches: [] });
});

describe("lista de talleres (ida y vuelta del CSV exportado)", () => {
  const csv = crearCsvTalleres(
    { talleres: origen, coches: [cocheDe("1", "a"), cocheDe("2", "c")] },
    REF,
  );
  const r = interpretarTabla(leerCsv(csv), REF);

  it("recupera nombre, teléfono (con varios números) y excedencia, sin la fila TOTAL ni coches", () => {
    expect(r.coches).toEqual([]);
    expect(
      r.talleres.map(({ nombre, telefono, excedencia }) => ({
        nombre,
        telefono,
        excedencia,
      })),
    ).toEqual([
      {
        nombre: "AUTOS ZETA",
        telefono: "600000001 / 600000002",
        excedencia: undefined,
      },
      { nombre: "BOXES NORTE", telefono: "", excedencia: true },
      { nombre: "CHAPA SUR", telefono: "911000111", excedencia: undefined },
    ]);
  });
  it("también con elegirHojaYInterpretar (xlsx, ods y xls pasan por ahí)", () => {
    expect(elegirHojaYInterpretar([leerCsv(csv)], REF).talleres).toHaveLength(
      3,
    );
  });
  it("acepta la cabecera NOMBRE y el CSV en bytes UTF-8", () => {
    const bytes = new TextEncoder().encode(
      "Nombre;Teléfono;Excedencia\r\nTaller Uno;600;si\r\n",
    );
    const t = interpretarTabla(leerCsv(decodificarTexto(bytes)), REF).talleres;
    expect(t.map((x) => [x.nombre, x.telefono, x.excedencia])).toEqual([
      ["TALLER UNO", "600", true],
    ]);
  });
  it("sin columna TALLER ni MATRÍCULA no hay nada", () => {
    expect(
      interpretarTabla(
        [
          ["Perito", "Importe"],
          ["x", "1"],
        ],
        REF,
      ).talleres,
    ).toEqual([]);
  });
});

describe("almacén: importar la lista de talleres", () => {
  const lista = interpretarTabla(
    leerCsv(crearCsvTalleres({ talleres: origen, coches: [] }, REF)),
    REF,
  );

  it("añadir: completa los existentes (teléfono y excedencia), crea los nuevos y no quita nada", () => {
    const existente = useAlmacen
      .getState()
      .guardarTaller({ nombre: "Autos Zeta", telefono: "600000001" });
    const otro = useAlmacen
      .getState()
      .guardarTaller({
        nombre: "Taller propio",
        telefono: "",
        excedencia: true,
      });
    useAlmacen
      .getState()
      .guardarCoche({ ...cocheDe("9", existente), tallerId: existente });
    const r = useAlmacen
      .getState()
      .importar({ talleres: lista.talleres, coches: lista.coches }, "añadir");
    expect(r).toMatchObject({
      talleresNuevos: 2,
      talleresUnidos: 1,
      telefonosRellenados: 1,
      cochesAnadidos: 0,
    });
    const { talleres, coches } = useAlmacen.getState();
    expect(talleres).toHaveLength(4);
    expect(coches).toHaveLength(1);
    expect(talleres.find((t) => t.id === existente)?.telefono).toBe(
      "600000001 / 600000002",
    );
    expect(talleres.find((t) => t.nombre === "BOXES NORTE")?.excedencia).toBe(
      true,
    );
    // Nunca se quita la excedencia de uno que ya la tenía.
    expect(talleres.find((t) => t.id === otro)?.excedencia).toBe(true);
  });
  it("añadir: un taller existente pasa a excedencia si el archivo lo dice", () => {
    const id = useAlmacen
      .getState()
      .guardarTaller({ nombre: "Boxes Norte", telefono: "" });
    useAlmacen
      .getState()
      .importar({ talleres: lista.talleres, coches: [] }, "añadir");
    expect(
      useAlmacen.getState().talleres.find((t) => t.id === id)?.excedencia,
    ).toBe(true);
  });
});

describe("soloTalleres (la ventana ignora los coches del archivo)", () => {
  it("un archivo con coches da talleres y la ventana vacía los coches antes de importar", () => {
    const csv = [
      "TALLER;MATRÍCULA;MODELO",
      "Taller Uno;1234ABC;Seat Ibiza",
    ].join("\r\n");
    const r = interpretarTabla(leerCsv(csv), REF);
    expect(r.coches).toHaveLength(1);
    // Lo mismo que hace VentanaImportar con soloTalleres.
    r.coches = [];
    const res = useAlmacen
      .getState()
      .importar({ talleres: r.talleres, coches: r.coches }, "añadir");
    expect(res).toMatchObject({ talleresNuevos: 1, cochesAnadidos: 0 });
    expect(useAlmacen.getState().coches).toEqual([]);
  });
});
