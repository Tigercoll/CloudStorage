FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app/backend

COPY backend/pyproject.toml ./pyproject.toml
COPY backend/alembic.ini ./alembic.ini
COPY backend/alembic ./alembic
COPY backend/app ./app

RUN pip install --upgrade pip && pip install .

FROM base AS backend

EXPOSE 8000

FROM base AS worker

RUN set -eux; \
    find /etc/apt -type f \( -name '*.list' -o -name '*.sources' \) -exec sed -i 's|http://deb.debian.org|https://deb.debian.org|g' {} +; \
    install_libreoffice() { \
        for attempt in 1 2 3; do \
            apt-get update && apt-get install -y --no-install-recommends --fix-missing \
                libreoffice-core \
                libreoffice-writer \
                libreoffice-calc \
                libreoffice-impress && return 0; \
            if [ "$attempt" -eq 3 ]; then \
                return 1; \
            fi; \
            echo "LibreOffice install failed on attempt ${attempt}, retrying..." >&2; \
            rm -rf /var/lib/apt/lists/*; \
            sleep 15; \
        done; \
    }; \
    install_libreoffice; \
    apt-get clean; \
    rm -rf /var/lib/apt/lists/*
