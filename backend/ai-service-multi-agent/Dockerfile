FROM python:3.14.8-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY requirements.txt .

RUN python -m pip install --upgrade pip
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 3011

CMD ["python", "-m", "uvicorn", "multi_agent.multi_agent:app", "--host", "0.0.0.0", "--port", "3011"]