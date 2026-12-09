# Instrucciones para Claude Code

Lee y sigue [AGENTS.md](AGENTS.md) (reglas del proyecto).

## Reparto de modelos (decisión de santiago)

- **Líder: Opus** (`.claude/settings.json`). Planifica, reparte el trabajo y cuida la calidad: revisa cada cambio, ejecuta las comprobaciones y decide. Solo escribe código él mismo si el implementador se queda dando vueltas.
- **Explorar o leer código: Haiku**, con el subagente `explorador` (`.claude/agents/explorador.md`).
- **Implementar o escribir código: Sonnet**, con el subagente `implementador` (`.claude/agents/implementador.md`).
