# Parallax Solar — versión HTML/CSS/JS plano

Versión vanilla del hero (sin React, sin Vite, sin build step).
Se puede abrir con **Live Server** de VS Code o cualquier servidor estático.

## Estructura

- `index.html` — markup del hero
- `styles.css` — estilos (palette día/noche, layers, toggle)
- `script.js` — GSAP + parallax mouse + scroll + toggle + chroma key
- `assets/` — PNGs (fondo y casa, día y noche)

## Cómo abrirlo

1. Abrir esta carpeta en VS Code
2. Click derecho en `index.html` → **Open with Live Server**

> No abrir el `index.html` con doble click (file://) — el chroma key necesita
> servir las imágenes desde un servidor por CORS.

## Dependencias

GSAP + ScrollTrigger se cargan desde CDN (jsdelivr), no hace falta instalar nada.
