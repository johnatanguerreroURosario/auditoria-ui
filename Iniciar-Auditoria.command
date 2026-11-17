#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "=================================================="
echo "  Auditoria UI - Inicio rapido local"
echo "=================================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js no esta instalado en este equipo."
  echo "Descargalo gratis desde: https://nodejs.org (version LTS)"
  echo "Luego vuelve a abrir este archivo."
  read -r -p "Presiona Enter para salir..."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[1/3] Instalando dependencias por primera vez..."
  npm install
  echo ""
  echo "[2/3] Descargando navegador Chromium para Playwright..."
  npx playwright install chromium
fi

if [ ! -f "frontend/dist/index.html" ]; then
  echo "[3/3] Compilando interfaz web..."
  npm run build:frontend
fi

echo ""
echo "Iniciando servidor en http://localhost:3001 ..."
echo "(No cierres esta ventana mientras uses la herramienta)"
echo ""

if command -v open >/dev/null 2>&1; then
  (sleep 3 && open "http://localhost:3001") &
elif command -v xdg-open >/dev/null 2>&1; then
  (sleep 3 && xdg-open "http://localhost:3001") &
fi

npm start
