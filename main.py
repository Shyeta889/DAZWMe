from fastapi import FastAPI
from routes.availability_route import router as availability_router
app = FastAPI()
app.include_router(availability_router)

@app.get("/")
async def health_check():
    return {"status" : "The server is healthy and running!"}
