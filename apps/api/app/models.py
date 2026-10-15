"""Modelos SQLAlchemy que reflejan `db/init/01_schema.sql` (la API solo lee)."""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from sqlalchemy import Boolean, Date, Float, ForeignKeyConstraint, Numeric, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Comercio(Base):
    __tablename__ = "comercios"

    id_comercio: Mapped[str] = mapped_column(Text, primary_key=True)
    id_bandera: Mapped[str] = mapped_column(Text, primary_key=True)
    razon_social: Mapped[str | None] = mapped_column(Text)
    bandera: Mapped[str | None] = mapped_column(Text)
    url: Mapped[str | None] = mapped_column(Text)  # sitio oficial de la bandera (SEPA)


class Sucursal(Base):
    __tablename__ = "sucursales"
    __table_args__ = (
        ForeignKeyConstraint(
            ["id_comercio", "id_bandera"], ["comercios.id_comercio", "comercios.id_bandera"]
        ),
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    id_comercio: Mapped[str] = mapped_column(Text)
    id_bandera: Mapped[str] = mapped_column(Text)
    nombre: Mapped[str | None] = mapped_column(Text)
    tipo: Mapped[str | None] = mapped_column(Text)
    provincia: Mapped[str | None] = mapped_column(Text)
    localidad: Mapped[str | None] = mapped_column(Text)
    direccion: Mapped[str | None] = mapped_column(Text)
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)


class Producto(Base):
    __tablename__ = "productos"

    ean: Mapped[str] = mapped_column(Text, primary_key=True)
    descripcion: Mapped[str] = mapped_column(Text)
    marca: Mapped[str | None] = mapped_column(Text)
    presentacion: Mapped[str | None] = mapped_column(Text)
    ean_valido: Mapped[bool | None] = mapped_column(Boolean)


class Precio(Base):
    """Tabla particionada por `fecha` (RANGE); para leer se comporta como una tabla común."""

    __tablename__ = "precios"

    fecha: Mapped[date] = mapped_column(Date, primary_key=True)
    ean: Mapped[str] = mapped_column(Text, primary_key=True)
    sucursal_id: Mapped[str] = mapped_column(Text, primary_key=True)
    precio_lista: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    precio_promo1: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    promo1_desc: Mapped[str | None] = mapped_column(Text)
    precio_promo2: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    promo2_desc: Mapped[str | None] = mapped_column(Text)
