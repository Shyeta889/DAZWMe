from fastapi import FastAPI

from routes.availability_route import router as availability_router
from routes.hobby_route import router as hobby_router

app = FastAPI()

app.include_router(availability_router)
app.include_router(hobby_router)


@app.get("/")
async def health_check():
    return {"status": "The server is healthy and running!"}
