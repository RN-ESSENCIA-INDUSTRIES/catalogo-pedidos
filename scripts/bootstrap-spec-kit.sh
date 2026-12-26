#!/usr/bin/env bash
# Genera la integración oficial en una carpeta vacía, sin modificar el catálogo.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target="${1:-}"
[[ -n "$target" ]] || { echo "Uso: bash scripts/bootstrap-spec-kit.sh DIRECTORIO_NUEVO" >&2; exit 2; }
mkdir -p "$target"
target="$(cd "$target" && pwd)"
[[ "$target" != "$root" ]] || { echo 'No inicializar sobre el catálogo.' >&2; exit 2; }
[[ -z "$(ls -A "$target")" ]] || { echo 'El directorio debe estar vacío.' >&2; exit 2; }
command -v uv >/dev/null || { echo 'Instala uv en tu entorno de desarrollo.' >&2; exit 2; }
version="v1.5.1"
cd "$target"
uvx --from "git+https://github.com/github/spec-kit.git@$version" specify init --here --integration codex --script sh --ignore-agent-tools
test -f .agents/skills/speckit-specify/SKILL.md
test -f .agents/skills/speckit-plan/SKILL.md
test -f .agents/skills/speckit-tasks/SKILL.md
# Conservar la constitución del catálogo en la integración generada.
cp "$root/.specify/memory/constitution.md" .specify/memory/constitution.md
echo "Spec Kit oficial $version inicializado en entorno aislado: $target"
