FROM python:3.12-slim

# Create non-root user & writable app/Qdrant directory (required by Hugging Face Spaces)
RUN useradd -m -u 1000 user && \
    mkdir -p /app/qdrant_storage && \
    chown -R user:user /app

USER user
ENV PATH="/home/user/.local/bin:$PATH"

WORKDIR /app

COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

COPY --chown=user . .

ENV PORT=7860
ENV ENVIRONMENT=production
ENV QDRANT_PATH=/app/qdrant_storage
EXPOSE 7860

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]
