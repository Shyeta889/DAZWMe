from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from postgrest.exceptions import APIError

from routes.availability_route import get_availability_access
from services.hobby import (
    list_hobbies,
    list_saved_hobbies,
    remove_saved_hobby,
    save_hobby,
)

router = APIRouter(prefix="/hobbies", tags=["Hobbies"])


@router.get("")
def get_hobbies(
    category_id: UUID | None = None,
    access=Depends(get_availability_access),
):
    supabase, _ = access
    return list_hobbies(supabase, category_id)


@router.get("/saved")
def get_saved_hobbies(access=Depends(get_availability_access)):
    supabase, user_id = access
    return list_saved_hobbies(supabase, user_id)


@router.post("/saved/{hobby_id}", status_code=201)
def post_saved_hobby(hobby_id: UUID, access=Depends(get_availability_access)):
    supabase, user_id = access

    try:
        return save_hobby(supabase, user_id, hobby_id)
    except APIError as exc:
        if exc.code == "23505":
            raise HTTPException(409, "This hobby is already saved.") from exc
        if exc.code == "42501":
            raise HTTPException(403, "You cannot save this hobby.") from exc
        if exc.code == "23503":
            raise HTTPException(409, "A matching user or hobby record is missing.") from exc
        raise


@router.delete("/saved/{hobby_id}", status_code=204)
def delete_saved_hobby(hobby_id: UUID, access=Depends(get_availability_access)):
    supabase, user_id = access

    if not remove_saved_hobby(supabase, user_id, hobby_id):
        raise HTTPException(404, "Saved hobby not found.")

    return Response(status_code=204)
