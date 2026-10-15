from decimal import Decimal as D

from app.csv_lista import ItemEntrada
from app.resolucion import UMBRAL_CANDIDATO, UMBRAL_RESUELTO, Candidato, resolver_entradas


def e(ean=None, q=None, cant=1):
    return ItemEntrada(ean=ean, q=q, cantidad=D(str(cant)))


class Fakes:
    """Dobles de las dos consultas a la DB; registran con qué se los llamó."""

    def __init__(self, productos=None, candidatos=None):
        self.productos = productos or {}
        self.candidatos = candidatos or {}
        self.llamadas_texto = []

    def por_ean(self, eans):
        return {x: self.productos[x] for x in eans if x in self.productos}

    def por_texto(self, textos):
        self.llamadas_texto.append(list(textos))
        return {t: self.candidatos[t] for t in textos if t in self.candidatos}


def correr(entradas, fakes):
    return resolver_entradas(entradas, fakes.por_ean, fakes.por_texto)


def test_ean_existente_se_resuelve_sin_buscar_texto():
    f = Fakes(productos={"111": "Leche"})
    r = correr([e(ean="111", cant=2)], f)
    assert [(i.ean, i.cantidad) for i in r.resueltos] == [("111", D(2))]
    assert f.llamadas_texto == []


def test_ean_inexistente_sin_descripcion_es_no_encontrado():
    r = correr([e(ean="999", cant=3)], Fakes())
    assert r.no_encontrados == [{"ean": "999", "q": None, "cantidad": 3}]
    assert r.resueltos == [] and r.ambiguos == []


def test_ean_inexistente_con_descripcion_cae_a_buscar_por_texto():
    f = Fakes(candidatos={"leche entera": [Candidato("111", "Leche entera", 0.9)]})
    r = correr([e(ean="999", q="Leche  de la Entera")], f)
    assert [i.ean for i in r.resueltos] == ["111"]
    assert f.llamadas_texto == [["leche entera"]]  # normalizado (minúsculas, espacios colapsados)


def test_umbrales_resuelto_ambiguo_y_no_encontrado():
    cands = {
        "bueno": [Candidato("1", "A", UMBRAL_RESUELTO)],                         # justo en el umbral -> resuelto
        "dudoso": [
            Candidato("2", "B", UMBRAL_RESUELTO - 0.01), Candidato("3", "C", 0.5),
            Candidato("4", "D", UMBRAL_CANDIDATO), Candidato("5", "E", UMBRAL_CANDIDATO),
        ],
        "ruido": [Candidato("6", "F", UMBRAL_CANDIDATO - 0.01)],                 # por debajo del piso de candidatos
    }
    r = correr([e(q="bueno"), e(q="dudoso", cant=2), e(q="ruido"), e(q="inexistente")], Fakes(candidatos=cands))
    assert [i.ean for i in r.resueltos] == ["1"]
    assert r.ambiguos == [
        {"q": "dudoso", "cantidad": 2, "candidatos": [{"ean": "2", "descripcion": "B"}, {"ean": "3", "descripcion": "C"}, {"ean": "4", "descripcion": "D"}]}
    ]
    assert [(n["q"], n["ean"]) for n in r.no_encontrados] == [("ruido", None), ("inexistente", None)]


def test_repetidos_suman_cantidades():
    f = Fakes(productos={"111": "Leche"}, candidatos={"leche": [Candidato("111", "Leche", 1.0)], "dudoso": [Candidato("9", "X", 0.5)]})
    r = correr([e(ean="111", cant=1), e(q="Leche", cant=2), e(ean="111", cant=0.5), e(q="dudoso"), e(q="DUDOSO", cant=2)], f)
    assert [(i.ean, i.cantidad) for i in r.resueltos] == [("111", D("3.5"))]
    assert r.ambiguos[0]["cantidad"] == 3
    assert len(r.ambiguos) == 1


def test_orden_de_aparicion_y_q_muy_corto():
    f = Fakes(productos={"1": "A", "2": "B"})
    r = correr([e(ean="2"), e(ean="1"), e(q="x")], f)
    assert [i.ean for i in r.resueltos] == ["2", "1"]
    assert r.no_encontrados[0]["q"] == "x"
    assert f.llamadas_texto == []  # 1 carácter: ni se consulta


def test_salida_serializable_con_cantidades_enteras():
    r = correr([e(ean="1", cant=2), e(ean="2", cant=1.5)], Fakes(productos={"1": "A", "2": "B"}))
    assert [x["cantidad"] for x in r.salida()["resueltos"]] == [2, 1.5]


def test_normalizar_consulta():
    from app.busqueda import normalizar_consulta

    assert normalizar_consulta("  Azúcar   LEDESMA ") == "azucar ledesma"
    assert normalizar_consulta("Dulce de Leche la serenisima") == "dulce leche serenisima"
    assert normalizar_consulta("nada de nada") == "nada"                 # sin vacías ni repetidas
    assert normalizar_consulta("Leche SIN lactosa") == "leche sin lactosa"  # «sin» se conserva
    assert normalizar_consulta("de la") == "de la"                          # todo vacío: queda como está
    assert normalizar_consulta("PIÑA en almíbar") == "pina almibar"
