# Scripts

Start and stop the app in Docker. Run from anywhere; the scripts work from the project root.

- `start.sh` (Mac, Linux) / `start.ps1` (Windows) - builds the `pm-app` image and runs it detached on http://localhost:8000 (published on 127.0.0.1 only, so it is not reachable from the network), with `.env` as environment and the `pm-data` volume at `/app/data`. Replaces a running container
- `stop.sh` / `stop.ps1` - removes the `pm-app` container (the `pm-data` volume is kept)
