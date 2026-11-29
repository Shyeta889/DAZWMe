from datetime import datetime, timezone


def list_hobbies(supabase, category_id=None):
    query = supabase.table("hobby").select(
        "hobby_id,hobby_cat_id,hobby_name,hobby_desc"
    )

    if category_id is not None:
        query = query.eq("hobby_cat_id", str(category_id))

    return query.order("hobby_name").execute().data


def list_saved_hobbies(supabase, user_id):
    return (
        supabase.table("user_hobby")
        .select("hobby_id,added_at,hobby(hobby_name,hobby_desc,hobby_cat_id)")
        .eq("user_id", str(user_id))
        .order("added_at", desc=True)
        .execute()
        .data
    )


def save_hobby(supabase, user_id, hobby_id):
    record = {
        "user_id": str(user_id),
        "hobby_id": str(hobby_id),
        "added_at": datetime.now(timezone.utc).isoformat(),
    }
    return supabase.table("user_hobby").insert(record).execute().data[0]


def remove_saved_hobby(supabase, user_id, hobby_id):
    return (
        supabase.table("user_hobby")
        .delete()
        .eq("user_id", str(user_id))
        .eq("hobby_id", str(hobby_id))
        .execute()
        .data
    )
