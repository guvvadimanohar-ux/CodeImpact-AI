from typing import Literal

from pydantic import BaseModel, Field


class AnalysisRequest(BaseModel):
    repository_id: str = Field(min_length=1, max_length=128)
    function_id: str = Field(min_length=1, max_length=4096)
    before_code: str | None = Field(default=None, max_length=2000000)
    after_code: str = Field(min_length=1, max_length=50000)
    include_ai: bool = False


class AdditionRequest(BaseModel):
    repository_id: str = Field(min_length=1, max_length=128)
    file: str = Field(min_length=1, max_length=1024)
    after_code: str = Field(min_length=1, max_length=50000)


class ExplainRequest(BaseModel):
    allow_external_ai: bool = False


class Explanation(BaseModel):
    node_id: str
    explanation: str = Field(max_length=1200)
    possible_failure: str = Field(max_length=1200)
    suggested_validation: str = Field(max_length=1200)


class ChecklistItem(BaseModel):
    title: str = Field(max_length=300)
    reason: str = Field(max_length=1200)
    priority: Literal["high", "medium", "low"]
    related_node_id: str


class AIExplanation(BaseModel):
    summary: str = Field(max_length=1600)
    explanations: list[Explanation] = Field(max_length=8)
    checklist: list[ChecklistItem] = Field(max_length=8)


class AssistantMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1600)


class AssistantRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1200)
    analysis_id: str | None = Field(default=None, max_length=128)
    history: list[AssistantMessage] = Field(default_factory=list, max_length=6)
    allow_external_ai: bool = False
