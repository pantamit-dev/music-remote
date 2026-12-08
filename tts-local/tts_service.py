import asyncio
import io
import json
import os
import tempfile
from urllib.parse import parse_qs, urlparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("TTS_PORT", "3460"))
DEFAULT_VOICE = os.environ.get("TTS_VOICE", "th-TH-NiwatNeural")
MMS_MODEL_ID = os.environ.get("MMS_MODEL_ID", "facebook/mms-tts-tha")
MODELS_CACHE = os.environ.get("HF_HOME", os.path.join(os.path.dirname(__file__), "models"))

_mms_pipeline = None


def get_mms_pipeline():
    global _mms_pipeline
    if _mms_pipeline is None:
        os.makedirs(MODELS_CACHE, exist_ok=True)
        os.environ.setdefault("HF_HOME", MODELS_CACHE)
        from transformers import VitsModel, AutoTokenizer
        import torch

        tokenizer = AutoTokenizer.from_pretrained(MMS_MODEL_ID, cache_dir=MODELS_CACHE)
        model = VitsModel.from_pretrained(MMS_MODEL_ID, cache_dir=MODELS_CACHE)
        _mms_pipeline = (tokenizer, model, torch)
    return _mms_pipeline


async def synth_edge_tts(text: str, voice: str = DEFAULT_VOICE) -> bytes:
    import edge_tts

    communicate = edge_tts.Communicate(text, voice)
    chunks = []
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            chunks.append(chunk["data"])
    return b"".join(chunks)


def synth_mms_tts(text: str) -> bytes:
    import scipy.io.wavfile

    tokenizer, model, torch = get_mms_pipeline()
    inputs = tokenizer(text, return_tensors="pt")
    with torch.no_grad():
        output = model(**inputs).waveform
    wav_np = output.squeeze().cpu().numpy()
    buf = io.BytesIO()
    scipy.io.wavfile.write(buf, rate=model.config.sampling_rate, data=wav_np)
    return buf.getvalue()


def synth_offline_pyttsx3(text: str) -> bytes:
    import pyttsx3

    engine = pyttsx3.init()
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = tmp.name
    try:
        engine.save_to_file(text, tmp_path)
        engine.runAndWait()
        with open(tmp_path, "rb") as f:
            return f.read()
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


class TTSHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_audio(self, content_type: str, audio: bytes, engine_used: str):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(audio)))
        self.send_header("X-TTS-Engine", engine_used)
        self.end_headers()
        self.wfile.write(audio)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            self._send_json(200, {
                "ok": True,
                "port": PORT,
                "primary": "edge-tts",
                "backup": MMS_MODEL_ID,
                "voice": DEFAULT_VOICE,
            })
            return
        if parsed.path == "/qr":
            params = parse_qs(parsed.query)
            target_url = (params.get("url") or [""])[0].strip()
            if not target_url:
                self._send_json(400, {"error": "Missing url"})
                return
            import segno

            qr = segno.make(target_url)
            buf = io.BytesIO()
            qr.save(buf, kind="svg", scale=6, border=3, omitsize=True, xmldecl=False)
            svg_bytes = buf.getvalue()
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
            self.send_header("Content-Length", str(len(svg_bytes)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(svg_bytes)
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/speak":
            self._send_json(404, {"error": "Not found"})
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            self._send_json(400, {"error": "Invalid JSON"})
            return

        text = (data.get("text") or "").strip()
        engine = data.get("engine", "auto")
        voice = data.get("voice", DEFAULT_VOICE)
        if not text:
            self._send_json(400, {"error": "Missing text"})
            return

        try:
            if engine in ("auto", "edge"):
                try:
                    audio = asyncio.run(synth_edge_tts(text, voice))
                    self._send_audio("audio/mpeg", audio, "edge-tts")
                    return
                except Exception:
                    if engine == "edge":
                        raise

            if engine in ("auto", "mms"):
                try:
                    audio = synth_mms_tts(text)
                    self._send_audio("audio/wav", audio, "mms-tts-tha")
                    return
                except Exception:
                    if engine == "mms":
                        raise

            audio = synth_offline_pyttsx3(text)
            self._send_audio("audio/wav", audio, "pyttsx3")
        except Exception as exc:
            self._send_json(500, {"error": str(exc)})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), TTSHandler)
    print(f"Local TTS service listening on http://0.0.0.0:{PORT} (primary=edge-tts, backup={MMS_MODEL_ID})")
    server.serve_forever()
