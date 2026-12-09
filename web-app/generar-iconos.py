# =============================================================================
# GENERADOR DE ICONOS
# -----------------------------------------------------------------------------
# Dibuja el icono de la app (cuadrado azul con una lista blanca y una marca
# de "hecho") y crea todos los tamaños:
#   - Iconos de la web app para la pantalla de inicio (iPhone y Android).
#   - Favicon (icono de la pestaña del navegador) y assets/icon.png.
#
# Solo hace falta ejecutarlo si cambia el icono:
#     pip install pillow
#     python3 web-app/generar-iconos.py
# =============================================================================

# Path facilita trabajar con rutas de archivos.
from pathlib import Path

# Image crea imágenes e ImageDraw dibuja en ellas.
from PIL import Image, ImageDraw

# Carpeta raíz del proyecto.
RAIZ = Path(__file__).resolve().parent.parent
# Carpeta de los iconos de la web app.
SALIDA = RAIZ / "web-app/iconos"
# Carpeta de recursos de la app.
ASSETS = RAIZ / "assets"
# Colores: azul de la marca y blanco.
AZUL = (22, 103, 201)
BLANCO = (255, 255, 255)
# Tamaño de trabajo (se dibuja grande y se reduce, para que quede nítido).
LADO = 1024


def dibujar(margen_seguro: float = 0.0, redondeado: bool = True) -> Image.Image:
    """Dibuja el icono a 1024 px. margen_seguro encoge el dibujo (iconos recortables de Android)."""
    # Lienzo transparente.
    imagen = Image.new("RGBA", (LADO, LADO), (0, 0, 0, 0))
    lapiz = ImageDraw.Draw(imagen)
    # Fondo azul (redondeado o cuadrado entero).
    if redondeado:
        lapiz.rounded_rectangle((0, 0, LADO - 1, LADO - 1), radius=int(LADO * 0.22), fill=AZUL)
    else:
        lapiz.rectangle((0, 0, LADO, LADO), fill=AZUL)
    # Escala del dibujo interior.
    escala = 1 - margen_seguro * 2
    # Convierte coordenadas del dibujo (0-1) a píxeles, centradas.
    def p(x: float, y: float) -> tuple[int, int]:
        return (int(LADO * (0.5 + (x - 0.5) * escala)), int(LADO * (0.5 + (y - 0.5) * escala)))
    # Grosor de las líneas.
    grosor = int(LADO * 0.075 * escala)
    # Tres renglones de la lista (como la hoja).
    for y in (0.30, 0.50, 0.70):
        # Punto del renglón.
        x0, y0 = p(0.24, y)
        lapiz.ellipse((x0 - grosor * 0.6, y0 - grosor * 0.6, x0 + grosor * 0.6, y0 + grosor * 0.6), fill=BLANCO)
        # Línea del renglón (la última más corta para dejar sitio a la marca).
        fin = 0.78 if y < 0.7 else 0.48
        lapiz.line((p(0.36, y), p(fin, y)), fill=BLANCO, width=grosor)
    # Marca de "hecho" abajo a la derecha.
    lapiz.line((p(0.56, 0.70), p(0.64, 0.78), p(0.80, 0.60)), fill=BLANCO, width=grosor, joint="curve")
    # Resultado.
    return imagen


def guardar(imagen: Image.Image, ruta: Path, lado: int, fondo: bool = False) -> None:
    """Reduce y guarda. Con fondo=True quita la transparencia (iPhone no la admite)."""
    # Carpeta.
    ruta.parent.mkdir(parents=True, exist_ok=True)
    # Reducción de calidad.
    pequena = imagen.resize((lado, lado), Image.LANCZOS)
    # Sin transparencia: pegamos sobre azul.
    if fondo:
        base = Image.new("RGB", (lado, lado), AZUL)
        base.paste(pequena, mask=pequena.split()[3])
        pequena = base
    # Guardamos.
    pequena.save(ruta, optimize=True)


# Icono normal (redondeado) y cuadrado entero (para iPhone y Android, que recortan solos).
normal = dibujar()
cuadrado = dibujar(redondeado=False)
recortable = dibujar(margen_seguro=0.12, redondeado=False)
# Web app.
guardar(normal, SALIDA / "icono-192.png", 192)
guardar(normal, SALIDA / "icono-512.png", 512)
guardar(recortable, SALIDA / "icono-maskable-512.png", 512, fondo=True)
guardar(cuadrado, SALIDA / "apple-touch-icon.png", 180, fondo=True)
# App y navegador.
guardar(cuadrado, ASSETS / "icon.png", 1024, fondo=True)
guardar(normal, ASSETS / "favicon.png", 48)
print("Iconos generados.")
