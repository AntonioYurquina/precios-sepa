# PreciosYa: atajos de operación y desarrollo. `make` (sin argumentos) lista los targets.
# Los targets con ## en la línea del nombre aparecen en la ayuda.

SHELL := /bin/bash
.DEFAULT_GOAL := help

COMPOSE ?= docker compose
# Intérprete de los venvs de cada app (creados por `make setup`).
VENV_PY := .venv/bin/python

# Variables opcionales de la línea de comandos:
#   ARGS  argumentos extra para el ETL o pytest     (make etl ARGS="--batch 10000")
#   ZIP   ZIP a inspeccionar (default: el último de data/)
#   S     servicio para los logs                    (make logs S=api)
#   SQL   consulta para psql                        (make psql SQL="select count(*) from precios")
#   YES=1 salta la confirmación de reset-db
ARGS ?=
S ?=
YES ?=
ZIP ?= $(lastword $(sort $(wildcard data/*.zip)))
SQL ?=
export SQL

.PHONY: help setup up down logs reset-db etl inspect web test-etl test-api test-web test token psql

help: ## Muestra esta ayuda
	@echo "PreciosYa - targets disponibles:"
	@awk -F':.*## ' '/^[a-zA-Z0-9_-]+:.*## /{printf "  make %-10s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# --- Docker (db + api) -----------------------------------------------------------------

up: ## Levanta db + api (reconstruye la imagen de la API y espera a que estén sanas)
	@scripts/requiere.sh docker
	$(COMPOSE) up -d --build --wait --wait-timeout 180 db api
	@echo "Listo: http://127.0.0.1:8000/health   (logs: make logs)"

down: ## Baja los contenedores (conserva los volúmenes con la base y los ZIPs)
	@scripts/requiere.sh docker
	$(COMPOSE) down

logs: ## Sigue los logs (todos, o uno: make logs S=api)
	@scripts/requiere.sh docker
	$(COMPOSE) logs -f --tail=100 $(S)

reset-db: ## BORRA los volúmenes (toda la base y los ZIPs); pide confirmación (YES=1 la saltea)
	@scripts/requiere.sh docker
	@if [ "$(YES)" != "1" ]; then \
	  echo "Esto baja el stack y BORRA los volúmenes pgdata (toda la base) y sepa-data (ZIPs descargados)."; \
	  read -r -p "Escribí 'borrar' para continuar: " r; \
	  [ "$$r" = "borrar" ] || { echo "Cancelado."; exit 1; }; \
	fi
	$(COMPOSE) down -v
	@echo "Hecho. Para empezar de nuevo: make up && make etl"

psql: ## Abre psql en la base (o una consulta suelta: make psql SQL="select 1")
	@scripts/requiere.sh docker
	$(COMPOSE) exec -e "SQL=$$SQL" db sh -c 'if [ -n "$$SQL" ]; then exec psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" -c "$$SQL"; else exec psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"; fi'

# --- ETL y web (desarrollo local) ------------------------------------------------------

setup: ## Crea los venvs de apps/etl y apps/api e instala dependencias (Python y Node)
	@scripts/setup.sh

etl: ## Corre el ETL desde tu máquina: descarga el ZIP más reciente y lo carga (necesita db arriba)
	@scripts/requiere.sh venv etl
	apps/etl/$(VENV_PY) -m sepa_etl.cli run $(ARGS)

inspect: ## Muestra columnas, delimitador y encoding de un ZIP (ZIP=ruta, default el último de data/)
	@scripts/requiere.sh venv etl
	@test -n "$(ZIP)" || { echo "Error: no hay ZIPs en data/. Descargá uno con:  make etl" >&2; exit 1; }
	apps/etl/$(VENV_PY) -m sepa_etl.cli inspect "$(ZIP)" --max-cadenas 3 $(ARGS)

web: ## Levanta el dev server de la web (http://localhost:5173)
	@scripts/requiere.sh npm
	npm run dev -w apps/web

# --- Tests -----------------------------------------------------------------------------

test-etl: ## Tests del ETL (los de base crean y borran su propia base temporal)
	@scripts/requiere.sh venv etl
	cd apps/etl && $(VENV_PY) -m pytest -rs $(ARGS)

test-api: ## Tests de la API (crea la base sepa_test en el contenedor db si hace falta)
	@scripts/requiere.sh venv api
	@scripts/crear-db-test.sh
	cd apps/api && $(VENV_PY) -m pytest -rs $(ARGS)

test-web: ## Tests de packages/shared + typecheck y build de la web
	@scripts/requiere.sh npm
	npm test -w packages/shared
	npm run typecheck -w packages/shared
	npm run typecheck -w apps/web
	npm run build -w apps/web

test: test-etl test-api test-web ## Corre todos los tests (ETL, API y web)

# --- Utilidades ------------------------------------------------------------------------

token: ## Imprime un token aleatorio para ADMIN_TOKEN (no lo guarda en ningún archivo)
	@scripts/token.sh
