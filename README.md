# Proyect. Catálogo — Elody Essência

Catálogo web. El HTML existente se conserva intacto. Esta rama incorpora control de desarrollo, sin despliegue.

## Flujo de trabajo
1. Leer [.specify/memory/constitution.md](.specify/memory/constitution.md) y [el informe maestro](docs/INFORME_MAESTRO.md).
2. Especificar, planificar, desglosar tareas, implementar y validar. La primera especificación está en [specs/001-control-visual](specs/001-control-visual).
3. Las plantillas de `.specify/templates` proceden de [GitHub Spec Kit v1.5.1](https://github.com/github/spec-kit/tree/v1.5.1), con su [licencia](.specify/LICENSE.spec-kit). La skill propia `$catalogo-desarrollo` aplica las reglas del catálogo.
4. La integración oficial Codex v1.5.1 se generó y verificó en GitHub Actions y se incorporó a esta rama. Las nueve skills `speckit-*` están en `.agents/skills/`. Para regenerar en una carpeta vacía, con uv instalado y conexión a GitHub:
   ```bash
   bash scripts/bootstrap-spec-kit.sh .spec-kit-generated
   ```
   El script no cambia index.html. La salida se revisa antes de actualizar la integración de la rama, conservando la constitución y los documentos. Los scripts oficiales utilizan Bash; en Windows usar Git Bash o WSL. No ejecutar tareas sobre main.
5. Pruebas visuales locales:
   ```bash
   python -m venv .venv
   # Con el entorno virtual activado:
   python -m pip install -r tests/visual/requirements.txt
   python -m playwright install chromium
   python tests/visual/run.py --mode capture
   ```
   Revisar `.visual-output/current/` y el reporte JSON. Solo después de aprobación humana, copiar las referencias PNG al directorio `tests/visual/baselines/` crear `tests/visual/baselines/APPROVED.md` con fecha, commit, entorno y quién las aprobó, y registrarlo en el informe; usar el mismo SO, Chromium, fuentes y configuración. No copiar referencias solo para que pase la prueba.
   ```bash
   python tests/visual/run.py --mode compare
   ```

CI ejecuta estas comprobaciones en una rama de prueba y conserva capturas sintéticas temporalmente. No usa Supabase ni WhatsApp. El modo compare falla si faltan referencias. Cuando no existan referencias aprobadas se utilizará capture explícitamente, sin considerarlo una comparación.
