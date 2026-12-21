
from fastapi import APIRouter, HTTPException

from app.schemas.category import CategoryRequest, CategoryResponse
from app.services.category_service import predict_category

router = APIRouter(tags=["Category"])


@router.post(
    "/classify-category",
    response_model=CategoryResponse
)
def classify_category(request: CategoryRequest):
    try:
        result = predict_category(request.description)
        return result

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail="Category classification failed."
        ) from error
