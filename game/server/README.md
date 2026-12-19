# Replay service

The leaderboard and shared links use a same-origin API. Run the server and client from the same revision. The simulation in the server must understand the rules the game records.

## Development

From `game/`, `bun run dev` and `bun run preview` include the API. By default they share the SQLite file `~/.local/share/wootsgame/runs.sqlite`. Set `WOOT_DB` to an absolute path for another database, or `:memory:` for a disposable board. A link pointing at localhost only works on that computer.

## Hosting

Keep the existing static server for `dist/`. Start `bun run api` from `game/` with Bun 1.4.5. The standalone service uses only the Bun runtime, `server/` and `src/simulation/`. It listens on `127.0.0.1:5185` by default. Set `HOST` and `PORT` to change the listener. Keep it private behind the same HTTPS origin as the game.

Set `WOOT_DB` to a persistent path outside the site root and release directories. The service needs write access to the parent directory for SQLite's WAL and shared memory files. Use SQLite's online backup facility for live backups. Keep this database across game releases or old links will stop working.

For nginx on the same host, place this location ahead of the static fallback. In a separate nginx container use the service's private network name in place of loopback. Apply a per-client rate limit to submissions at the public proxy.

```nginx
location /api/ {
    client_max_body_size 4m;
    proxy_pass http://127.0.0.1:5185;
    proxy_read_timeout 20s;
    add_header Cache-Control "no-store" always;
}
```

Check `GET /api/leaderboard/speedrun` for JSON (an empty board returns `[]`). A static deployment without the API still supports local play, saved recordings and copying result text.

## Storage and fairness

- `POST /api/replays` takes a JSON object with `replay` and an optional `name`. Omit the name to create an unlisted link. Supplying a name makes the score and replay public. Each response contains the replay ID.
- A worker runs the submitted controls through the game simulation before insertion. It checks the fixed course seed, version, clock, splits and final result. There are at most two simultaneous submissions per process. A busy service returns HTTP 429.
- `GET /api/leaderboard/{mode}` lists the fastest 50 distinct public runs per rules version for `speedrun`, `practice` (wheat), `bus` or `bangkok`. A connected run belongs to the speedrun board. The other boards use standalone practice finishes.
- `GET /api/replays/{id}` returns the verified recording. An archived score can remain listed after its replay is removed by setting its replay column to NULL. Its link then returns HTTP 410.
- A name is a display label. There are no accounts or proof that a particular human drove the run. Verification checks what the commands achieved. Anyone with an unlisted URL can watch or forward it.
