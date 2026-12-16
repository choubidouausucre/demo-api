# demo-api

API Express du projet fil rouge CI/CD (Charles Le Vern & Hamza Messaoudi).

- `GET /health` : état du service
- `GET /api/hello` : message et version (`APP_VERSION`)

Lancement local : `docker compose up --build`, puis `curl http://localhost:3000/api/hello`.
