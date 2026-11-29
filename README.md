# DAZWME Repository Version Control

## DSWM Backend

This directory contains the backend for DSWM, built using **Python and FastAPI**. It handles API requests, data validation, and application business logic.

## Project Structure

```text
backend/
├── routes/
│   └── __init__.py
├── schemas/
│   └── __init__.py
├── services/
│   └── __init__.py
├── main.py
├── requirements.txt
└── README.md
```

### Folder Descriptions

- **main.py** — Entry point for the FastAPI application.
- **routes/** — Defines API endpoints and handles incoming HTTP requests.
- **schemas.py/** — Reserved for Pydantic schemas used to validate API requests and responses.
- **services/** — Contains business logic and coordinates application operations.
- **requirements.txt** — Lists the Python dependencies required to run the backend.

### Example: Creating a Hobby API

This is an example of how our backend files work together.

1. **Service Logic (`services/`)**

   A developer creates `hobby_service.py` to write the business logic for hobbies, such as creating, updating, or retrieving hobbies.

2. **API Routes (`routes/`)**

   The developer creates `hobby_route.py` to define the actual API endpoints. These endpoints call the functions written in `hobby_service.py`.

3. **Connecting to FastAPI (`main.py`)**

   The developer registers the hobby router in `main.py`, allowing FastAPI to recognize and handle requests to those endpoints.

4. **Frontend Integration**

   The frontend can then send HTTP requests to the API endpoints, which execute the appropriate backend logic and return a response.

**Example Flow:**

`Frontend → FastAPI → Hobby Route → Hobby Service → Database`

The response is then returned to the frontend.
## Getting Started

From the `backend/` directory:

**1. Create a virtual environment**

```bash
python -m venv venv
```

**2. Activate the virtual environment (Windows PowerShell)**

```powershell
.\venv\Scripts\Activate.ps1
```

**3. Install dependencies**

```bash
python -m pip install -r requirements.txt
```

**4. Start the FastAPI server**

```bash
python -m uvicorn main:app --reload
```

## API Documentation

Once the server is running:

- **API:** http://127.0.0.1:8000
- **Interactive API Docs:** http://127.0.0.1:8000/docs   
- **Health Check:** http://127.0.0.1:8000/health

Additional endpoints and backend functionality will be implemented as development progresses.
