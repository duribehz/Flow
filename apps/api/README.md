```
bun install
bun run dev
```

```
open http://localhost:3000
```

Set `PORT` to use a different port. Production platforms can provide this
environment variable automatically.

## Local database

Start the local PostgreSQL service and apply migrations:

```sh
docker compose up -d --wait
bun run db:migrate
```
