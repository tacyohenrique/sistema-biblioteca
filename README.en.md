# Library management — Novaris Tech

[Português](README.md) · **English**

Academic application for managing users, books, copies, loans, renewals and returns. The current release runs Nginx and FastAPI in one application image and container per pod. Kubernetes replicas share a persistent PostgreSQL database.

## Team and tracking

| Member | Responsibility |
| --- | --- |
| Tacyo Henrique | DevOps and Trello coordination |
| Pedro Paulo | Development |
| Gabriel Alves | Requirements and validation |
| Kerolyn | DevSecOps |
| Nicolly | Scrum Master and Product Owner |

[Working board](https://trello.com/b/tseoOgOv/biblioteca-novaris-tech) · [SPRINT.md](SPRINT.md) · [Plan](tasks/plan.md) · [Technical status](docs/devops/STATUS.md)

Develop on `develop`, run checks and open a PR to `main`. The current target is `tacyohenrique/sistema-biblioteca`. Changes from the previous repository require explicit integration.

## Unified image

The root Dockerfile is used by Compose, CI and Kubernetes. Nginx listens on 8080 and forwards `/api/` to FastAPI at `127.0.0.1:8000` within the same container. Configuration lives in `docker/`. Separate Dockerfiles and `app/start.sh` are legacy files.

- UI: `/`
- Health: `/api/health`
- Version: `/api/version` using `APP_VERSION`
- API documentation: `/api/docs`

Record both the image tag and API version when collecting evidence.

## Local Kubernetes

Run Docker Desktop with Kubernetes enabled, use the `docker-desktop` context and install `kubectl` and Python 3. Provision only the `biblioteca` namespace.

```bash
python3 scripts/devops/bootstrap.py
kubectl --context docker-desktop -n biblioteca port-forward service/biblioteca 18080:80
```

Visit http://localhost:18080. Keep port forwarding active and restart it if the selected pod is replaced.

Bootstrap generates random credentials in a Secret or preserves an existing Secret. It provisions PostgreSQL and initializes the schema and administrator in a Job before starting two replicas. This lab has no automatic migration from SQLite or previous containers.

The initial lab administrator is `admin@biblioteca.example.com`. Retrieve the password locally from the `INITIAL_ADMIN_PASSWORD` key using `kubectl get secret` and base64 decoding. Keep it out of screenshots, cards and version control. Base64 provides no encryption.

See [Kubernetes instructions](k8s/README.md) for lab limitations, scaling and rollback.

## Single local instance with Compose

```bash
docker compose -f backendcombanco/docker-compose.yml up -d --build
```

Visit http://localhost:18081. The default named volume with SQLite supports one instance. Configure `BIBLIOTECA_DATABASE_URL` for another database. Automatic administrator creation is disabled by default. Use a local file for initialization variables. Separate SQLite databases per pod cannot simulate shared storage.

The optional `backendcombanco/.env.unificada` is relative to Compose. Keep credentials out of Git. Stop with `docker compose -f backendcombanco/docker-compose.yml down` without `-v` to keep the volume.

## Tests

Use Python 3.12 and Node.js 24 as in CI.

```bash
python3 -m venv backendcombanco/.venv
source backendcombanco/.venv/bin/activate
npm run setup
npm test
```

Activate the Python environment and run scripts at the root, for example `npm run test:frontend:smoke` and `npm run test:backend:sanity`. Replace the final term as needed.

| Group | Frontend | Backend |
| --- | --- | --- |
| smoke | Title initials | Health and version |
| sanity | Book normalization | Administrator profile |
| regression | Reader session | Library workflows and permissions |

Three frontend tests and six backend tests cover reader sessions, login and profile loading. In the lab, validate synthetic data across replicas, including books, copies, loans, renewals and returns:

```bash
python3 scripts/devops/verify_runtime.py
# Acrescenta escala 2→4→2 e exclusão de um único Pod para comprovar recuperação:
python3 scripts/devops/verify_runtime.py --exercise
```

Fixtures remain in the lab database. Only sanitized results go to `docs/devops/evidencias/`. Never run this in production. The check restores two replicas even if the four-replica test fails.

## CI and publication

The [workflow](.github/workflows/ci-cd.yml) tests both applications and builds the root Dockerfile. New `v*` tags publish to `ghcr.io/tacyohenrique/biblioteca` with the tag version. Branches and PRs validate without publishing. Keep previous tags intact and pin deployment manifests by digest.

The October 29 code from the earlier repository retains attribution. Compose and CI use the unified image. Date and time API results belong to a separate project.

## Coursework

Activity 1 covers the unified application, published image, two-replica deployment, service and functional validation. Activity 2 covers scaling, recovery, versioning, updates and rollback. Confirm product owner acceptance, both ZIP files and submission separately before closing the cards.

[Public Trello board](https://trello.com/b/xEWQ6iko)
