from contextlib import asynccontextmanager
from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

ml_model = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    # These two files must be present in the same directory as main.py.
    ml_model["model"] = joblib.load(BASE_DIR / "crdit_risk_model.pkl")
    ml_model["threshold"] = joblib.load(BASE_DIR / "best_threshold.pkl")
    yield
    ml_model.clear()


app = FastAPI(title="Credit Risk API", version="0.1.0", lifespan=lifespan)


class LoanApplication(BaseModel):
    person_age: int
    person_income: float
    person_home_ownership: str
    person_emp_length: int
    loan_intent: str
    loan_grade: str
    loan_amnt: float
    loan_int_rate: float
    loan_percent_income: float
    cb_person_default_on_file: str
    cb_person_cred_hist_length: float


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/predict")
def predict(data: LoanApplication):
    input_data = pd.DataFrame([data.model_dump()])
    prediction_proba = ml_model["model"].predict_proba(input_data)[:, 1]
    threshold = float(ml_model["threshold"])
    prediction = (prediction_proba >= threshold).astype(int)
    probability = float(prediction_proba[0])

    return {
        "default_probability": probability,
        "default_prediction": int(prediction[0]),
        "threshold": threshold,
        "Result": "high risk" if prediction[0] == 1 else "low risk",
    }


# Mount this AFTER defining API routes. The frontend calls /predict on the same host.
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
