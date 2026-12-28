"""Configura a aplicação antes de importar qualquer módulo de teste."""
import os
from tempfile import TemporaryDirectory


def pytest_configure(config):
    config.biblioteca_tmp = TemporaryDirectory(prefix="biblioteca-testes-")
    os.environ.update({
        "DATABASE_URL": f"sqlite:///{config.biblioteca_tmp.name}/biblioteca.db",
        "JWT_SECRET": "segredo-exclusivo-dos-testes",
        "CREATE_INITIAL_ADMIN": "true",
        "INITIAL_ADMIN_EMAIL": "admin@test.example.com",
        "INITIAL_ADMIN_PASSWORD": "senha123",
        "CORS_ORIGINS": "http://localhost:3000",
    })


def pytest_unconfigure(config):
    from app.database import engine
    engine.dispose()
    config.biblioteca_tmp.cleanup()
