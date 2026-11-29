DAYS = (
    "monday", "tuesday", "wednesday", "thursday",
    "friday", "saturday", "sunday",
)


def create_availability(supabase, user_id, days):
    """Create the user's weekly availability record."""
    if set(days) != set(DAYS) or any(type(value) is not bool for value in days.values()):
        raise ValueError("Provide a True or False value for each of the seven days.")

    record = {"user_id": str(user_id), **days}
    return supabase.table("user_availability").insert(record).execute()


def read_availability(supabase, user_id):
    """Load the user's weekly availability record."""
    return (
        supabase.table("user_availability")
        .select("*")
        .eq("user_id", str(user_id))
        .execute()
    )


def update_availability(supabase, user_id, days):
    """Change one or more days on the user's existing record."""
    if not days or any(day not in DAYS or type(value) is not bool
                       for day, value in days.items()):
        raise ValueError("Provide at least one valid weekday with a True or False value.")

    return (
        supabase.table("user_availability")
        .update(days)
        .eq("user_id", str(user_id))
        .execute()
    )


def delete_availability(supabase, user_id):
    """Remove the user's entire weekly availability record."""
    return (
        supabase.table("user_availability")
        .delete()
        .eq("user_id", str(user_id))
        .execute()
    )
