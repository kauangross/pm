# Kanban Studio frontend

## Run

The frontend calls the backend at relative `/api` URLs and `npm run dev` has no proxy, so run the whole app through Docker from the project root:

```bash
scripts/start.sh   # http://localhost:8000
```

## Tests

```bash
npm run test:unit
npm run test:e2e   # builds and runs its own Docker container on port 8001
```
