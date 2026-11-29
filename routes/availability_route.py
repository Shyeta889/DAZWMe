import os

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from postgrest.exceptions import APIError
from pydantic import BaseModel, ConfigDict, StrictBool
from supabase import create_client
from supabase_auth.errors import AuthApiError

from services.availability import (
    create_availability,
    delete_availability,
    read_availability,
    update_availability,
)

router = APIRouter(prefix="/availability", tags=["Availability"])
bearer_auth = HTTPBearer(auto_error=False)


class AvailabilityCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    monday: StrictBool
    tuesday: StrictBool
    wednesday: StrictBool
    thursday: StrictBool
    friday: StrictBool
    saturday: StrictBool
    sunday: StrictBool


class AvailabilityUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    monday: StrictBool | None = None
    tuesday: StrictBool | None = None
    wednesday: StrictBool | None = None
    thursday: StrictBool | None = None
    friday: StrictBool | None = None
    saturday: StrictBool | None = None
    sunday: StrictBool | None = None


def get_availability_access(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_auth),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Sign in to manage availability.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY")
    if not url or not key:
        raise HTTPException(status_code=503, detail="Supabase settings are missing.")

    supabase = create_client(url, key)
    token = credentials.credentials

    try:
        user = supabase.auth.get_user(token).user
    except AuthApiError as exc:
        raise HTTPException(
            status_code=401,
            detail="The login token is invalid or expired.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    supabase.postgrest.auth(token)
    return supabase, user.id


def first_record(result):
    if not result.data:
        raise HTTPException(status_code=404, detail="No availability record found.")
    return result.data[0]


@router.get("/status")
def availability_status():
    return {"status": "Availability router is connected"}


@router.get("")
def get_availability(access=Depends(get_availability_access)):
    supabase, user_id = access
    return first_record(read_availability(supabase, user_id))


@router.post("", status_code=201)
def post_availability(body: AvailabilityCreate, access=Depends(get_availability_access)):
    supabase, user_id = access
    try:
        result = create_availability(supabase, user_id, body.model_dump())
    except APIError as exc:
        if exc.code == "23505":
            raise HTTPException(
                status_code=409,
                detail="Availability already exists. Use PATCH to change it.",
            ) from exc
        if exc.code == "23503":
            raise HTTPException(
                status_code=409,
                detail="Create the matching app_user record first.",
            ) from exc
        raise

    return first_record(result)


@router.patch("")
def patch_availability(body: AvailabilityUpdate, access=Depends(get_availability_access)):
    supabase, user_id = access
    days = body.model_dump(exclude_unset=True)
    if not days or any(value is None for value in days.values()):
        raise HTTPException(
            status_code=422,
            detail="Provide at least one weekday with a true or false value.",
        )

    return first_record(update_availability(supabase, user_id, days))


@router.delete("", status_code=204)
def remove_availability(access=Depends(get_availability_access)):
    supabase, user_id = access
    first_record(delete_availability(supabase, user_id))
    return Response(status_code=204)
