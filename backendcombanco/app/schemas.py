from datetime import date, datetime
from typing import Annotated
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator
from .models import Perfil, StatusExemplar, StatusEmprestimo, StatusReserva, StatusMulta


class LoginRequest(BaseModel):
    email: EmailStr
    senha: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UsuarioCreate(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    email: EmailStr
    senha: str = Field(min_length=6)
    perfil: Perfil = Perfil.LEITOR

    @field_validator("nome", "email", mode="before")
    @classmethod
    def limpar_campos(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def normalizar_email(cls, value: str) -> str:
        if len(value) > 180:
            raise ValueError("O e-mail deve ter no máximo 180 caracteres.")
        return value.lower()


class UsuarioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nome: str
    email: EmailStr
    perfil: Perfil
    ativo: bool


NomeCategoria = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]


class CategoriaCreate(BaseModel):
    nome: NomeCategoria


class CategoriaOut(CategoriaCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int


class DadosLivro(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    titulo: str = Field(min_length=1, max_length=200)
    autor: str = Field(min_length=1, max_length=180)
    ano_publicacao: int | None = Field(default=None, ge=1450, le=date.today().year + 1)


class LivroCreate(DadosLivro):
    isbn: str | None = Field(default=None, max_length=30)
    editora: str | None = Field(default=None, max_length=150)
    categoria_id: int


class CadastroLivro(DadosLivro):
    categoria: NomeCategoria
    quantidade: int = Field(ge=1, le=1000)


class LivroOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    titulo: str
    autor: str
    isbn: str | None = None
    editora: str | None = None
    ano_publicacao: int | None = None
    categoria_id: int
    categoria_nome: str | None = None
    quantidade: int = 0
    disponiveis: int = 0


class ExemplarCreate(BaseModel):
    tombo: str


class ExemplarOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    livro_id: int
    tombo: str
    status: StatusExemplar


class EmprestimoCreate(BaseModel):
    exemplar_id: int
    usuario_id: int | None = None


class EmprestimoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    usuario_id: int
    exemplar_id: int
    data_emprestimo: date
    data_prevista_devolucao: date
    data_devolucao: date | None
    status: StatusEmprestimo
    renovacoes: int


class ReservaCreate(BaseModel):
    livro_id: int


class ReservaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    usuario_id: int
    livro_id: int
    data_reserva: datetime
    status: StatusReserva


class MultaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    emprestimo_id: int
    valor: float
    status: StatusMulta
    data_criacao: datetime
