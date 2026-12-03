# Comprobador de precios

Herramienta web para dar la conformidad a facturas de suministradores de obra: compara cada línea de la factura con las **ofertas** y las **facturas anteriores** del mismo proveedor.

## Cómo funciona
1. **Alimentar la base de precios:** carga ofertas (PDF con texto) y facturas anteriores (PDF escaneado o foto) y guárdalas.
2. **Comprobar una factura nueva:** cada línea se compara con la oferta más reciente del artículo o, si no hay, con la última factura:
   - 🟢 Conforme (dentro de la tolerancia) · 🔴 Más caro · 🔵 Más barato · ⚪ Sin referencia · 🟡 Revisar lectura.
3. **Informe de conformidad:** texto listo para el correo y versión imprimible en PDF.

## Detalles
- Precio neto = precio × (1 − descuento).
- Emparejamiento por código de artículo (tolera confusiones típicas del OCR como O/0 o S/5) y, si no hay código, por descripción con las mismas medidas.
- Cada línea se valida con cantidad × precio × (1 − dto) = importe. Si no cuadra, se corrigen errores típicos del OCR o se marca para revisar.
- OCR en el navegador con [Tesseract.js](https://github.com/naptha/tesseract.js) (se descarga la primera vez) y lectura de PDF con [pdf.js](https://mozilla.github.io/pdf.js/) (incluido en `lib/`).
- **Privacidad:** los documentos y la base de precios se quedan en el navegador (IndexedDB). No se envía nada a ningún servidor. Haz copias de seguridad desde *Ajustes*.

## Uso
Publicado con GitHub Pages. No funciona abriendo `index.html` con doble clic (los navegadores bloquean los módulos en archivos locales); usa la dirección web.
