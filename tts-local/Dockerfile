FROM python:3.11-slim

WORKDIR /app

RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu \
    edge-tts>=6.1.12 \
    torch>=2.2.0 \
    transformers>=4.45.0 \
    scipy>=1.11.0 \
    segno>=1.6.1

COPY tts_service.py ./

ENV TTS_PORT=3460
ENV HF_HOME=/app/models
EXPOSE 3460

CMD ["python", "tts_service.py"]
