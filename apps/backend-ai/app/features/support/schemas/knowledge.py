from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


ArticleStatus = Literal["draft", "published", "archived"]


class ArticleCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    content: str = Field(min_length=1, max_length=30000)
    category: str | None = Field(default=None, max_length=100)

    @field_validator("title", "content", "category", mode="before")
    @classmethod
    def strip_text(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value


class ArticleUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    content: str | None = Field(default=None, min_length=1, max_length=30000)
    category: str | None = Field(default=None, max_length=100)

    @field_validator("title", "content", "category", mode="before")
    @classmethod
    def strip_text(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value

    @model_validator(mode="after")
    def require_update(self):
        if not self.model_fields_set:
            raise ValueError("At least one article field must be provided.")
        for field in ("title", "content"):
            if field in self.model_fields_set and not getattr(self, field):
                raise ValueError(f"{field.capitalize()} cannot be empty.")
        return self


class ArticleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    author_id: UUID | None = None
    title: str
    slug: str
    content: str
    category: str | None = None
    status: ArticleStatus
    created_at: datetime
    updated_at: datetime


class ArticleListResponse(BaseModel):
    items: list[ArticleResponse]
    total: int
    page: int
    page_size: int


class ArticleStatusUpdateResponse(BaseModel):
    id: UUID
    status: ArticleStatus
    updated_at: datetime


class PublicArticleResponse(BaseModel):
    id: UUID
    title: str
    slug: str
    content: str
    category: str | None = None
    updated_at: datetime



class KnowledgeIndexResponse(BaseModel):
    articles_scanned: int = Field(ge=0)
    articles_indexed: int = Field(ge=0)
    chunks_indexed: int = Field(ge=0)


class PublicArticleListResponse(BaseModel):
    items: list[PublicArticleResponse]
    total: int
    page: int
    page_size: int
