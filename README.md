# TV Sang

Lanzador ligero para Samsung Tizen (probado como objetivo: UN50TU6900F, Tizen 5.5).

- Pestañas: **Favoritos**, **Todas las apps** (lista las instaladas con su ID) y **Web**.
- Edita `js/apps.js` para cambiar favoritos y enlaces.
- Navegación con flechas, OK y Atrás.

## Instalar
1. Activa el modo desarrollador en el TV (Apps → 12345) con la IP de tu PC.
2. En Tizen Studio: *File → Import → Tizen → Tizen Project*, selecciona esta carpeta.
3. Crea un certificado Samsung (Certificate Manager) y conecta el TV (`sdb connect IP_TV`).
4. Clic derecho en el proyecto → *Run As → Tizen Web Application*.

Nota: no acelera el firmware de Samsung; es una pantalla propia, ligera, para abrir apps rápido.
