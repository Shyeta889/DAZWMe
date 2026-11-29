from fastapi import APIRouter

router = APIRouter(prefix="/availability", tags=["Availability"])


@router.get("/status")
def availability_status():
    return {"status": "Availability router is connected"}
