
from pydantic import BaseModel, Field


class CategoryRequest(BaseModel):
    description: str = Field(
        ...,
        min_length=1,
        description="Transaction description to classify"
    )


class CategoryResponse(BaseModel):
    category: str
    confidence: float
    probabilities: dict[str, float]


